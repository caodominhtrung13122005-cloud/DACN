import test from 'node:test'
import assert from 'node:assert/strict'
import {
  buildSuggestedPrompts,
  classifyMekaAiError,
  PUBLISHED_CROP_NAMES,
  resolvePublishedCropName,
  shouldShowBotAvatarAt,
  shouldShowBotAvatarForTrailing,
} from '../src/features/meka-ai/mekaAiUxHelpers.ts'

test('resolvePublishedCropName matches only the 10 published MySQL crops and rejects generic/unpublished crops', () => {
  assert.equal(PUBLISHED_CROP_NAMES.length, 10)
  assert.equal(resolvePublishedCropName('Thanh long'), 'Thanh long')
  assert.equal(resolvePublishedCropName('Vụ: Bưởi da xanh Xuân 2027'), 'Bưởi da xanh')
  assert.equal(resolvePublishedCropName('sầu riêng'), 'Sầu riêng')
  assert.equal(resolvePublishedCropName('lua nuoc'), 'Lúa nước')

  // Generic or unpublished crops MUST return null
  assert.equal(resolvePublishedCropName('Cây trồng Nam Bộ'), null)
  assert.equal(resolvePublishedCropName('Vú sữa'), null)
  assert.equal(resolvePublishedCropName('Kiwi xanh'), null)
  assert.equal(resolvePublishedCropName(null), null)
})

test('buildSuggestedPrompts generates single-crop contextual chips for selected published crop and safe role defaults otherwise', () => {
  // Contextual chips when a published crop is selected (Farmer)
  const farmerDragon = buildSuggestedPrompts({ role: 'FARMER', selectedCropName: 'Thanh long' })
  assert.equal(farmerDragon.length, 4)
  assert.match(farmerDragon[0], /Thanh long/)
  assert.match(farmerDragon[1], /thu hoạch Thanh long/)
  assert.match(farmerDragon[2], /độ pH.*Thanh long/)
  assert.match(farmerDragon[3], /vùng trồng của tôi/)

  // Rice special case uses verified AWD prompt instead of generic harvest wording
  const guestRice = buildSuggestedPrompts({ role: 'GUEST', selectedCropName: 'Lúa nước' })
  assert.equal(guestRice.length, 3)
  assert.match(guestRice[1], /AWD/)

  // Buyer default drops #8 and uses the 3 verified single-crop technical chips
  const buyerDefault = buildSuggestedPrompts({ role: 'BUYER', selectedCropName: null })
  assert.equal(buyerDefault.length, 3)
  assert.ok(buyerDefault.every((q) => !q.includes('sầu riêng và bưởi')))
  assert.ok(buyerDefault.every((q) => !q.includes('Đối chiếu các tin nguồn cung')))

  // Farmer default keeps #7 (personal farm profile) + 3 verified single-crop/regional technical chips
  const farmerDefault = buildSuggestedPrompts({ role: 'FARMER', selectedCropName: 'Vú sữa' })
  assert.equal(farmerDefault.length, 4)
  assert.match(farmerDefault[0], /vùng trồng của tôi/)
  assert.ok(farmerDefault.every((q) => !q.includes('Vú sữa')))
})

test('classifyMekaAiError maps all 5 error classes with accurate cooldowns and strips technical leaks', () => {
  // 1. Daily limit -> locked (retryAllowed = false), mentions "hết lượt"
  const daily = classifyMekaAiError({
    errorCode: 'DAILY_LIMIT_REACHED',
    statusCode: 429,
    retryAllowed: false,
    message: 'HTTP 429 quota exceeded on gemini-3.5-flash-lite',
  })
  assert.equal(daily.category, 'DAILY_LIMIT')
  assert.equal(daily.retryAllowed, false)
  assert.equal(daily.cooldownSeconds, 0)
  assert.match(daily.message, /hôm nay đã hết lượt hỏi/i)
  assert.doesNotMatch(daily.message, /429|quota|gemini/i)

  // 2. 503 Overloaded without retry_after -> 10s fallback cooldown
  const overloadDefault = classifyMekaAiError({
    errorCode: 'OVERLOADED',
    statusCode: 503,
    message: 'AxiosError HTTP 503',
  })
  assert.equal(overloadDefault.category, 'OVERLOADED')
  assert.equal(overloadDefault.retryAllowed, true)
  assert.equal(overloadDefault.cooldownSeconds, 10)
  assert.doesNotMatch(overloadDefault.message, /503|AxiosError/i)

  // 3. 503 Overloaded WITH server retry_after -> uses server retry_after
  const overloadServer = classifyMekaAiError({
    errorCode: 'OVERLOADED',
    statusCode: 503,
    retryAfterSeconds: 18,
    message: 'Meka AI hiện đang tạm bận.',
  })
  assert.equal(overloadServer.cooldownSeconds, 18)

  // 4. 429 RPM without retry_after -> 10s fallback cooldown
  const rpm = classifyMekaAiError({ errorCode: 'RATE_LIMITED', statusCode: 429 })
  assert.equal(rpm.category, 'RATE_LIMITED')
  assert.equal(rpm.cooldownSeconds, 10)

  // 5. Timeout (504)
  const timeout = classifyMekaAiError({ errorCode: 'TIMEOUT', statusCode: 504 })
  assert.equal(timeout.category, 'TIMEOUT')
  assert.equal(timeout.retryAllowed, true)

  // 6. Network error -> 0s cooldown for immediate retry
  const net = classifyMekaAiError({ errorCode: 'NETWORK_ERROR', message: 'ERR_NETWORK' })
  assert.equal(net.category, 'NETWORK')
  assert.equal(net.retryAllowed, true)
  assert.equal(net.cooldownSeconds, 0)
  assert.doesNotMatch(net.message, /ERR_NETWORK/)

  // 7. Other / unknown error -> redacts technical details
  const other = classifyMekaAiError({ statusCode: 500, message: 'SQLSTATE[HY000] exception' })
  assert.equal(other.category, 'OTHER')
  assert.equal(other.retryAllowed, true)
  assert.doesNotMatch(other.message, /SQLSTATE|exception/i)
})

test('shouldShowBotAvatarAt and shouldShowBotAvatarForTrailing enforce consecutive bot-group alignment rules', () => {
  const thread = [
    { role: 'user' as const },
    { role: 'assistant' as const },
    { role: 'assistant' as const },
    { role: 'user' as const },
    { role: 'assistant' as const },
  ]

  // User turns never get bot avatar; only first assistant turn in each group gets avatar
  assert.equal(shouldShowBotAvatarAt(thread, 0), false)
  assert.equal(shouldShowBotAvatarAt(thread, 1), true)
  assert.equal(shouldShowBotAvatarAt(thread, 2), false)
  assert.equal(shouldShowBotAvatarAt(thread, 3), false)
  assert.equal(shouldShowBotAvatarAt(thread, 4), true)
  assert.equal(shouldShowBotAvatarAt(thread, 99), false)

  // Leading assistant message (edge case) shows avatar on index 0 only
  const leadingBot = [{ role: 'assistant' as const }, { role: 'assistant' as const }]
  assert.equal(shouldShowBotAvatarAt(leadingBot, 0), true)
  assert.equal(shouldShowBotAvatarAt(leadingBot, 1), false)

  // Trailing loading / error items after a user turn show avatar; after an assistant turn use spacer
  assert.equal(shouldShowBotAvatarForTrailing([{ role: 'user' }]), true)
  assert.equal(shouldShowBotAvatarForTrailing([]), true)
  assert.equal(shouldShowBotAvatarForTrailing([{ role: 'user' }, { role: 'assistant' }]), false)
  assert.equal(shouldShowBotAvatarForTrailing([{ role: 'user' }], true), false)
})

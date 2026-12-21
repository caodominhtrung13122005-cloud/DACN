import test from 'node:test'
import assert from 'node:assert/strict'
import {
  buildGuestConversationHistory,
  buildSuggestedPrompts,
  classifyMekaAiError,
  DAILY_LIMIT_FRONTEND_MESSAGE,
  PUBLISHED_CROP_NAMES,
  resolveContextualPublishedCropName,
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

  // Guests strictly receive zero-quota greeting & feature discovery prompts regardless of crop context
  const guestRice = buildSuggestedPrompts({ role: 'GUEST', selectedCropName: 'Lúa nước' })
  assert.equal(guestRice.length, 3)
  assert.match(guestRice[0], /Xin chào/i)
  assert.ok(guestRice.every((q) => !q.includes('AWD')))

  // Rice special case uses verified AWD prompt for authenticated users
  const farmerRice = buildSuggestedPrompts({ role: 'FARMER', selectedCropName: 'Lúa nước' })
  assert.equal(farmerRice.length, 4)
  assert.match(farmerRice[1], /AWD/)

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

test('classifyMekaAiError maps all error classes incl. AUTH_REQUIRED with accurate cooldowns and strips technical leaks', () => {
  // 0. Auth required (401 Guest gate) -> notice tone, retryAllowed = false, 0s cooldown
  const authReq = classifyMekaAiError({
    errorCode: 'AUTH_REQUIRED_IMAGE',
    statusCode: 401,
    retryAllowed: false,
    message: 'Vui lòng đăng nhập tài khoản MEKAGREEN để sử dụng tính năng nhận diện dấu hiệu sâu bệnh bằng hình ảnh.',
  })
  assert.equal(authReq.category, 'AUTH_REQUIRED')
  assert.equal(authReq.tone, 'notice')
  assert.equal(authReq.retryAllowed, false)
  assert.equal(authReq.cooldownSeconds, 0)
  assert.match(authReq.message, /đăng nhập/i)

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

test('resolveContextualPublishedCropName enforces Season > Area > Role priority without guessing display names', () => {
  const areas = [
    { id: 10 }, // single active coconut season
    { id: 20 }, // two active seasons with different crops (ambiguous)
    { id: 30 }, // zero seasons (e.g. "Dừa Bến Tre" on DB with 0 seasons)
    { id: 40 }, // unpublished crop only
    { id: 50 }, // planning season only + completed season of another crop
  ]
  const seasons = [
    { id: 101, production_area_id: 10, status: 'ACTIVE', crop_name: 'Dừa xiêm' },
    { id: 102, production_area_id: 10, status: 'COMPLETED', crop_name: 'Xoài' },
    { id: 201, production_area_id: 20, status: 'ACTIVE', crop_name: 'Dừa xiêm' },
    { id: 202, production_area_id: 20, status: 'HARVESTING', crop_name: 'Sầu riêng' },
    { id: 401, production_area_id: 40, status: 'ACTIVE', crop_name: 'Vú sữa' },
    { id: 501, production_area_id: 50, status: 'PLANNING', crop_name: 'Thanh long' },
    { id: 502, production_area_id: 50, status: 'COMPLETED', crop_name: 'Cam sành' },
    { id: 503, production_area_id: 50, status: 'CANCELLED', crop_name: 'Nhãn' },
  ]

  // 1. Area with single active published crop -> resolves to that crop (ignores COMPLETED other crop)
  assert.equal(
    resolveContextualPublishedCropName({ selectedAreaId: 10, areas, seasons }),
    'Dừa xiêm'
  )

  // 2. Area with only PLANNING (no ACTIVE/HARVESTING) -> resolves to PLANNING published crop
  assert.equal(
    resolveContextualPublishedCropName({ selectedAreaId: 50, areas, seasons }),
    'Thanh long'
  )

  // 3. Area with MULTIPLE distinct active crops -> null (keeps generic role default chips)
  assert.equal(
    resolveContextualPublishedCropName({ selectedAreaId: 20, areas, seasons }),
    null
  )

  // 4. Area with 0 seasons -> null (never guesses from area display name)
  assert.equal(
    resolveContextualPublishedCropName({ selectedAreaId: 30, areas, seasons }),
    null
  )

  // 5. Area with unpublished crop -> null
  assert.equal(
    resolveContextualPublishedCropName({ selectedAreaId: 40, areas, seasons }),
    null
  )

  // 6. Priority: Selected Season overrides Selected Area (even when area has multiple crops)
  assert.equal(
    resolveContextualPublishedCropName({
      selectedAreaId: 20,
      selectedSeasonId: 202,
      areas,
      seasons,
    }),
    'Sầu riêng'
  )

  // 7. Priority: Selected Season with unpublished crop returns null (does NOT fall back to Area's crop)
  assert.equal(
    resolveContextualPublishedCropName({
      selectedAreaId: 10,
      selectedSeasonId: 401,
      areas,
      seasons,
    }),
    null
  )

  // 8. Nothing selected -> falls back to null (role defaults) when pageCropName is generic
  assert.equal(
    resolveContextualPublishedCropName({
      areas,
      seasons,
      pageCropName: 'Cây trồng Nam Bộ',
    }),
    null
  )
})

test('classifyMekaAiError replaces backend DAILY_LIMIT message containing "miễn phí" with clean frontend copy', () => {
  const res = classifyMekaAiError({
    errorCode: 'DAILY_LIMIT_REACHED',
    statusCode: 429,
    retryAllowed: false,
    message:
      'Meka AI đã dùng hết lượt hỗ trợ miễn phí trong ngày hôm nay. Bạn có thể thử lại sau khoảng 30 phút.',
  })

  assert.equal(res.category, 'DAILY_LIMIT')
  assert.equal(res.retryAllowed, false)
  assert.equal(res.message, DAILY_LIMIT_FRONTEND_MESSAGE)
  assert.doesNotMatch(res.message, /miễn phí/i)
  assert.match(res.message, /Meka AI hôm nay đã hết lượt hỏi\./)
})

test('buildGuestConversationHistory pairs completed turns sequentially even after stopped or failed user bubbles', () => {
  const messages = [
    { role: 'user' as const, text: 'Câu bị dừng giữa chừng', stopped: true },
    { role: 'user' as const, text: 'tôi tên trung' },
    { role: 'assistant' as const, text: 'Chào Trung!' },
    { role: 'user' as const, text: 'Câu bị lỗi mạng không có phản hồi bot' },
    { role: 'user' as const, text: 'tôi tên gì' },
    { role: 'assistant' as const, text: 'Bạn tên là Trung.' },
    { role: 'assistant' as const, text: 'Tin bot lẻ không có câu hỏi trước' },
    { role: 'user' as const, text: 'chắc ko' },
    { role: 'assistant' as const, text: 'Đúng, ở lượt trước bạn có giới thiệu tên là Trung.' },
  ]

  assert.deepEqual(buildGuestConversationHistory(messages, 6), [
    { question: 'tôi tên trung', summary: 'Chào Trung!' },
    { question: 'tôi tên gì', summary: 'Bạn tên là Trung.' },
    { question: 'chắc ko', summary: 'Đúng, ở lượt trước bạn có giới thiệu tên là Trung.' },
  ])

  // Respects maxTurns limit keeping the most recent turns
  assert.deepEqual(buildGuestConversationHistory(messages, 2), [
    { question: 'tôi tên gì', summary: 'Bạn tên là Trung.' },
    { question: 'chắc ko', summary: 'Đúng, ở lượt trước bạn có giới thiệu tên là Trung.' },
  ])
})

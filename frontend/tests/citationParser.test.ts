import test from 'node:test'
import assert from 'node:assert/strict'
import {
  buildMessageCitationPlan,
  parseCitations,
  stripRawCitationTokens,
  type CitationSourceLike,
} from '../src/features/meka-ai/citationParser.ts'

const SOURCES_WITH_EVIDENCE: CitationSourceLike[] = [
  {
    id: 'src-sofri-thanh-long-304',
    title: 'Quy trình kỹ thuật canh tác thanh long kiểu giàn chữ T (T-Bar)',
    organization: 'Viện Cây ăn quả miền Nam (SOFRI)',
    legalDecisionNo: 'Quyết định số 304/QĐ-TT-CCN',
    evidenceIds: ['E1', 'E2'],
  },
  {
    id: 'src-sofri-salinity-guide',
    title: 'Hướng dẫn phân nhóm ngưỡng chịu mặn nước tưới Nam Bộ',
    organization: 'Viện Cây ăn quả miền Nam (SOFRI)',
    evidenceIds: ['E3'],
  },
  {
    id: 'src-unused-extra',
    title: 'Tài liệu bổ trợ chưa được trích dẫn',
    organization: 'SOFRI',
    evidenceIds: ['E4'],
  },
]

test('parseCitations handles single [E1] token and preserves surrounding text', () => {
  const res = parseCitations(
    'Thu hoạch vào sáng sớm, cắt gọn cuống sát cành [E1].',
    SOURCES_WITH_EVIDENCE
  )

  assert.deepEqual(res.citedIds, ['src-sofri-thanh-long-304'])
  assert.deepEqual(res.segments, [
    { type: 'text', value: 'Thu hoạch vào sáng sớm, cắt gọn cuống sát cành ' },
    { type: 'cite', ids: ['src-sofri-thanh-long-304'] },
    { type: 'text', value: '.' },
  ])
})

test('parseCitations handles adjacent [E1][E3] and grouped [E1, E3] tokens', () => {
  const adjacent = parseCitations('Áp dụng cắt tỉa và kiểm soát độ mặn [E1][E3].', SOURCES_WITH_EVIDENCE)
  assert.deepEqual(adjacent.citedIds, ['src-sofri-thanh-long-304', 'src-sofri-salinity-guide'])
  assert.deepEqual(adjacent.segments, [
    { type: 'text', value: 'Áp dụng cắt tỉa và kiểm soát độ mặn ' },
    { type: 'cite', ids: ['src-sofri-thanh-long-304', 'src-sofri-salinity-guide'] },
    { type: 'text', value: '.' },
  ])

  const grouped = parseCitations('Áp dụng cắt tỉa và kiểm soát độ mặn [E3, E1].', SOURCES_WITH_EVIDENCE)
  assert.deepEqual(grouped.citedIds, ['src-sofri-salinity-guide', 'src-sofri-thanh-long-304'])
  assert.deepEqual(grouped.segments, [
    { type: 'text', value: 'Áp dụng cắt tỉa và kiểm soát độ mặn ' },
    { type: 'cite', ids: ['src-sofri-salinity-guide', 'src-sofri-thanh-long-304'] },
    { type: 'text', value: '.' },
  ])
})

test('parseCitations deduplicates multiple chunks pointing to the same source [E1, E2]', () => {
  const res = parseCitations('Đặt trái vào sọt lót mềm [E1][E2].', SOURCES_WITH_EVIDENCE)
  assert.deepEqual(res.citedIds, ['src-sofri-thanh-long-304'])
  assert.deepEqual(res.segments, [
    { type: 'text', value: 'Đặt trái vào sọt lót mềm ' },
    { type: 'cite', ids: ['src-sofri-thanh-long-304'] },
    { type: 'text', value: '.' },
  ])
})

test('parseCitations strips non-existent IDs like [E9] cleanly without leaking raw text', () => {
  const res = parseCitations('Cần theo dõi thực tế đồng ruộng [E9].', SOURCES_WITH_EVIDENCE)
  assert.deepEqual(res.citedIds, [])
  assert.deepEqual(res.segments, [
    { type: 'text', value: 'Cần theo dõi thực tế đồng ruộng.' },
  ])
})

test('parseCitations preserves plain markdown text when no citation tokens exist', () => {
  const md = '**Lưu ý:** Bón phân hữu cơ kết hợp *Trichoderma*.\n- Mục 1\n- Mục 2'
  const res = parseCitations(md, SOURCES_WITH_EVIDENCE)
  assert.deepEqual(res.citedIds, [])
  assert.deepEqual(res.segments, [{ type: 'text', value: md }])
})

test('parseCitations hides incomplete dangling streaming tokens like "[E" or "[E1"', () => {
  const dangling1 = parseCitations('Cắt gọn cuống sát cành [E', SOURCES_WITH_EVIDENCE)
  assert.deepEqual(dangling1.citedIds, [])
  assert.deepEqual(dangling1.segments, [{ type: 'text', value: 'Cắt gọn cuống sát cành' }])

  const dangling2 = parseCitations('Cắt gọn cuống sát cành [E1, E', SOURCES_WITH_EVIDENCE)
  assert.deepEqual(dangling2.citedIds, [])
  assert.deepEqual(dangling2.segments, [{ type: 'text', value: 'Cắt gọn cuống sát cành' }])
})

test('buildMessageCitationPlan numbers sources 1, 2 across summary + recommendations and filters unused sources', () => {
  const plan = buildMessageCitationPlan(
    {
      text: 'Độ mặn cần kiểm soát [E3].',
      careRecommendations: ['Thu hoạch thanh long vào sáng sớm [E1].'],
      preventionMeasures: ['Tránh tưới thừa nước sát ngày thu hoạch [E2].'],
      safetyDisclaimer: 'Tham khảo kỹ thuật địa phương [E9].',
    },
    SOURCES_WITH_EVIDENCE
  )

  assert.equal(plan.hasInlineCitations, true)
  // First appearance: E3 (salinity) -> 1, E1/E2 (thanh long) -> 2; unused E4 excluded!
  assert.deepEqual(
    plan.displayedSources.map((s) => s.id),
    ['src-sofri-salinity-guide', 'src-sofri-thanh-long-304']
  )
  assert.equal(plan.badgeNumberBySourceId['src-sofri-salinity-guide'], 1)
  assert.equal(plan.badgeNumberBySourceId['src-sofri-thanh-long-304'], 2)
  assert.equal(plan.badgeNumberBySourceId['src-unused-extra'], undefined)
})

test('buildMessageCitationPlan handles legacy single-source DB message without evidenceIds and messages without inline [E#]', () => {
  const legacySingle: CitationSourceLike[] = [
    {
      id: 'src-sofri-thanh-long-304',
      title: 'Quy trình kỹ thuật canh tác thanh long kiểu giàn chữ T',
      organization: 'SOFRI',
    },
  ]

  // Legacy saved message WITH [E2] but no evidenceIds -> maps E2 cleanly to single source
  const legacyWithToken = buildMessageCitationPlan(
    { text: 'Chong đèn trái vụ cần chọn nụ khỏe [E2].' },
    legacySingle
  )
  assert.equal(legacyWithToken.hasInlineCitations, true)
  assert.equal(legacyWithToken.displayedSources.length, 1)
  assert.equal(legacyWithToken.badgeNumberBySourceId['src-sofri-thanh-long-304'], 1)

  // Legacy saved message WITHOUT [E#] -> still keeps verified source block (no false hiding)
  const legacyNoToken = buildMessageCitationPlan(
    { text: 'Thu hoạch thanh long vào sáng sớm.' },
    legacySingle
  )
  assert.equal(legacyNoToken.hasInlineCitations, false)
  assert.equal(legacyNoToken.displayedSources.length, 1)

  // Empty sources (greeting / personal farm profile / general chat) -> hides source block
  const noSources = buildMessageCitationPlan(
    { text: 'Theo hồ sơ của bạn, bạn đang có 7 vùng trồng.' },
    []
  )
  assert.equal(noSources.displayedSources.length, 0)
  assert.equal(stripRawCitationTokens('Cảnh báo kỹ thuật [E1][E2].'), 'Cảnh báo kỹ thuật.')
  assert.equal(stripRawCitationTokens('Bạn đang canh tác '), 'Bạn đang canh tác ')
  assert.equal(stripRawCitationTokens(' với tổng diện tích là '), ' với tổng diện tích là ')
  assert.equal(stripRawCitationTokens('Nội dung tham khảo [E9]'), 'Nội dung tham khảo')
})

test('buildMessageCitationPlan hides source block for modern evidenceIds responses with zero inline [E#]', () => {
  const modernWithEvidenceIds: CitationSourceLike[] = [
    {
      id: 'src-sofri-thanh-long-304',
      title: 'Quy trình kỹ thuật canh tác thanh long kiểu giàn chữ T',
      organization: 'SOFRI',
      evidenceIds: ['E1'],
    },
  ]

  // Modern response carrying evidenceIds but NO [E#] in text -> hide source block (GĐ8.4b)
  const uncitedModern = buildMessageCitationPlan(
    { text: 'Chào bạn, rất vui được hỗ trợ bạn hôm nay!' },
    modernWithEvidenceIds
  )
  assert.equal(uncitedModern.hasInlineCitations, false)
  assert.equal(uncitedModern.displayedSources.length, 0)
  assert.deepEqual(uncitedModern.badgeNumberBySourceId, {})

  // Same source when [E1] IS cited inline -> shows source numbered 1
  const citedModern = buildMessageCitationPlan(
    { text: 'Thanh long thu hoạch sau 28–35 ngày kể từ khi nở hoa [E1].' },
    modernWithEvidenceIds
  )
  assert.equal(citedModern.hasInlineCitations, true)
  assert.equal(citedModern.displayedSources.length, 1)
  assert.equal(citedModern.badgeNumberBySourceId['src-sofri-thanh-long-304'], 1)
})

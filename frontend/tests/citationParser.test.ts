import test from 'node:test'
import assert from 'node:assert/strict'
import {
  buildMessageCitationPlan,
  collapseSingleSourceParagraph,
  extractLeadingCitationGroup,
  parseCitations,
  planListBlockCitations,
  resolveSourceVerificationMeta,
  splitTrailingWord,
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

test('GĐ8.4c: collapseSingleSourceParagraph collapses repeated badges in 1-source mode and keeps multi-source intact', () => {
  const oneSource: CitationSourceLike[] = [
    { id: 'src-tl', title: 'SOFRI Thanh long', evidenceIds: ['E1', 'E2'] },
  ]
  const twoSources: CitationSourceLike[] = [
    { id: 'src-tl', title: 'SOFRI Thanh long', evidenceIds: ['E1'] },
    { id: 'src-man', title: 'SOFRI Hạn mặn', evidenceIds: ['E2'] },
  ]

  const para = 'Thu hoạch ở 28–35 ngày [E1]. Cắt gọn cuống sát cành [E2] vào sáng sớm.'
  const collapsed = collapseSingleSourceParagraph(para, oneSource, true)
  assert.equal(collapsed, 'Thu hoạch ở 28–35 ngày. Cắt gọn cuống sát cành vào sáng sớm [E1].')

  // Multi-source mode keeps inline tokens untouched
  const untouched = collapseSingleSourceParagraph(
    'Thu hoạch 28–35 ngày [E1]. Không tưới nước mặn [E2].',
    twoSources,
    false
  )
  assert.equal(untouched, 'Thu hoạch 28–35 ngày [E1]. Không tưới nước mặn [E2].')

  // Inline code `[E1]` is preserved verbatim
  const withCode = collapseSingleSourceParagraph(
    'Giữ nguyên `[E1]` trong mã và trích dẫn thật [E1].',
    oneSource,
    true
  )
  assert.equal(withCode, 'Giữ nguyên `[E1]` trong mã và trích dẫn thật [E1].')
})

test('GĐ8.4c: planListBlockCitations collapses to heading/last-item ONLY when ALL items cite the single source', () => {
  const oneSource: CitationSourceLike[] = [
    { id: 'src-tl', title: 'SOFRI Thanh long', evidenceIds: ['E1'] },
  ]
  const twoSources: CitationSourceLike[] = [
    { id: 'src-tl', title: 'SOFRI Thanh long', evidenceIds: ['E1'] },
    { id: 'src-man', title: 'SOFRI Hạn mặn', evidenceIds: ['E2'] },
  ]

  // 1. ALL items cite the single source -> heading mode strips item tokens and reports sharedSourceId
  const allCitedHeading = planListBlockCitations(
    ['Thu hoạch sáng sớm [E1].', 'Đặt trái vào sọt lót mềm [E1].'],
    oneSource,
    true,
    'heading'
  )
  assert.equal(allCitedHeading.allItemsCiteSingleSource, true)
  assert.equal(allCitedHeading.sharedSourceId, 'src-tl')
  assert.deepEqual(allCitedHeading.itemTexts, ['Thu hoạch sáng sớm.', 'Đặt trái vào sọt lót mềm.'])

  // 2. ALL items cite the single source -> last-item mode puts 1 badge at end of last <li>
  const allCitedLast = planListBlockCitations(
    ['Tỉa cành già [E1].', 'Thu gom cành bệnh [E1].'],
    oneSource,
    true,
    'last-item'
  )
  assert.equal(allCitedLast.allItemsCiteSingleSource, true)
  assert.deepEqual(allCitedLast.itemTexts, ['Tỉa cành già.', 'Thu gom cành bệnh [E1].'])

  // 3. ONLY SOME items cite -> MUST NOT collapse to heading or last item!
  const partialCited = planListBlockCitations(
    ['Thu hoạch sáng sớm [E1].', 'Chuẩn bị nhân công trước 1 ngày.'],
    oneSource,
    true,
    'heading'
  )
  assert.equal(partialCited.allItemsCiteSingleSource, false)
  assert.equal(partialCited.sharedSourceId, null)
  assert.deepEqual(partialCited.itemTexts, ['Thu hoạch sáng sớm [E1].', 'Chuẩn bị nhân công trước 1 ngày.'])

  // 4. Multi-source message (singleSourceMode=false) -> NEVER collapses
  const multi = planListBlockCitations(
    ['Thu hoạch sáng sớm [E1].', 'Kiểm tra độ mặn [E2].'],
    twoSources,
    false,
    'heading'
  )
  assert.equal(multi.allItemsCiteSingleSource, false)
  assert.equal(multi.sharedSourceId, null)
})

test('GĐ8.4c: splitTrailingWord and extractLeadingCitationGroup preserve whitespace around bold and glue last word + punctuation', () => {
  const twoSources: CitationSourceLike[] = [
    { id: 'src-tl', title: 'SOFRI Thanh long', evidenceIds: ['E1'] },
    { id: 'src-man', title: 'SOFRI Hạn mặn', evidenceIds: ['E2'] },
  ]

  // Bold string split keeps leading words wrappable and isolates ONLY last word
  assert.deepEqual(
    splitTrailingWord('Thu hoạch vào sáng sớm, cắt gọn phần cuống sát cành'),
    { prefix: 'Thu hoạch vào sáng sớm, cắt gọn phần cuống sát ', lastWord: 'cành' }
  )
  assert.deepEqual(splitTrailingWord('cành mẹ '), { prefix: 'cành ', lastWord: 'mẹ' })
  assert.deepEqual(splitTrailingWord('một'), { prefix: '', lastWord: 'một' })

  // Leading citation right after **bold** preserves the trailing space before the next sentence!
  const lead = extractLeadingCitationGroup(' [E1][E2]. Lưu ý tiếp theo', twoSources)
  assert.deepEqual(lead, {
    ids: ['src-tl', 'src-man'],
    trailingPunctuation: '.',
    rest: ' Lưu ý tiếp theo',
  })

  // Plain space after **bold** with NO citation returns null and does not eat spaces
  assert.equal(extractLeadingCitationGroup(' với tổng diện tích là ', twoSources), null)
})

test('GĐ8.10-2a: resolveSourceVerificationMeta handles verified, partial, unverified, and legacy undefined safely', () => {
  assert.deepEqual(resolveSourceVerificationMeta('verified_original'), {
    status: 'verified_original',
    label: 'Đã đối chiếu văn bản gốc',
    tone: 'verified',
  })

  assert.deepEqual(resolveSourceVerificationMeta('partially_verified'), {
    status: 'partially_verified',
    label: 'Mới đối chiếu một phần văn bản gốc',
    tone: 'partial',
  })

  assert.deepEqual(resolveSourceVerificationMeta('unverified_reference'), {
    status: 'unverified_reference',
    label: 'Tài liệu tham khảo, chưa đối chiếu văn bản gốc',
    tone: 'neutral',
  })

  // Legacy saved DB messages without the new field MUST NEVER default to verified
  assert.deepEqual(resolveSourceVerificationMeta(undefined), {
    status: 'unverified_reference',
    label: 'Tài liệu tham khảo, chưa đối chiếu văn bản gốc',
    tone: 'neutral',
  })
  assert.deepEqual(resolveSourceVerificationMeta(null), {
    status: 'unverified_reference',
    label: 'Tài liệu tham khảo, chưa đối chiếu văn bản gốc',
    tone: 'neutral',
  })
  assert.deepEqual(resolveSourceVerificationMeta('unexpected_value'), {
    status: 'unverified_reference',
    label: 'Tài liệu tham khảo, chưa đối chiếu văn bản gốc',
    tone: 'neutral',
  })
})

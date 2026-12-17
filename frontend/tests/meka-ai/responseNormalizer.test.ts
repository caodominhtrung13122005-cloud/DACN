import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizeAssistantResponse } from '../../src/features/meka-ai/mekaAiResponseNormalizer.ts'
import type { AiCropQuestionResponse } from '../../src/types/aiAssistant.ts'

function makeResponse(overrides: Partial<AiCropQuestionResponse>): AiCropQuestionResponse {
  return {
    requestId: 'req_test',
    cropName: 'Bưởi da xanh',
    summary: '',
    observedContext: [],
    careRecommendations: [],
    preventionMeasures: [],
    safetyDisclaimer: '',
    sources: [],
    answeredAt: '2026-12-13T10:00:00Z',
    ...overrides,
  }
}

test('normalizeAssistantResponse keeps normal Markdown replies untouched', () => {
  const res = normalizeAssistantResponse(
    makeResponse({
      summary: '### Ngưỡng mặn\n- Bưởi da xanh: **≤ 0,8‰**',
      careRecommendations: ['Đo độ mặn trước khi tưới.'],
      safetyDisclaimer: 'Tham khảo kỹ thuật Nam Bộ.',
    })
  )
  assert.equal(res.summary, '### Ngưỡng mặn\n- Bưởi da xanh: **≤ 0,8‰**')
  assert.deepEqual(res.careRecommendations, ['Đo độ mặn trước khi tưới.'])
  assert.equal(res.safetyDisclaimer, 'Tham khảo kỹ thuật Nam Bộ.')
})

test('normalizeAssistantResponse unwraps raw JSON leaked inside summary', () => {
  const leaked = JSON.stringify({
    domain: 'agronomy',
    responseStyle: 'detailed',
    includeReferences: true,
    summary: 'Bưởi da xanh cần nước tưới độ mặn dưới 0,8‰.',
    careRecommendations: ['Đóng cống ngăn mặn kịp thời.', 'Tủ gốc giữ ẩm bằng rơm rạ.'],
    preventionMeasures: ['Không xử lý ra hoa nghịch vụ khi thiếu nước ngọt.'],
    safetyDisclaimer: 'Khuyến cáo tham khảo theo SOFRI.',
  })

  const res = normalizeAssistantResponse(makeResponse({ summary: leaked }))
  assert.equal(res.summary, 'Bưởi da xanh cần nước tưới độ mặn dưới 0,8‰.')
  assert.deepEqual(res.careRecommendations, [
    'Đóng cống ngăn mặn kịp thời.',
    'Tủ gốc giữ ẩm bằng rơm rạ.',
  ])
  assert.deepEqual(res.preventionMeasures, ['Không xử lý ra hoa nghịch vụ khi thiếu nước ngọt.'])
  assert.equal(res.safetyDisclaimer, 'Khuyến cáo tham khảo theo SOFRI.')
  assert.equal(res.summary.includes('careRecommendations'), false)
})

test('normalizeAssistantResponse recovers truncated malformed JSON without showing raw JSON', () => {
  const broken =
    '```json\n{"domain":"agronomy","summary":"Lúa áp dụng AWD ở giai đoạn 15-40 NSS.\\nRút nước 15-20 cm.","careRecommendations":["Theo dõi ống đo mực nước AWD","Bón phân cân đối"],"preventionMeasures":["Tránh để ruộng khô nứt lúc làm đòng"],"safetyDiscl'

  const res = normalizeAssistantResponse(makeResponse({ summary: broken }))
  assert.ok(res.summary.includes('Lúa áp dụng AWD ở giai đoạn 15-40 NSS.'))
  assert.deepEqual(res.careRecommendations, [
    'Theo dõi ống đo mực nước AWD',
    'Bón phân cân đối',
  ])
  assert.deepEqual(res.preventionMeasures, ['Tránh để ruộng khô nứt lúc làm đòng'])
  assert.equal(res.summary.includes('careRecommendations'), false)
  assert.equal(res.summary.includes('{'), false)
})

import test from 'node:test'
import assert from 'node:assert/strict'
import {
  MEKA_AI_INTERNAL_ROUTE_WHITELIST,
  resolveWhitelistedInlineCodeRoute,
  splitTextWithInternalRoutes,
} from '../src/features/meka-ai/internalRouteWhitelist.ts'

test('whitelist matches exact official MEKAGREEN menu labels', () => {
  assert.equal(MEKA_AI_INTERNAL_ROUTE_WHITELIST['/output-support'], 'Hỗ trợ đầu ra')
  assert.equal(MEKA_AI_INTERNAL_ROUTE_WHITELIST['/farming-tools'], 'Công cụ nông vụ')
  assert.equal(MEKA_AI_INTERNAL_ROUTE_WHITELIST['/farming-solutions'], 'Giải pháp canh tác')
  assert.equal(MEKA_AI_INTERNAL_ROUTE_WHITELIST['/map'], 'Bản đồ nông nghiệp')
  assert.equal(MEKA_AI_INTERNAL_ROUTE_WHITELIST['/guide'], 'Hướng dẫn sử dụng')
  assert.equal(MEKA_AI_INTERNAL_ROUTE_WHITELIST['/about'], 'Về chúng tôi')
})

test('resolveWhitelistedInlineCodeRoute matches ONLY exact whitelisted path tokens', () => {
  assert.deepEqual(resolveWhitelistedInlineCodeRoute('/output-support'), {
    path: '/output-support',
    label: 'Hỗ trợ đầu ra',
  })
  assert.deepEqual(resolveWhitelistedInlineCodeRoute(' /farming-tools '), {
    path: '/farming-tools',
    label: 'Công cụ nông vụ',
  })

  // Non-exact or non-whitelisted inline code MUST stay plain code
  assert.equal(resolveWhitelistedInlineCodeRoute('GET /output-support'), null)
  assert.equal(resolveWhitelistedInlineCodeRoute('/output-support?tab=supply'), null)
  assert.equal(resolveWhitelistedInlineCodeRoute('/output-support/detail'), null)
  assert.equal(resolveWhitelistedInlineCodeRoute('https://abc.com/map'), null)
  assert.equal(resolveWhitelistedInlineCodeRoute('/admin/ai-knowledge'), null)
})

test('splitTextWithInternalRoutes converts standalone bare routes on strict boundaries', () => {
  assert.deepEqual(splitTextWithInternalRoutes('Xem thêm tại (/output-support) hoặc /farming-tools.'), [
    { type: 'text', value: 'Xem thêm tại (' },
    { type: 'route', path: '/output-support', label: 'Hỗ trợ đầu ra' },
    { type: 'text', value: ') hoặc ' },
    { type: 'route', path: '/farming-tools', label: 'Công cụ nông vụ' },
    { type: 'text', value: '.' },
  ])

  assert.deepEqual(splitTextWithInternalRoutes('/map'), [
    { type: 'route', path: '/map', label: 'Bản đồ nông nghiệp' },
  ])
})

test('splitTextWithInternalRoutes NEVER converts routes inside external URLs, compound paths, or unknown routes', () => {
  const untouchedCases = [
    'Truy cập https://abc.com/map để xem thêm.',
    'API endpoint http://localhost:8000/output-support không được biến thành link.',
    'Đường dẫn ghép api/map hoặc v1/about không khớp.',
    'Đường dẫn mở rộng /map-test hoặc /map/123 hoặc /output-support/foo không khớp.',
    'Trang quản trị /admin/ai-knowledge không nằm trong whitelist.',
  ]

  for (const input of untouchedCases) {
    assert.deepEqual(splitTextWithInternalRoutes(input), [{ type: 'text', value: input }])
  }
})

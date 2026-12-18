import test from 'node:test'
import assert from 'node:assert/strict'
import {
  MEKA_AI_MAX_IMAGE_BYTES,
  encodeCropImageToDataUrl,
  extractImageFileFromClipboardData,
  resolvePastedImageName,
  validateCropImageFile,
  verifyBrowserImageDecodable,
} from '../../src/features/meka-ai/cropImageValidation.ts'

function createMockFile(name: string, type: string, sizeBytes: number): File {
  const bytes = new Uint8Array(sizeBytes)
  return new File([bytes], name, { type })
}

test('validateCropImageFile accepts valid JPEG, PNG, WebP within 4 MB', () => {
  assert.equal(validateCropImageFile(createMockFile('leaf.jpg', 'image/jpeg', 1024)), null)
  assert.equal(validateCropImageFile(createMockFile('leaf.png', 'image/png', 2048)), null)
  assert.equal(
    validateCropImageFile(createMockFile('leaf.webp', 'image/webp', MEKA_AI_MAX_IMAGE_BYTES)),
    null
  )
})

test('validateCropImageFile rejects > 4 MB, 0-byte, GIF, HEIC, and non-image MIME types', () => {
  const over4Mb = validateCropImageFile(
    createMockFile('huge.jpg', 'image/jpeg', MEKA_AI_MAX_IMAGE_BYTES + 1)
  )
  assert.match(over4Mb ?? '', /4 MB/)

  const empty = validateCropImageFile(createMockFile('empty.png', 'image/png', 0))
  assert.match(empty ?? '', /rỗng|không hợp lệ/i)

  const gif = validateCropImageFile(createMockFile('anim.gif', 'image/gif', 512))
  assert.match(gif ?? '', /JPG, PNG hoặc WebP/)

  const heic = validateCropImageFile(createMockFile('iphone.heic', 'image/heic', 512))
  assert.match(heic ?? '', /JPG, PNG hoặc WebP/)

  const txt = validateCropImageFile(createMockFile('notes.txt', 'text/plain', 512))
  assert.match(txt ?? '', /JPG, PNG hoặc WebP/)
})

test('verifyBrowserImageDecodable resolves for valid image and revokes object URL', async () => {
  const origImage = globalThis.Image
  const origCreate = URL.createObjectURL
  const origRevoke = URL.revokeObjectURL
  const revoked: string[] = []

  try {
    URL.createObjectURL = () => 'blob:mock-valid-1'
    URL.revokeObjectURL = (u: string) => {
      revoked.push(u)
    }
    class MockValidImage {
      naturalWidth = 640
      naturalHeight = 480
      onload: (() => void) | null = null
      onerror: (() => void) | null = null
      set src(_val: string) {
        queueMicrotask(() => this.onload?.())
      }
    }
    globalThis.Image = MockValidImage as unknown as typeof Image

    await verifyBrowserImageDecodable(createMockFile('ok.jpg', 'image/jpeg', 256))
    assert.deepEqual(revoked, ['blob:mock-valid-1'])
  } finally {
    globalThis.Image = origImage
    URL.createObjectURL = origCreate
    URL.revokeObjectURL = origRevoke
  }
})

test('verifyBrowserImageDecodable rejects fake-extension or corrupt image and still revokes object URL', async () => {
  const origImage = globalThis.Image
  const origCreate = URL.createObjectURL
  const origRevoke = URL.revokeObjectURL
  const revoked: string[] = []

  try {
    URL.createObjectURL = () => 'blob:mock-corrupt-1'
    URL.revokeObjectURL = (u: string) => {
      revoked.push(u)
    }

    // Case 1: Image decode fails (e.g. .txt renamed to .jpg)
    class MockErrorImage {
      naturalWidth = 0
      naturalHeight = 0
      onload: (() => void) | null = null
      onerror: (() => void) | null = null
      set src(_val: string) {
        queueMicrotask(() => this.onerror?.())
      }
    }
    globalThis.Image = MockErrorImage as unknown as typeof Image

    await assert.rejects(
      () => verifyBrowserImageDecodable(createMockFile('fake.jpg', 'image/jpeg', 128)),
      /không phải hình ảnh hợp lệ|ảnh bị lỗi/i
    )
    assert.deepEqual(revoked, ['blob:mock-corrupt-1'])

    // Case 2: Image fires onload with 0x0 natural dimensions
    revoked.length = 0
    URL.createObjectURL = () => 'blob:mock-zero-dim'
    class MockZeroDimImage {
      naturalWidth = 0
      naturalHeight = 0
      onload: (() => void) | null = null
      onerror: (() => void) | null = null
      set src(_val: string) {
        queueMicrotask(() => this.onload?.())
      }
    }
    globalThis.Image = MockZeroDimImage as unknown as typeof Image

    await assert.rejects(
      () => verifyBrowserImageDecodable(createMockFile('zero.png', 'image/png', 128)),
      /không phải hình ảnh hợp lệ|ảnh bị lỗi/i
    )
    assert.deepEqual(revoked, ['blob:mock-zero-dim'])
  } finally {
    globalThis.Image = origImage
    URL.createObjectURL = origCreate
    URL.revokeObjectURL = origRevoke
  }
})

test('encodeCropImageToDataUrl rejects corrupt image before FileReader runs', async () => {
  const origImage = globalThis.Image
  const origCreate = URL.createObjectURL
  const origRevoke = URL.revokeObjectURL

  try {
    URL.createObjectURL = () => 'blob:mock-bad-encode'
    URL.revokeObjectURL = () => {}
    class MockErrorImage {
      naturalWidth = 0
      naturalHeight = 0
      onload: (() => void) | null = null
      onerror: (() => void) | null = null
      set src(_val: string) {
        queueMicrotask(() => this.onerror?.())
      }
    }
    globalThis.Image = MockErrorImage as unknown as typeof Image

    await assert.rejects(
      () => encodeCropImageToDataUrl(createMockFile('fake.jpg', 'image/jpeg', 128)),
      /không phải hình ảnh hợp lệ|ảnh bị lỗi/i
    )
  } finally {
    globalThis.Image = origImage
    URL.createObjectURL = origCreate
    URL.revokeObjectURL = origRevoke
  }
})

test('extractImageFileFromClipboardData extracts Win+Shift+S screenshot from items and generates readable name', () => {
  const screenshot = createMockFile('image.png', 'image/png', 2048)
  const extracted = extractImageFileFromClipboardData({
    items: [
      { kind: 'string', type: 'text/html' },
      { kind: 'file', type: 'image/png', getAsFile: () => screenshot },
    ],
    files: [],
  })

  assert.equal(extracted, screenshot)
  assert.equal(resolvePastedImageName(extracted!), 'anh-dan-clipboard.png')
  assert.equal(resolvePastedImageName({ name: '', type: 'image/jpeg' }), 'anh-dan-clipboard.jpg')
})

test('extractImageFileFromClipboardData falls back to clipboardData.files and preserves real filename', () => {
  const copiedFile = createMockFile('la-xoai-benh.webp', 'image/webp', 4096)
  const extracted = extractImageFileFromClipboardData({
    items: [],
    files: [copiedFile],
  })

  assert.equal(extracted, copiedFile)
  assert.equal(resolvePastedImageName(extracted!), 'la-xoai-benh.webp')
})

test('extractImageFileFromClipboardData returns null for plain text or non-image pastes', () => {
  const textOnly = extractImageFileFromClipboardData({
    items: [{ kind: 'string', type: 'text/plain' }],
    files: [],
  })
  assert.equal(textOnly, null)

  const docFile = createMockFile('bao-cao.pdf', 'application/pdf', 1024)
  const nonImageFile = extractImageFileFromClipboardData({
    items: [{ kind: 'file', type: 'application/pdf', getAsFile: () => docFile }],
    files: [docFile],
  })
  assert.equal(nonImageFile, null)
})

test('pasted oversized or unsupported image is surfaced to unified validation pipeline', () => {
  const gifPaste = createMockFile('clip.gif', 'image/gif', 512)
  const extractedGif = extractImageFileFromClipboardData({
    items: [{ kind: 'file', type: 'image/gif', getAsFile: () => gifPaste }],
  })
  assert.equal(extractedGif, gifPaste)
  assert.match(validateCropImageFile(extractedGif!) ?? '', /JPG, PNG hoặc WebP/)

  const hugePaste = createMockFile('huge.png', 'image/png', MEKA_AI_MAX_IMAGE_BYTES + 10)
  const extractedHuge = extractImageFileFromClipboardData({
    items: [{ kind: 'file', type: 'image/png', getAsFile: () => hugePaste }],
  })
  assert.equal(extractedHuge, hugePaste)
  assert.match(validateCropImageFile(extractedHuge!) ?? '', /4 MB/)
})

import assert from 'node:assert/strict'
import test from 'node:test'

import {
  PEST_DIAGNOSIS_NOTE_MAX_LENGTH,
  PEST_SYMPTOM_OPTIONS,
  PLANT_PART_OPTIONS,
  buildPestDiagnosisPrompt,
  createInitialPestDiagnosisContext,
  getCropDiagnosisProfile,
  toggleSymptomSelection,
} from '../../src/features/meka-ai/pestDiagnosisPrompt.ts'

test('provides default orchard plant part and symptom options', () => {
  assert.deepEqual(
    PLANT_PART_OPTIONS.map((o) => o.label),
    ['Lá', 'Thân/cành', 'Quả', 'Rễ', 'Chưa xác định']
  )
  assert.deepEqual(
    PEST_SYMPTOM_OPTIONS.map((o) => o.label),
    ['Vàng lá', 'Đốm nâu', 'Xì mủ', 'Héo cây', 'Sâu ăn lá', 'Thối rễ', 'Nấm mốc', 'Khác', 'Chưa rõ']
  )
})

test('getCropDiagnosisProfile adapts parts and symptoms for Rice (Lúa nước) and Vegetables', () => {
  const rice = getCropDiagnosisProfile({ cropSlug: 'lua-nuoc', cropName: 'Lúa nước' })
  assert.equal(rice.key, 'rice')
  assert.deepEqual(
    rice.plantParts.map((o) => o.label),
    ['Lá', 'Thân', 'Bông', 'Hạt', 'Rễ', 'Chưa xác định']
  )
  assert.ok(rice.symptoms.some((s) => s.label === 'Lem lép hạt'))
  assert.ok(rice.symptoms.some((s) => s.label === 'Chích hút / rầy'))

  const watermelon = getCropDiagnosisProfile({ cropSlug: 'dua-hau', cropName: 'Dưa hấu' })
  assert.equal(watermelon.key, 'vegetable_short_term')
  assert.ok(watermelon.plantParts.some((p) => p.label === 'Thân/dây'))

  const mango = getCropDiagnosisProfile({ cropSlug: 'xoai', cropName: 'Xoài' })
  assert.equal(mango.key, 'orchard')
  assert.ok(mango.plantParts.some((p) => p.label === 'Thân/cành'))
})

test('toggleSymptomSelection supports multi-select and keeps "Chưa rõ" mutually exclusive', () => {
  let list = toggleSymptomSelection([], 'yellowing')
  list = toggleSymptomSelection(list, 'brown_spot')
  assert.deepEqual(list, ['yellowing', 'brown_spot'])

  // Selecting "Chưa rõ" clears specific symptoms
  list = toggleSymptomSelection(list, 'unclear')
  assert.deepEqual(list, ['unclear'])

  // Selecting a specific symptom clears "Chưa rõ"
  list = toggleSymptomSelection(list, 'gummosis')
  assert.deepEqual(list, ['gummosis'])

  // Deselecting returns empty array
  list = toggleSymptomSelection(list, 'gummosis')
  assert.deepEqual(list, [])
})

test('buildPestDiagnosisPrompt distinguishes user-provided notes from AI visual inspection', () => {
  const prompt = buildPestDiagnosisPrompt({
    cropName: 'Xoài',
    cropSlug: 'xoai',
    plantPart: 'leaf',
    symptoms: ['yellowing', 'brown_spot'],
    additionalNotes: '  Xuất hiện nhiều sau đợt mưa 3 ngày  ',
  })

  assert.match(prompt, /Xoài/)
  assert.match(prompt, /sâu bệnh hại/)
  assert.match(prompt, /bộ phận nghi ảnh hưởng: Lá/)
  assert.match(prompt, /Vàng lá, Đốm nâu/)
  assert.match(prompt, /Xuất hiện nhiều sau đợt mưa 3 ngày/)
  assert.match(prompt, /đối chiếu lại theo ảnh thực tế/)
  assert.match(prompt, /phân biệt biểu hiện thực tế quan sát được trên ảnh/)
})

test('buildPestDiagnosisPrompt uses rice-specific labels for Lúa nước', () => {
  const prompt = buildPestDiagnosisPrompt({
    cropName: 'Lúa nước',
    cropSlug: 'lua-nuoc',
    plantPart: 'panicle',
    symptoms: ['panicle_blight', 'grain_discoloration'],
    additionalNotes: 'Lúa đang trỗ bông 65 ngày sau sạ',
  })

  assert.match(prompt, /Lúa nước/)
  assert.match(prompt, /bộ phận nghi ảnh hưởng: Bông/)
  assert.match(prompt, /Khô bông \/ thối cổ bông, Lem lép hạt/)
  assert.match(prompt, /65 ngày sau sạ/)
})

test('buildPestDiagnosisPrompt handles empty/unknown selections gracefully without forcing diagnosis', () => {
  const init = createInitialPestDiagnosisContext()
  const prompt = buildPestDiagnosisPrompt({
    cropName: 'Sầu riêng',
    cropSlug: 'sau-rieng',
    plantPart: init.plantPart,
    symptoms: init.symptoms,
    additionalNotes: init.additionalNotes,
  })

  assert.match(prompt, /Sầu riêng/)
  assert.match(prompt, /chưa chọn bộ phận hoặc triệu chứng cụ thể/)
  assert.match(prompt, /quan sát được trực tiếp trên ảnh/)
})

test('buildPestDiagnosisPrompt supports "Chưa rõ" symptom and enforces note length cap', () => {
  const longNote = 'a'.repeat(PEST_DIAGNOSIS_NOTE_MAX_LENGTH + 50)
  const prompt = buildPestDiagnosisPrompt({
    cropName: 'Thanh long',
    cropSlug: 'thanh-long',
    plantPart: 'stem_branch',
    symptoms: ['unclear'],
    additionalNotes: longNote,
  })

  assert.match(prompt, /Thanh long/)
  assert.match(prompt, /Thân\/cành/)
  assert.match(prompt, /chưa rõ biểu hiện cụ thể/)
  assert.ok(prompt.includes('a'.repeat(PEST_DIAGNOSIS_NOTE_MAX_LENGTH)))
  assert.ok(!prompt.includes('a'.repeat(PEST_DIAGNOSIS_NOTE_MAX_LENGTH + 1)))
})

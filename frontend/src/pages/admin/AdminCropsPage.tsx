import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import {
  BookOpen,
  CheckCircle2,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Plus,
  RotateCw,
  Save,
  Search,
  ShieldCheck,
  Sprout,
  Trash2,
  XCircle,
} from 'lucide-react'
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  Input,
  Modal,
  Select,
  Skeleton,
  Textarea,
} from '../../components/ui'
import {
  cropLibraryService,
  type AdminCropCategoryItem,
  type AdminCropGrowthStageInput,
  type AdminCropItem,
  type AdminCropListSummary,
  type AdminKnowledgeSourceItem,
  type SaveAdminCropPayload,
} from '../../services/api/cropLibraryService'
import { formatAdminDateTime } from '../../types/adminPortal'
import { parseApiValidationError } from '../../utils/apiError'

type CropFormTab = 'basic' | 'agronomy' | 'stages' | 'sources'

interface StageDraft {
  stage_code: string
  stage_name: string
  approximate_duration_days: string
  description: string
  key_care_tasks_text: string
  sensitive_issues_text: string
}

interface CropFormDraft {
  common_name: string
  slug: string
  code: string
  scientific_name: string
  category_id: string
  short_description: string
  soil_requirements: string
  climate_requirements: string
  regional_suitability: string
  publication_notes: string
  is_public: boolean
  was_public: boolean
  source_verified_confirmed: boolean
  source_ids: number[]
  growth_stages: StageDraft[]
}

interface SourceFormDraft {
  code: string
  title: string
  author_organization: string
  publisher: string
  legal_decision_no: string
  url: string
  accessed_at: string
  scope: string
  supported_topics_text: string
}

function slugifyVi(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 100)
}

function linesToArray(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
}

function emptyCropDraft(defaultCategoryId = ''): CropFormDraft {
  return {
    common_name: '',
    slug: '',
    code: '',
    scientific_name: '',
    category_id: defaultCategoryId,
    short_description: '',
    soil_requirements: '',
    climate_requirements: '',
    regional_suitability: 'Nam Bộ',
    publication_notes: '',
    is_public: false,
    was_public: false,
    source_verified_confirmed: false,
    source_ids: [],
    growth_stages: [],
  }
}

function emptySourceDraft(): SourceFormDraft {
  return {
    code: '',
    title: '',
    author_organization: '',
    publisher: '',
    legal_decision_no: '',
    url: '',
    accessed_at: new Date().toISOString().slice(0, 10),
    scope: 'SOUTHERN_VIETNAM_ONLY',
    supported_topics_text: '',
  }
}

function cropToDraft(crop: AdminCropItem): CropFormDraft {
  const isPublished = Boolean(crop.is_public && crop.is_public_eligible)
  return {
    common_name: crop.common_name,
    slug: crop.slug,
    code: crop.code,
    scientific_name: crop.scientific_name || '',
    category_id: String(crop.category_id),
    short_description: crop.short_description,
    soil_requirements: crop.soil_requirements || '',
    climate_requirements: crop.climate_requirements || '',
    regional_suitability: crop.regional_suitability || 'Nam Bộ',
    publication_notes: crop.publication_notes || '',
    is_public: isPublished,
    was_public: isPublished,
    source_verified_confirmed: isPublished,
    source_ids: (crop.sources || []).map((s) => s.id),
    growth_stages: (crop.growth_stages || []).map((st) => ({
      stage_code: st.stage_code || '',
      stage_name: st.stage_name,
      approximate_duration_days: st.approximate_duration_days || '',
      description: st.description || '',
      key_care_tasks_text: (st.key_care_tasks || []).join('\n'),
      sensitive_issues_text: (st.sensitive_issues || []).join('\n'),
    })),
  }
}

export function AdminCropsPage() {
  // Reference lists from MySQL
  const [categories, setCategories] = useState<AdminCropCategoryItem[]>([])
  const [sources, setSources] = useState<AdminKnowledgeSourceItem[]>([])

  // Filters & Pagination
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL')
  const [publicFilter, setPublicFilter] = useState<'ALL' | 'true' | 'false'>('ALL')
  const [searchInput, setSearchInput] = useState('')
  const [appliedQuery, setAppliedQuery] = useState('')
  const [page, setPage] = useState(1)

  // List state
  const [crops, setCrops] = useState<AdminCropItem[]>([])
  const [summary, setSummary] = useState<AdminCropListSummary>({
    total: 0,
    published: 0,
    verified_unpublished: 0,
    source_checked: 0,
    draft: 0,
  })
  const [meta, setMeta] = useState<{ current_page: number; last_page: number; total: number }>({
    current_page: 1,
    last_page: 1,
    total: 0,
  })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [banner, setBanner] = useState<{ variant: 'success' | 'error'; text: string } | null>(null)
  const reqSeqRef = useRef(0)

  // Create / Edit Crop Modal
  const [editorOpen, setEditorOpen] = useState(false)
  const [editorMode, setEditorMode] = useState<'create' | 'edit'>('create')
  const [editingCropId, setEditingCropId] = useState<number | null>(null)
  const [editorLoading, setEditorLoading] = useState(false)
  const [editorTab, setEditorTab] = useState<CropFormTab>('basic')
  const [slugTouched, setSlugTouched] = useState(false)
  const [codeTouched, setCodeTouched] = useState(false)
  const [draft, setDraft] = useState<CropFormDraft>(() => emptyCropDraft())
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [savingCrop, setSavingCrop] = useState(false)

  // Quick Publish / Hide Modal
  const [visibilityModal, setVisibilityModal] = useState<{
    mode: 'publish' | 'unpublish'
    crop: AdminCropItem
  } | null>(null)
  const [visibilityNotes, setVisibilityNotes] = useState('')
  const [visibilitySourceConfirmed, setVisibilitySourceConfirmed] = useState(false)
  const [visibilityError, setVisibilityError] = useState<string | null>(null)
  const [updatingVisibility, setUpdatingVisibility] = useState(false)

  // Create / Edit Knowledge Source Modal
  const [sourceModalOpen, setSourceModalOpen] = useState(false)
  const [editingSourceId, setEditingSourceId] = useState<number | null>(null)
  const [sourceDraft, setSourceDraft] = useState<SourceFormDraft>(() => emptySourceDraft())
  const [sourceError, setSourceError] = useState<string | null>(null)
  const [savingSource, setSavingSource] = useState(false)

  const loadReferenceData = useCallback(async () => {
    try {
      const [catList, sourceList] = await Promise.all([
        cropLibraryService.getAdminCategories(),
        cropLibraryService.getAdminKnowledgeSources(),
      ])
      setCategories(catList)
      setSources(sourceList)
    } catch {
      // Handled gracefully when main crops fetch runs
    }
  }, [])

  const fetchCrops = useCallback(async () => {
    const seq = ++reqSeqRef.current
    try {
      setLoading(true)
      setError(null)
      const res = await cropLibraryService.getAdminCrops({
        category_id: categoryFilter === 'ALL' ? 'ALL' : Number(categoryFilter),
        is_public: publicFilter,
        q: appliedQuery,
        page,
        per_page: 20,
      })
      if (seq !== reqSeqRef.current) return
      setCrops(res.data || [])
      if (res.summary) {
        setSummary(res.summary)
      }
      setMeta({
        current_page: res.meta?.current_page ?? 1,
        last_page: res.meta?.last_page ?? 1,
        total: res.meta?.total ?? (res.data?.length || 0),
      })
    } catch (err) {
      if (seq !== reqSeqRef.current) return
      setError(parseApiValidationError(err, 'Không thể tải danh sách cây trồng.').message)
    } finally {
      if (seq === reqSeqRef.current) {
        setLoading(false)
      }
    }
  }, [categoryFilter, publicFilter, appliedQuery, page])

  useEffect(() => {
    void Promise.resolve().then(() => loadReferenceData())
  }, [loadReferenceData])

  useEffect(() => {
    void Promise.resolve().then(() => fetchCrops())
  }, [fetchCrops])

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault()
    setPage(1)
    setAppliedQuery(searchInput.trim())
  }

  const openCreateModal = () => {
    setEditorMode('create')
    setEditingCropId(null)
    setEditorTab('basic')
    setSlugTouched(false)
    setCodeTouched(false)
    setFieldErrors({})
    setFormError(null)
    setDraft(emptyCropDraft(categories[0] ? String(categories[0].id) : ''))
    setEditorOpen(true)
  }

  const openEditModal = async (cropId: number) => {
    setEditorMode('edit')
    setEditingCropId(cropId)
    setEditorTab('basic')
    setSlugTouched(true)
    setCodeTouched(true)
    setFieldErrors({})
    setFormError(null)
    setEditorLoading(true)
    setEditorOpen(true)

    try {
      const detail = await cropLibraryService.getAdminCropDetail(cropId)
      setDraft(cropToDraft(detail))
    } catch (err) {
      setFormError(parseApiValidationError(err, 'Không thể tải chi tiết hồ sơ cây trồng.').message)
    } finally {
      setEditorLoading(false)
    }
  }

  const handleCommonNameChange = (value: string) => {
    setDraft((prev) => {
      const next: CropFormDraft = { ...prev, common_name: value }
      if (editorMode === 'create') {
        const autoSlug = slugifyVi(value)
        if (!slugTouched) next.slug = autoSlug
        if (!codeTouched) next.code = autoSlug ? `crop-${autoSlug}`.slice(0, 50) : ''
      }
      return next
    })
  }

  const toggleSourceSelection = (sourceId: number) => {
    setDraft((prev) => {
      const exists = prev.source_ids.includes(sourceId)
      return {
        ...prev,
        source_ids: exists
          ? prev.source_ids.filter((id) => id !== sourceId)
          : [...prev.source_ids, sourceId],
      }
    })
  }

  const addGrowthStage = () => {
    setDraft((prev) => ({
      ...prev,
      growth_stages: [
        ...prev.growth_stages,
        {
          stage_code: '',
          stage_name: '',
          approximate_duration_days: '',
          description: '',
          key_care_tasks_text: '',
          sensitive_issues_text: '',
        },
      ],
    }))
  }

  const updateGrowthStage = (index: number, patch: Partial<StageDraft>) => {
    setDraft((prev) => ({
      ...prev,
      growth_stages: prev.growth_stages.map((st, idx) => (idx === index ? { ...st, ...patch } : st)),
    }))
  }

  const removeGrowthStage = (index: number) => {
    setDraft((prev) => ({
      ...prev,
      growth_stages: prev.growth_stages.filter((_, idx) => idx !== index),
    }))
  }

  const hasDraftAgronomyContent =
    draft.soil_requirements.trim() !== '' ||
    draft.climate_requirements.trim() !== '' ||
    draft.growth_stages.some((st) => st.stage_name.trim() !== '')

  const handleSaveCrop = async (e: FormEvent) => {
    e.preventDefault()
    setFieldErrors({})
    setFormError(null)

    const localErrors: Record<string, string> = {}
    if (!draft.common_name.trim()) localErrors.common_name = 'Vui lòng nhập tên cây trồng.'
    if (!draft.category_id) localErrors.category_id = 'Vui lòng chọn nhóm cây trồng.'
    if (draft.short_description.trim().length < 10) {
      localErrors.short_description = 'Mô tả ngắn cần tối thiểu 10 ký tự.'
    }
    if (Object.keys(localErrors).length > 0) {
      setFieldErrors(localErrors)
      setEditorTab('basic')
      return
    }

    if (draft.is_public) {
      if (!hasDraftAgronomyContent) {
        setFormError(
          'Cần nhập điều kiện sinh trưởng hoặc ít nhất 1 giai đoạn sinh trưởng trước khi hiển thị công khai.',
        )
        setEditorTab('agronomy')
        return
      }
      if (draft.source_ids.length < 1) {
        setFormError('Cần đính kèm ít nhất 1 nguồn tài liệu tham khảo trước khi hiển thị công khai.')
        setEditorTab('sources')
        return
      }
      if (!draft.was_public && !draft.source_verified_confirmed) {
        setFormError(
          'Vui lòng tick xác nhận đã kiểm tra đối chiếu nội dung với tài liệu nguồn đính kèm trước khi hiển thị công khai.',
        )
        return
      }
    }

    const stagesPayload: AdminCropGrowthStageInput[] = draft.growth_stages
      .filter((st) => st.stage_name.trim() !== '')
      .map((st, idx) => ({
        stage_code: st.stage_code.trim() || undefined,
        stage_name: st.stage_name.trim(),
        order_index: idx + 1,
        approximate_duration_days: st.approximate_duration_days.trim() || null,
        description: st.description.trim() || null,
        key_care_tasks: linesToArray(st.key_care_tasks_text),
        sensitive_issues: linesToArray(st.sensitive_issues_text),
      }))

    const payload: SaveAdminCropPayload = {
      common_name: draft.common_name.trim(),
      slug: draft.slug.trim() || undefined,
      code: draft.code.trim() || undefined,
      scientific_name: draft.scientific_name.trim() || null,
      category_id: Number(draft.category_id),
      short_description: draft.short_description.trim(),
      soil_requirements: draft.soil_requirements.trim() || null,
      climate_requirements: draft.climate_requirements.trim() || null,
      regional_suitability: draft.regional_suitability.trim() || 'Nam Bộ',
      publication_notes: draft.publication_notes.trim() || null,
      is_public: draft.is_public,
      source_verified_confirmed: draft.is_public
        ? draft.was_public || draft.source_verified_confirmed
        : false,
      source_ids: draft.source_ids,
      growth_stages: stagesPayload,
    }

    try {
      setSavingCrop(true)
      const res =
        editorMode === 'create'
          ? await cropLibraryService.createAdminCrop(payload)
          : await cropLibraryService.updateAdminCrop(editingCropId!, payload)

      setEditorOpen(false)
      setBanner({ variant: 'success', text: res.message })
      await Promise.all([fetchCrops(), loadReferenceData()])
    } catch (err) {
      const parsed = parseApiValidationError(err, 'Không thể lưu hồ sơ cây trồng.')
      setFormError(parsed.message)
      if (parsed.fieldErrors) {
        const nextFieldErrors: Record<string, string> = {}
        for (const [k, msg] of Object.entries(parsed.fieldErrors)) {
          nextFieldErrors[k] = msg
        }
        setFieldErrors(nextFieldErrors)
      }
    } finally {
      setSavingCrop(false)
    }
  }

  const openVisibilityModal = (mode: 'publish' | 'unpublish', crop: AdminCropItem) => {
    setVisibilityModal({ mode, crop })
    setVisibilityNotes(crop.publication_notes || '')
    setVisibilitySourceConfirmed(false)
    setVisibilityError(null)
  }

  const handleConfirmVisibility = async (e: FormEvent) => {
    e.preventDefault()
    if (!visibilityModal) return

    try {
      setUpdatingVisibility(true)
      setVisibilityError(null)

      const res =
        visibilityModal.mode === 'publish'
          ? await cropLibraryService.publishAdminCrop(visibilityModal.crop.id, {
              source_verified_confirmed: visibilitySourceConfirmed,
              publication_notes: visibilityNotes,
            })
          : await cropLibraryService.unpublishAdminCrop(visibilityModal.crop.id, visibilityNotes)

      setVisibilityModal(null)
      setBanner({ variant: 'success', text: res.message })
      await Promise.all([fetchCrops(), loadReferenceData()])
    } catch (err) {
      setVisibilityError(
        parseApiValidationError(err, 'Không thể cập nhật trạng thái hiển thị.').message,
      )
    } finally {
      setUpdatingVisibility(false)
    }
  }

  const openCreateSourceModal = () => {
    setEditingSourceId(null)
    setSourceDraft(emptySourceDraft())
    setSourceError(null)
    setSourceModalOpen(true)
  }

  const openEditSourceModal = (src: AdminKnowledgeSourceItem) => {
    setEditingSourceId(src.id)
    setSourceDraft({
      code: src.code || '',
      title: src.title || '',
      author_organization: src.author_organization || '',
      publisher: src.publisher || '',
      legal_decision_no: src.legal_decision_no || '',
      url: src.url || '',
      accessed_at: src.accessed_at ? src.accessed_at.slice(0, 10) : '',
      scope: src.scope || 'SOUTHERN_VIETNAM_ONLY',
      supported_topics_text: (src.supported_topics || []).join('\n'),
    })
    setSourceError(null)
    setSourceModalOpen(true)
  }

  const handleSaveSource = async (e: FormEvent) => {
    e.preventDefault()
    setSourceError(null)

    if (
      !sourceDraft.title.trim() ||
      !sourceDraft.author_organization.trim() ||
      !sourceDraft.publisher.trim()
    ) {
      setSourceError('Vui lòng nhập đầy đủ tiêu đề, cơ quan biên soạn và đơn vị ban hành.')
      return
    }

    const payload = {
      code: sourceDraft.code.trim() || undefined,
      title: sourceDraft.title.trim(),
      author_organization: sourceDraft.author_organization.trim(),
      publisher: sourceDraft.publisher.trim(),
      legal_decision_no: sourceDraft.legal_decision_no.trim() || null,
      url: sourceDraft.url.trim() || null,
      accessed_at: sourceDraft.accessed_at.trim() || null,
      scope: sourceDraft.scope.trim() || 'SOUTHERN_VIETNAM_ONLY',
      supported_topics: linesToArray(sourceDraft.supported_topics_text),
    }

    try {
      setSavingSource(true)
      if (editingSourceId !== null) {
        const res = await cropLibraryService.updateKnowledgeSource(editingSourceId, payload)
        setSources((prev) => prev.map((item) => (item.id === res.data.id ? res.data : item)))
        setSourceModalOpen(false)
        setEditingSourceId(null)
        setSourceDraft(emptySourceDraft())
        setBanner({ variant: 'success', text: res.message })
      } else {
        const res = await cropLibraryService.createKnowledgeSource(payload)
        setSources((prev) => [res.data, ...prev])
        if (editorOpen) {
          setDraft((prev) => ({
            ...prev,
            source_ids: prev.source_ids.includes(res.data.id)
              ? prev.source_ids
              : [...prev.source_ids, res.data.id],
          }))
        }
        setSourceModalOpen(false)
        setSourceDraft(emptySourceDraft())
        setBanner({ variant: 'success', text: res.message })
      }
    } catch (err) {
      setSourceError(
        parseApiValidationError(
          err,
          editingSourceId !== null
            ? 'Không thể cập nhật nguồn tài liệu.'
            : 'Không thể thêm nguồn tài liệu.',
        ).message,
      )
    } finally {
      setSavingSource(false)
    }
  }

  const draftOrHiddenCount = Math.max(0, summary.total - summary.published)

  const modalCropChecks = visibilityModal
    ? {
        hasContent:
          Boolean(visibilityModal.crop.soil_requirements?.trim()) ||
          Boolean(visibilityModal.crop.climate_requirements?.trim()) ||
          (visibilityModal.crop.growth_stages_count ?? 0) > 0,
        hasSources:
          (visibilityModal.crop.sources_count ?? visibilityModal.crop.sources?.length ?? 0) >= 1,
      }
    : null

  const canConfirmVisibility =
    visibilityModal?.mode === 'unpublish' ||
    Boolean(
      modalCropChecks &&
        modalCropChecks.hasContent &&
        modalCropChecks.hasSources &&
        visibilitySourceConfirmed,
    )

  return (
    <div className="p-4 sm:p-6 max-w-6xl mx-auto space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold font-heading text-slate-900">
            Quản lý Thư viện cây trồng
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Thêm, cập nhật kiến thức canh tác và quản lý trạng thái hiển thị công khai cho Thư viện, Nông dân, Thương nhân và Bản đồ.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            variant="secondary"
            size="sm"
            onClick={openCreateSourceModal}
            icon={<BookOpen className="w-3.5 h-3.5" />}
          >
            Thêm nguồn tài liệu
          </Button>
          <Button
            variant="primary"
            size="sm"
            id="admin-create-crop-btn"
            onClick={openCreateModal}
            icon={<Plus className="w-4 h-4" />}
          >
            Thêm cây trồng
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              void fetchCrops()
              void loadReferenceData()
            }}
            disabled={loading}
            icon={<RotateCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />}
          >
            Làm mới
          </Button>
        </div>
      </div>

      {banner && (
        <Alert variant={banner.variant}>
          <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
            <span>{banner.text}</span>
            <button
              type="button"
              onClick={() => setBanner(null)}
              className="text-xs font-semibold underline cursor-pointer shrink-0"
            >
              Đóng
            </button>
          </div>
        </Alert>
      )}

      {error && (
        <Alert variant="error">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span>{error}</span>
            <Button size="sm" variant="secondary" onClick={fetchCrops}>
              Thử lại
            </Button>
          </div>
        </Alert>
      )}

      {/* Clean 3-Card KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Tổng hồ sơ cây trồng</span>
              <Sprout className="w-4 h-4 text-slate-400" aria-hidden="true" />
            </div>
            <div className="mt-2 text-2xl font-bold font-heading text-slate-900 tabular-nums">
              {summary.total}
            </div>
            <div className="mt-1 text-xs text-slate-500">
              {categories.length} nhóm cây trồng Nam Bộ
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs font-medium text-emerald-700">
              <span>Đang hiển thị công khai</span>
              <ShieldCheck className="w-4 h-4 text-emerald-600" aria-hidden="true" />
            </div>
            <div className="mt-2 text-2xl font-bold font-heading text-emerald-800 tabular-nums">
              {summary.published}
            </div>
            <div className="mt-1 text-xs text-slate-500">
              Đọc ngay trên Thư viện &amp; dùng trong bộ lọc
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs font-medium text-amber-700">
              <span>Bản nháp / Đang ẩn</span>
              <FileText className="w-4 h-4 text-amber-600" aria-hidden="true" />
            </div>
            <div className="mt-2 text-2xl font-bold font-heading text-slate-900 tabular-nums">
              {draftOrHiddenCount}
            </div>
            <div className="mt-1 text-xs text-slate-500">
              Chỉ hiển thị nội bộ trong Cổng Quản trị
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filter Bar */}
      <Card>
        <CardContent className="p-4">
          <form
            onSubmit={handleSearchSubmit}
            className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
          >
            <div className="md:col-span-5">
              <Input
                label="Tìm cây trồng"
                placeholder="Tên cây, tên khoa học hoặc slug..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                icon={<Search className="w-4 h-4" />}
              />
            </div>

            <div className="md:col-span-3">
              <Select
                label="Nhóm cây trồng"
                value={categoryFilter}
                onChange={(e) => {
                  setCategoryFilter(e.target.value)
                  setPage(1)
                }}
              >
                <option value="ALL">Tất cả nhóm cây</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={String(cat.id)}>
                    {cat.name} ({cat.crops_count})
                  </option>
                ))}
              </Select>
            </div>

            <div className="md:col-span-3">
              <Select
                label="Trạng thái hiển thị"
                value={publicFilter}
                onChange={(e) => {
                  setPublicFilter(e.target.value as 'ALL' | 'true' | 'false')
                  setPage(1)
                }}
              >
                <option value="ALL">Tất cả trạng thái</option>
                <option value="true">Đang hiển thị công khai</option>
                <option value="false">Bản nháp / Đang ẩn</option>
              </Select>
            </div>

            <div className="md:col-span-1">
              <Button type="submit" variant="primary" size="md" className="w-full">
                Lọc
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Crop Records Table */}
      <Card>
        <CardContent className="p-0">
          {loading ? (
            <div className="p-5 space-y-3">
              <Skeleton variant="rectangular" height={56} />
              <Skeleton variant="rectangular" height={56} />
              <Skeleton variant="rectangular" height={56} />
            </div>
          ) : crops.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
                <Sprout className="w-6 h-6" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <h2 className="font-heading font-semibold text-base text-slate-900">
                  Chưa có hồ sơ cây trồng phù hợp bộ lọc
                </h2>
                <p className="text-sm text-slate-600 max-w-md mx-auto">
                  Bạn có thể thêm mới hồ sơ cây trồng, lưu bản nháp hoặc đính kèm nguồn tham khảo để hiển thị công khai ngay.
                </p>
              </div>
              <Button
                variant="primary"
                size="sm"
                onClick={openCreateModal}
                icon={<Plus className="w-4 h-4" />}
              >
                Thêm cây trồng đầu tiên
              </Button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <th className="py-3 px-4">Cây trồng</th>
                    <th className="py-3 px-4">Nhóm cây</th>
                    <th className="py-3 px-4">Trạng thái</th>
                    <th className="py-3 px-4">Nội dung &amp; Nguồn</th>
                    <th className="py-3 px-4 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {crops.map((crop) => {
                    const isPublished = Boolean(crop.is_public && crop.is_public_eligible)
                    return (
                      <tr
                        key={crop.id}
                        data-testid={`admin-crop-row-${crop.slug}`}
                        className="hover:bg-slate-50/60 transition-colors"
                      >
                        <td className="py-3.5 px-4 align-top">
                          <div className="font-semibold text-slate-900">{crop.common_name}</div>
                          {crop.scientific_name && (
                            <div className="text-xs italic text-slate-500 mt-0.5">
                              {crop.scientific_name}
                            </div>
                          )}
                          <div className="text-[11px] font-mono text-slate-400 mt-1">
                            /{crop.slug}
                          </div>
                        </td>

                        <td className="py-3.5 px-4 align-top">
                          <span className="text-xs font-medium text-slate-700">
                            {crop.category?.name || 'Chưa phân nhóm'}
                          </span>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {crop.regional_suitability}
                          </div>
                        </td>

                        <td className="py-3.5 px-4 align-top space-y-1">
                          {isPublished ? (
                            <>
                              <Badge variant="success" size="sm" className="whitespace-nowrap">
                                Đang công khai
                              </Badge>
                              {crop.reviewed_by && (
                                <div className="text-[11px] text-slate-500 max-w-[220px]">
                                  Xác nhận: {crop.reviewed_by}
                                </div>
                              )}
                              {crop.publication_approved_at && (
                                <div className="text-[11px] text-slate-400">
                                  {formatAdminDateTime(crop.publication_approved_at)}
                                </div>
                              )}
                            </>
                          ) : (
                            <Badge variant="neutral" size="sm" className="whitespace-nowrap">
                              Bản nháp / Ẩn
                            </Badge>
                          )}
                        </td>

                        <td className="py-3.5 px-4 align-top">
                          <div className="text-xs text-slate-700 space-y-0.5">
                            <div>
                              <span className="font-semibold tabular-nums">
                                {crop.growth_stages_count ?? 0}
                              </span>{' '}
                              giai đoạn sinh trưởng
                            </div>
                            <div>
                              <span className="font-semibold tabular-nums">
                                {crop.sources_count ?? 0}
                              </span>{' '}
                              nguồn tham khảo
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {crop.crop_seasons_count ?? 0} mùa vụ liên kết
                            </div>
                          </div>
                        </td>

                        <td className="py-3.5 px-4 align-top text-right">
                          <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => void openEditModal(crop.id)}
                              icon={<Edit3 className="w-3.5 h-3.5" />}
                            >
                              Sửa
                            </Button>

                            {isPublished ? (
                              <>
                                <a
                                  href={`/farming-solutions/crops/${crop.slug}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[var(--radius-md,8px)] border border-slate-200 bg-white text-xs font-semibold text-emerald-700 hover:bg-emerald-50 transition-colors whitespace-nowrap"
                                  title="Xem trang kiến thức công khai"
                                >
                                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>Xem</span>
                                </a>
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  onClick={() => openVisibilityModal('unpublish', crop)}
                                  icon={<EyeOff className="w-3.5 h-3.5" />}
                                >
                                  Ẩn
                                </Button>
                              </>
                            ) : (
                              <Button
                                variant="primary"
                                size="sm"
                                onClick={() => openVisibilityModal('publish', crop)}
                                icon={<Eye className="w-3.5 h-3.5" />}
                              >
                                Hiển thị công khai
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Pagination Footer */}
          {meta.last_page > 1 && (
            <div className="flex items-center justify-between px-4 py-3 border-t border-slate-200 text-xs text-slate-600">
              <span>
                Trang {meta.current_page} / {meta.last_page} (Tổng {meta.total} hồ sơ)
              </span>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={meta.current_page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Trang trước
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={meta.current_page >= meta.last_page}
                  onClick={() => setPage((p) => Math.min(meta.last_page, p + 1))}
                >
                  Trang sau
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Knowledge Sources Reference Table (View, Create & Edit) */}
      <Card>
        <CardContent className="p-0">
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3.5 border-b border-slate-200">
            <div>
              <h2 className="text-sm sm:text-base font-bold font-heading text-slate-900">
                Nguồn tài liệu tham khảo ({sources.length})
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Quản lý tiêu đề, số quyết định và đường dẫn tài liệu gốc dùng để đối chiếu cho các hồ sơ cây trồng.
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={openCreateSourceModal}
              icon={<Plus className="w-3.5 h-3.5" />}
            >
              Thêm nguồn mới
            </Button>
          </div>

          {sources.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">
              Chưa có nguồn tài liệu nào trong hệ thống.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {sources.map((src) => (
                <div
                  key={src.id}
                  data-testid={`admin-source-row-${src.code}`}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 hover:bg-slate-50/60 transition-colors"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs sm:text-sm font-semibold text-slate-900">
                        {src.title}
                      </span>
                      <Badge variant="neutral" size="sm">
                        {src.crops_count ?? 0} cây
                      </Badge>
                    </div>
                    <div className="text-xs text-slate-600">
                      {src.author_organization} • {src.publisher}
                      {src.legal_decision_no ? ` • ${src.legal_decision_no}` : ''}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {src.url ? (
                        <a
                          href={src.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-emerald-700 hover:underline"
                        >
                          <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                          <span className="truncate">{src.url}</span>
                        </a>
                      ) : (
                        <span className="text-amber-700">Chưa có đường dẫn tài liệu gốc</span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      data-testid={`admin-edit-source-${src.code}`}
                      onClick={() => openEditSourceModal(src)}
                      icon={<Edit3 className="w-3.5 h-3.5" />}
                    >
                      Sửa nguồn
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* ================================================================== */}
      {/* CREATE / EDIT CROP MODAL (SIMPLIFIED 1-STEP WORKFLOW)              */}
      {/* ================================================================== */}
      <Modal
        isOpen={editorOpen}
        onClose={() => !savingCrop && setEditorOpen(false)}
        title={editorMode === 'create' ? 'Thêm hồ sơ cây trồng mới' : 'Chỉnh sửa thông tin & kiến thức cây trồng'}
        description="Lưu bản nháp khi nội dung chưa hoàn thiện, hoặc chọn hiển thị công khai ngay sau khi đối chiếu với tài liệu nguồn."
        size="xl"
      >
        {editorLoading ? (
          <div className="py-8 space-y-3">
            <Skeleton variant="rectangular" height={44} />
            <Skeleton variant="rectangular" height={90} />
            <Skeleton variant="rectangular" height={90} />
          </div>
        ) : (
          <form onSubmit={handleSaveCrop} noValidate className="space-y-4">
            {formError && <Alert variant="error">{formError}</Alert>}

            {/* Modal Section Tabs */}
            <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-3">
              {(
                [
                  { id: 'basic', label: '1. Thông tin chung' },
                  { id: 'agronomy', label: '2. Điều kiện sinh trưởng' },
                  { id: 'stages', label: `3. Giai đoạn (${draft.growth_stages.length})` },
                  { id: 'sources', label: `4. Nguồn tham khảo (${draft.source_ids.length})` },
                ] as Array<{ id: CropFormTab; label: string }>
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setEditorTab(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    editorTab === tab.id
                      ? 'bg-emerald-700 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Tab 1: Basic Info */}
            {editorTab === 'basic' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Input
                  label="Tên cây trồng *"
                  placeholder="Ví dụ: Xoài, Sầu riêng, Bưởi da xanh..."
                  value={draft.common_name}
                  onChange={(e) => handleCommonNameChange(e.target.value)}
                  error={fieldErrors.common_name}
                />

                <Select
                  label="Nhóm cây trồng *"
                  value={draft.category_id}
                  onChange={(e) => setDraft((p) => ({ ...p, category_id: e.target.value }))}
                  error={fieldErrors.category_id}
                >
                  <option value="">-- Chọn nhóm cây trồng --</option>
                  {categories.map((cat) => (
                    <option key={cat.id} value={String(cat.id)}>
                      {cat.name}
                    </option>
                  ))}
                </Select>

                <Input
                  label="Đường dẫn (slug) *"
                  placeholder="xoai"
                  value={draft.slug}
                  onChange={(e) => {
                    setSlugTouched(true)
                    setDraft((p) => ({ ...p, slug: e.target.value }))
                  }}
                  error={fieldErrors.slug}
                />

                <Input
                  label="Mã cây trồng (code) *"
                  placeholder="crop-xoai"
                  value={draft.code}
                  onChange={(e) => {
                    setCodeTouched(true)
                    setDraft((p) => ({ ...p, code: e.target.value }))
                  }}
                  error={fieldErrors.code}
                />

                <Input
                  label="Tên khoa học"
                  placeholder="Ví dụ: Mangifera indica L."
                  value={draft.scientific_name}
                  onChange={(e) => setDraft((p) => ({ ...p, scientific_name: e.target.value }))}
                />

                <Input
                  label="Vùng thích nghi"
                  placeholder="Đồng bằng sông Cửu Long & Đông Nam Bộ"
                  value={draft.regional_suitability}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, regional_suitability: e.target.value }))
                  }
                />

                <div className="md:col-span-2">
                  <Textarea
                    label="Mô tả ngắn *"
                    rows={3}
                    placeholder="Tóm tắt đặc điểm và phạm vi canh tác tại Nam Bộ..."
                    value={draft.short_description}
                    onChange={(e) => setDraft((p) => ({ ...p, short_description: e.target.value }))}
                    error={fieldErrors.short_description}
                  />
                </div>
              </div>
            )}

            {/* Tab 2: Agronomy Conditions */}
            {editorTab === 'agronomy' && (
              <div className="space-y-4">
                <Textarea
                  label="Yêu cầu thổ nhưỡng, pH đất & chuẩn bị liếp/hố trồng"
                  rows={4}
                  placeholder="Chỉ ghi thông số đã đối chiếu từ tài liệu khuyến nông chính thống..."
                  value={draft.soil_requirements}
                  onChange={(e) => setDraft((p) => ({ ...p, soil_requirements: e.target.value }))}
                />

                <Textarea
                  label="Yêu cầu khí hậu & quản lý nguồn nước tưới"
                  rows={4}
                  placeholder="Nhiệt độ, lượng mưa, mực nước mương, ứng phó ngập lũ / xâm nhập mặn..."
                  value={draft.climate_requirements}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, climate_requirements: e.target.value }))
                  }
                />

                <Textarea
                  label="Ghi chú nội bộ (không hiển thị cho người dùng)"
                  rows={2}
                  placeholder="Ghi chú phiên bản tài liệu đối chiếu hoặc nội dung cần bổ sung sau..."
                  value={draft.publication_notes}
                  onChange={(e) => setDraft((p) => ({ ...p, publication_notes: e.target.value }))}
                />
              </div>
            )}

            {/* Tab 3: Growth Stages */}
            {editorTab === 'stages' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs text-slate-600">
                    Khai báo các giai đoạn sinh trưởng và công việc chăm sóc theo tài liệu tham khảo.
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={addGrowthStage}
                    icon={<Plus className="w-3.5 h-3.5" />}
                  >
                    Thêm giai đoạn
                  </Button>
                </div>

                {draft.growth_stages.length === 0 ? (
                  <div className="p-6 rounded-xl border border-dashed border-slate-200 text-center text-xs text-slate-500">
                    Chưa có giai đoạn sinh trưởng nào. Nhấn &ldquo;Thêm giai đoạn&rdquo; để bổ sung.
                  </div>
                ) : (
                  <div className="space-y-3 max-h-[360px] overflow-y-auto pr-1">
                    {draft.growth_stages.map((st, idx) => (
                      <div
                        key={idx}
                        className="p-4 rounded-xl border border-slate-200 bg-white space-y-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-emerald-800">
                            Giai đoạn #{idx + 1}
                          </span>
                          <button
                            type="button"
                            onClick={() => removeGrowthStage(idx)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-red-600 hover:text-red-700 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Xóa</span>
                          </button>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          <Input
                            label="Tên giai đoạn *"
                            placeholder="Ví dụ: Ra đọt non & Phát triển tán lá"
                            value={st.stage_name}
                            onChange={(e) =>
                              updateGrowthStage(idx, { stage_name: e.target.value })
                            }
                          />
                          <Input
                            label="Thời gian ước tính"
                            placeholder="Ví dụ: 30 - 45 ngày"
                            value={st.approximate_duration_days}
                            onChange={(e) =>
                              updateGrowthStage(idx, {
                                approximate_duration_days: e.target.value,
                              })
                            }
                          />
                        </div>

                        <Textarea
                          label="Mô tả giai đoạn"
                          rows={2}
                          value={st.description}
                          onChange={(e) => updateGrowthStage(idx, { description: e.target.value })}
                        />

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          <Textarea
                            label="Công việc chăm sóc (mỗi dòng 1 ý)"
                            rows={3}
                            value={st.key_care_tasks_text}
                            onChange={(e) =>
                              updateGrowthStage(idx, { key_care_tasks_text: e.target.value })
                            }
                          />
                          <Textarea
                            label="Sâu bệnh mẫn cảm (mỗi dòng 1 ý)"
                            rows={3}
                            value={st.sensitive_issues_text}
                            onChange={(e) =>
                              updateGrowthStage(idx, { sensitive_issues_text: e.target.value })
                            }
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Tab 4: Knowledge Sources */}
            {editorTab === 'sources' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-slate-600">
                    Đính kèm ít nhất <strong>1 nguồn tài liệu khuyến nông chính thức</strong> để hồ sơ đủ điều kiện hiển thị công khai.
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={openCreateSourceModal}
                    icon={<Plus className="w-3.5 h-3.5" />}
                  >
                    Thêm nguồn mới
                  </Button>
                </div>

                {sources.length === 0 ? (
                  <div className="p-6 rounded-xl border border-dashed border-slate-200 text-center text-xs text-slate-500">
                    Chưa có nguồn tài liệu nào trong hệ thống. Nhấn &ldquo;Thêm nguồn mới&rdquo; để khai báo.
                  </div>
                ) : (
                  <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
                    {sources.map((src) => {
                      const checked = draft.source_ids.includes(src.id)
                      return (
                        <div
                          key={src.id}
                          className={`flex items-start justify-between gap-3 p-3.5 rounded-xl border transition-colors ${
                            checked
                              ? 'border-emerald-500 bg-emerald-50/60'
                              : 'border-slate-200 bg-white hover:border-slate-300'
                          }`}
                        >
                          <label className="flex items-start gap-3 min-w-0 flex-1 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleSourceSelection(src.id)}
                              className="mt-1 h-4 w-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                            />
                            <div className="min-w-0 space-y-0.5">
                              <div className="text-xs sm:text-sm font-semibold text-slate-900">
                                {src.title}
                              </div>
                              <div className="text-xs text-slate-600">
                                {src.author_organization} • {src.publisher}
                              </div>
                              {src.legal_decision_no && (
                                <div className="text-[11px] font-medium text-emerald-700">
                                  {src.legal_decision_no}
                                </div>
                              )}
                            </div>
                          </label>
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            onClick={() => openEditSourceModal(src)}
                            icon={<Edit3 className="w-3.5 h-3.5" />}
                          >
                            Sửa
                          </Button>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Simplified Visibility & Source Verification Box */}
            <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/80 space-y-2.5">
              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  id="crop-editor-is-public"
                  type="checkbox"
                  checked={draft.is_public}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      is_public: e.target.checked,
                      source_verified_confirmed: e.target.checked
                        ? p.was_public || p.source_verified_confirmed
                        : false,
                    }))
                  }
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                />
                <div className="text-xs sm:text-sm">
                  <span className="font-semibold text-slate-900">
                    Hiển thị công khai ngay trên Thư viện &amp; bộ lọc hệ thống
                  </span>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Bỏ chọn để lưu dạng bản nháp (ẩn với người dùng bên ngoài). Hệ thống tự ghi nhận tài khoản quản trị và thời điểm xác nhận.
                  </p>
                </div>
              </label>

              {draft.is_public && !draft.was_public && (
                <label className="flex items-start gap-2.5 pl-6 pt-2 border-t border-slate-200/80 cursor-pointer">
                  <input
                    id="crop-editor-source-confirmed"
                    type="checkbox"
                    checked={draft.source_verified_confirmed}
                    onChange={(e) =>
                      setDraft((p) => ({ ...p, source_verified_confirmed: e.target.checked }))
                    }
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                  />
                  <span className="text-xs font-medium text-emerald-900">
                    Tôi xác nhận đã kiểm tra và đối chiếu nội dung cây trồng này với tài liệu nguồn đính kèm.
                  </span>
                </label>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setEditorOpen(false)}
                disabled={savingCrop}
              >
                Hủy
              </Button>
              <Button
                type="submit"
                variant="primary"
                loading={savingCrop}
                icon={<Save className="w-4 h-4" />}
              >
                {draft.is_public
                  ? editorMode === 'create'
                    ? 'Lưu & Hiển thị công khai'
                    : 'Lưu thay đổi'
                  : 'Lưu bản nháp'}
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* ================================================================== */}
      {/* QUICK SHOW / HIDE CONFIRMATION MODAL                               */}
      {/* ================================================================== */}
      <Modal
        isOpen={Boolean(visibilityModal)}
        onClose={() => !updatingVisibility && setVisibilityModal(null)}
        title={
          visibilityModal?.mode === 'publish'
            ? `Hiển thị công khai: ${visibilityModal.crop.common_name}`
            : `Ẩn khỏi thư viện công khai: ${visibilityModal?.crop.common_name || ''}`
        }
        size="md"
      >
        {visibilityModal && (
          <form onSubmit={handleConfirmVisibility} noValidate className="space-y-4">
            {visibilityError && <Alert variant="error">{visibilityError}</Alert>}

            {visibilityModal.mode === 'publish' && modalCropChecks ? (
              <div className="space-y-3">
                <p className="text-xs sm:text-sm text-slate-600">
                  Sau khi bật hiển thị công khai, người dùng có thể bấm &ldquo;Xem kiến thức&rdquo; ngay và Nông dân/Thương nhân có thể chọn cây này trong danh mục.
                </p>

                <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 space-y-2 text-xs">
                  <div className="font-semibold text-slate-800">Điều kiện hiển thị công khai:</div>
                  <div className="flex items-center gap-2">
                    {modalCropChecks.hasContent ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    ) : (
                      <XCircle className="w-4 h-4 text-red-500 shrink-0" />
                    )}
                    <span className={modalCropChecks.hasContent ? 'text-slate-800' : 'text-red-700'}>
                      Có nội dung hướng dẫn kỹ thuật (điều kiện sinh trưởng hoặc giai đoạn)
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {modalCropChecks.hasSources ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    ) : (
                      <XCircle className="w-4 h-4 text-red-500 shrink-0" />
                    )}
                    <span className={modalCropChecks.hasSources ? 'text-slate-800' : 'text-red-700'}>
                      Có ít nhất 1 nguồn tài liệu khuyến nông tham khảo đính kèm
                    </span>
                  </div>
                </div>

                {modalCropChecks.hasContent && modalCropChecks.hasSources ? (
                  <label className="flex items-start gap-2.5 p-3 rounded-xl border border-emerald-200 bg-emerald-50/60 cursor-pointer">
                    <input
                      id="quick-publish-source-confirmed"
                      type="checkbox"
                      checked={visibilitySourceConfirmed}
                      onChange={(e) => setVisibilitySourceConfirmed(e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                    />
                    <span className="text-xs font-medium text-emerald-950">
                      Tôi xác nhận đã trực tiếp kiểm tra và đối chiếu nội dung này với tài liệu nguồn đính kèm (hệ thống tự lưu tên người xác nhận và thời điểm).
                    </span>
                  </label>
                ) : (
                  <Alert variant="warning">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span>Hồ sơ chưa đủ nội dung hoặc nguồn tham khảo để công khai.</span>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          const targetId = visibilityModal.crop.id
                          setVisibilityModal(null)
                          void openEditModal(targetId)
                        }}
                      >
                        Bổ sung nội dung
                      </Button>
                    </div>
                  </Alert>
                )}
              </div>
            ) : (
              <p className="text-xs sm:text-sm text-slate-600">
                Cây trồng sẽ tạm ẩn khỏi Thư viện công khai và danh sách chọn mới. Các mùa vụ hoặc nhu cầu thu mua đã tạo trước đó vẫn được giữ nguyên.
              </p>
            )}

            <Textarea
              label="Ghi chú nội bộ (tùy chọn)"
              rows={2}
              placeholder="Ví dụ: Cập nhật theo tài liệu SOFRI mới nhất..."
              value={visibilityNotes}
              onChange={(e) => setVisibilityNotes(e.target.value)}
            />

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setVisibilityModal(null)}
                disabled={updatingVisibility}
              >
                Hủy
              </Button>
              <Button
                type="submit"
                variant="primary"
                loading={updatingVisibility}
                disabled={!canConfirmVisibility}
              >
                {visibilityModal.mode === 'publish' ? 'Xác nhận hiển thị công khai' : 'Xác nhận ẩn'}
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* ================================================================== */}
      {/* CREATE / EDIT KNOWLEDGE SOURCE MODAL                               */}
      {/* ================================================================== */}
      <Modal
        isOpen={sourceModalOpen}
        onClose={() => {
          if (!savingSource) {
            setSourceModalOpen(false)
            setEditingSourceId(null)
          }
        }}
        title={
          editingSourceId !== null
            ? 'Chỉnh sửa nguồn tài liệu nông học'
            : 'Thêm nguồn tài liệu nông học'
        }
        description="Khai báo hoặc cập nhật tài liệu chính thống từ Cục Trồng trọt, Viện nghiên cứu hoặc Trung tâm Khuyến nông."
        size="lg"
      >
        <form onSubmit={handleSaveSource} noValidate className="space-y-4">
          {sourceError && <Alert variant="error">{sourceError}</Alert>}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="md:col-span-2">
              <Input
                label="Tiêu đề tài liệu *"
                placeholder="Ví dụ: Quy trình kỹ thuật canh tác Bưởi da xanh Nam Bộ"
                value={sourceDraft.title}
                onChange={(e) => setSourceDraft((p) => ({ ...p, title: e.target.value }))}
              />
            </div>

            <Input
              label="Cơ quan biên soạn *"
              placeholder="Ví dụ: Viện Cây ăn quả miền Nam (SOFRI)"
              value={sourceDraft.author_organization}
              onChange={(e) =>
                setSourceDraft((p) => ({ ...p, author_organization: e.target.value }))
              }
            />

            <Input
              label="Đơn vị ban hành / xuất bản *"
              placeholder="Ví dụ: Cục Trồng trọt — Bộ NN&PTNT"
              value={sourceDraft.publisher}
              onChange={(e) => setSourceDraft((p) => ({ ...p, publisher: e.target.value }))}
            />

            <Input
              label="Số quyết định / văn bản"
              placeholder="Ví dụ: QĐ số 116/QĐ-TT-VPPN"
              value={sourceDraft.legal_decision_no}
              onChange={(e) =>
                setSourceDraft((p) => ({ ...p, legal_decision_no: e.target.value }))
              }
            />

            <Input
              label="Mã nguồn (tự sinh nếu bỏ trống)"
              placeholder="src-sofri-..."
              value={sourceDraft.code}
              onChange={(e) => setSourceDraft((p) => ({ ...p, code: e.target.value }))}
            />

            <Input
              label="Đường dẫn tài liệu gốc (URL)"
              placeholder="https://..."
              value={sourceDraft.url}
              onChange={(e) => setSourceDraft((p) => ({ ...p, url: e.target.value }))}
            />

            <Input
              label="Ngày tra cứu"
              type="date"
              value={sourceDraft.accessed_at}
              onChange={(e) => setSourceDraft((p) => ({ ...p, accessed_at: e.target.value }))}
            />
          </div>

          <Textarea
            label="Các nội dung kỹ thuật được tài liệu hỗ trợ (mỗi dòng 1 ý)"
            rows={3}
            placeholder="Mỗi dòng ghi một nội dung đối chiếu rõ ràng..."
            value={sourceDraft.supported_topics_text}
            onChange={(e) =>
              setSourceDraft((p) => ({ ...p, supported_topics_text: e.target.value }))
            }
          />

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setSourceModalOpen(false)
                setEditingSourceId(null)
              }}
              disabled={savingSource}
            >
              Hủy
            </Button>
            <Button type="submit" variant="primary" loading={savingSource}>
              {editingSourceId !== null ? 'Lưu thay đổi' : 'Lưu nguồn tài liệu'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}

export default AdminCropsPage

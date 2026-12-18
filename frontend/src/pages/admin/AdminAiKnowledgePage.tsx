import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  AlertTriangle,
  Archive,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Database,
  Edit3,
  Eye,
  FileSearch,
  History,
  LayoutDashboard,
  Plus,
  RotateCcw,
  RotateCw,
  Search,
  ShieldCheck,
} from 'lucide-react'
import { Alert, Button, Modal, Skeleton } from '../../components/ui'
import {
  adminAiKnowledgeService,
  type AiKnowledgeChunkItem,
  type AiKnowledgeChunkStatus,
  type AiKnowledgeDashboardData,
  type AiKnowledgeDuplicateMatch,
  type AiKnowledgeSourceDetail,
  type AiKnowledgeSourceItem,
  type AiKnowledgeSourceStatus,
  type AiKnowledgeSourceTier,
  type AiKnowledgeVersionItem,
  type PaginationMeta,
} from '../../services/api/adminAiKnowledgeService'
import { parseApiValidationError } from '../../utils/apiError'
import { AiKnowledgeDryRunTab } from './ai-knowledge/AiKnowledgeDryRunTab'

type TabKey = 'dashboard' | 'sources' | 'chunks' | 'dry-run'

const SOURCE_TIER_LABELS: Record<AiKnowledgeSourceTier, string> = {
  legal_decision: 'Quyết định pháp lý',
  research_institute: 'Viện nghiên cứu',
  extension_center: 'Trung tâm Khuyến nông',
  university_reference: 'Tài liệu học thuật',
}

const SOURCE_STATUS_BADGE: Record<AiKnowledgeSourceStatus, { label: string; cls: string }> = {
  verified: { label: 'Đã xác minh', cls: 'bg-[#E6F4EE] text-[#087F5B] border-[#B7E1CD]' },
  draft: { label: 'Chờ xác minh', cls: 'bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]' },
  archived: { label: 'Phiên bản lưu trữ', cls: 'bg-[#F1F5F9] text-[#475569] border-[#CBD5E1]' },
}

const CHUNK_STATUS_BADGE: Record<AiKnowledgeChunkStatus, { label: string; cls: string }> = {
  verified: { label: 'Đã duyệt (Đang dùng)', cls: 'bg-[#E6F4EE] text-[#087F5B] border-[#B7E1CD]' },
  source_checked: { label: 'Đã rà nguồn', cls: 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]' },
  draft: { label: 'Bản nháp', cls: 'bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]' },
  archived: { label: 'Phiên bản lưu trữ', cls: 'bg-[#F1F5F9] text-[#475569] border-[#CBD5E1]' },
}

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—'
  try {
    return new Intl.DateTimeFormat('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso))
  } catch {
    return iso
  }
}

function parseTab(raw: string | null): TabKey {
  if (raw === 'sources' || raw === 'chunks' || raw === 'dry-run') return raw
  return 'dashboard'
}

export function AdminAiKnowledgePage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const activeTab = parseTab(searchParams.get('tab'))

  const setTab = (tab: TabKey) => {
    const next = new URLSearchParams(searchParams)
    if (tab === 'dashboard') {
      next.delete('tab')
    } else {
      next.set('tab', tab)
    }
    setSearchParams(next, { replace: true })
  }

  // Shared dashboard / taxonomy state
  const [dashboard, setDashboard] = useState<AiKnowledgeDashboardData | null>(null)
  const [dashLoading, setDashLoading] = useState(true)
  const [dashError, setDashError] = useState<string | null>(null)

  // Sources tab state
  const [sources, setSources] = useState<AiKnowledgeSourceItem[]>([])
  const [sourcesMeta, setSourcesMeta] = useState<PaginationMeta>({ current_page: 1, last_page: 1, per_page: 15, total: 0 })
  const [sourcesLoading, setSourcesLoading] = useState(false)
  const [sourcesError, setSourcesError] = useState<string | null>(null)
  const [sourceQ, setSourceQ] = useState('')
  const [sourceStatusFilter, setSourceStatusFilter] = useState<AiKnowledgeSourceStatus | ''>('')
  const [sourceTierFilter, setSourceTierFilter] = useState<AiKnowledgeSourceTier | ''>('')
  const [sourcePage, setSourcePage] = useState(1)
  const [selectedSourceDetail, setSelectedSourceDetail] = useState<AiKnowledgeSourceDetail | null>(null)
  const [sourceReviewAction, setSourceReviewAction] = useState<'verify' | 'archive' | 'return_to_draft' | null>(null)
  const [sourceReviewReason, setSourceReviewReason] = useState('')
  const [sourceSubmitting, setSourceSubmitting] = useState(false)

  // All sources dropdown cache (for chunk editor & filter)
  const [allSourcesOptions, setAllSourcesOptions] = useState<AiKnowledgeSourceItem[]>([])

  // Chunks tab state
  const [chunks, setChunks] = useState<AiKnowledgeChunkItem[]>([])
  const [chunksMeta, setChunksMeta] = useState<PaginationMeta>({ current_page: 1, last_page: 1, per_page: 15, total: 0 })
  const [chunksLoading, setChunksLoading] = useState(false)
  const [chunksError, setChunksError] = useState<string | null>(null)
  const [chunkQ, setChunkQ] = useState('')
  const [chunkCropFilter, setChunkCropFilter] = useState('')
  const [chunkTopicFilter, setChunkTopicFilter] = useState('')
  const [chunkSourceFilter, setChunkSourceFilter] = useState<number | ''>('')
  const [chunkStatusFilter, setChunkStatusFilter] = useState<AiKnowledgeChunkStatus | ''>('')
  const [chunkPage, setChunkPage] = useState(1)

  // Chunk detail, editor, review, versions modals
  const [selectedChunkDetail, setSelectedChunkDetail] = useState<AiKnowledgeChunkItem | null>(null)
  const [editorOpen, setEditorOpen] = useState(false)
  const [editingChunk, setEditingChunk] = useState<AiKnowledgeChunkItem | null>(null)
  const [formCropSlug, setFormCropSlug] = useState('buoi-da-xanh')
  const [formTopicKey, setFormTopicKey] = useState('soil_land_prep')
  const [formTitle, setFormTitle] = useState('')
  const [formContent, setFormContent] = useState('')
  const [formRegionScope, setFormRegionScope] = useState('ĐBSCL & Đông Nam Bộ')
  const [formVarietyScope, setFormVarietyScope] = useState('')
  const [formSourceId, setFormSourceId] = useState<number | ''>('')
  const [formSectionRef, setFormSectionRef] = useState('')
  const [formPriority, setFormPriority] = useState(70)
  const [dupChecking, setDupChecking] = useState(false)
  const [exactDup, setExactDup] = useState<AiKnowledgeDuplicateMatch | null>(null)
  const [nearDups, setNearDups] = useState<AiKnowledgeDuplicateMatch[]>([])
  const [editorError, setEditorError] = useState<string | null>(null)
  const [editorSubmitting, setEditorSubmitting] = useState(false)
  const [editorAdvancedOpen, setEditorAdvancedOpen] = useState(false)

  const [reviewTargetChunk, setReviewTargetChunk] = useState<AiKnowledgeChunkItem | null>(null)
  const [reviewAction, setReviewAction] = useState<'mark_source_checked' | 'verify' | 'request_revision' | 'archive'>('verify')
  const [reviewReason, setReviewReason] = useState('')
  const [confirmUnverifiedPublish, setConfirmUnverifiedPublish] = useState(false)
  const [reviewError, setReviewError] = useState<string | null>(null)
  const [reviewSubmitting, setReviewSubmitting] = useState(false)

  const [verifyTargetChunk, setVerifyTargetChunk] = useState<AiKnowledgeChunkItem | null>(null)
  const [verifySectionRef, setVerifySectionRef] = useState('')
  const [verifyExcerpt, setVerifyExcerpt] = useState('')
  const [verifyByName, setVerifyByName] = useState('')
  const [unverifyReason, setUnverifyReason] = useState('')
  const [verifyError, setVerifyError] = useState<string | null>(null)
  const [verifySubmitting, setVerifySubmitting] = useState(false)

  const [versionsModalChunk, setVersionsModalChunk] = useState<AiKnowledgeChunkItem | null>(null)
  const [versionsList, setVersionsList] = useState<AiKnowledgeVersionItem[]>([])
  const [versionsLoading, setVersionsLoading] = useState(false)
  const [restoreReason, setRestoreReason] = useState('')
  const [restoringId, setRestoringId] = useState<number | null>(null)

  const [flashNotice, setFlashNotice] = useState<string | null>(null)

  const fetchDashboard = useCallback(async () => {
    try {
      setDashLoading(true)
      setDashError(null)
      const data = await adminAiKnowledgeService.getDashboard()
      setDashboard(data)
    } catch (err) {
      setDashError(parseApiValidationError(err, 'Không thể tải tổng quan tri thức Meka AI.').message)
    } finally {
      setDashLoading(false)
    }
  }, [])

  const fetchAllSourceOptions = useCallback(async () => {
    try {
      const res = await adminAiKnowledgeService.listSources({ per_page: 50, page: 1 })
      setAllSourcesOptions(res.data)
    } catch {
      // Non-blocking
    }
  }, [])

  const fetchSources = useCallback(async () => {
    try {
      setSourcesLoading(true)
      setSourcesError(null)
      const res = await adminAiKnowledgeService.listSources({
        q: sourceQ,
        verification_status: sourceStatusFilter,
        source_tier: sourceTierFilter,
        page: sourcePage,
        per_page: 15,
      })
      setSources(res.data)
      setSourcesMeta(res.meta)
    } catch (err) {
      setSourcesError(parseApiValidationError(err, 'Không thể tải danh sách nguồn tài liệu.').message)
    } finally {
      setSourcesLoading(false)
    }
  }, [sourceQ, sourceStatusFilter, sourceTierFilter, sourcePage])

  const fetchChunks = useCallback(async () => {
    try {
      setChunksLoading(true)
      setChunksError(null)
      const res = await adminAiKnowledgeService.listChunks({
        q: chunkQ,
        crop_slug: chunkCropFilter,
        topic_key: chunkTopicFilter,
        knowledge_source_id: chunkSourceFilter,
        verification_status: chunkStatusFilter,
        page: chunkPage,
        per_page: 15,
      })
      setChunks(res.data)
      setChunksMeta(res.meta)
    } catch (err) {
      setChunksError(parseApiValidationError(err, 'Không thể tải danh sách chunk tri thức.').message)
    } finally {
      setChunksLoading(false)
    }
  }, [chunkQ, chunkCropFilter, chunkTopicFilter, chunkSourceFilter, chunkStatusFilter, chunkPage])

  useEffect(() => {
    let active = true
    const run = async () => {
      try {
        const [dash, srcList] = await Promise.all([
          adminAiKnowledgeService.getDashboard(),
          adminAiKnowledgeService.listSources({ per_page: 50, page: 1 }).catch(() => null),
        ])
        if (!active) return
        setDashboard(dash)
        setDashError(null)
        if (srcList) {
          setAllSourcesOptions(srcList.data)
        }
      } catch (err) {
        if (!active) return
        setDashError(parseApiValidationError(err, 'Không thể tải tổng quan tri thức Meka AI.').message)
      } finally {
        if (active) setDashLoading(false)
      }
    }
    void run()
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (activeTab !== 'sources') return
    let active = true
    const run = async () => {
      try {
        const res = await adminAiKnowledgeService.listSources({
          q: sourceQ,
          verification_status: sourceStatusFilter,
          source_tier: sourceTierFilter,
          page: sourcePage,
          per_page: 15,
        })
        if (!active) return
        setSources(res.data)
        setSourcesMeta(res.meta)
        setSourcesError(null)
      } catch (err) {
        if (!active) return
        setSourcesError(parseApiValidationError(err, 'Không thể tải danh sách nguồn tài liệu.').message)
      } finally {
        if (active) setSourcesLoading(false)
      }
    }
    void run()
    return () => {
      active = false
    }
  }, [activeTab, sourceQ, sourceStatusFilter, sourceTierFilter, sourcePage])

  useEffect(() => {
    if (activeTab !== 'chunks') return
    let active = true
    const run = async () => {
      try {
        const res = await adminAiKnowledgeService.listChunks({
          q: chunkQ,
          crop_slug: chunkCropFilter,
          topic_key: chunkTopicFilter,
          knowledge_source_id: chunkSourceFilter,
          verification_status: chunkStatusFilter,
          page: chunkPage,
          per_page: 15,
        })
        if (!active) return
        setChunks(res.data)
        setChunksMeta(res.meta)
        setChunksError(null)
      } catch (err) {
        if (!active) return
        setChunksError(parseApiValidationError(err, 'Không thể tải danh sách chunk tri thức.').message)
      } finally {
        if (active) setChunksLoading(false)
      }
    }
    void run()
    return () => {
      active = false
    }
  }, [activeTab, chunkQ, chunkCropFilter, chunkTopicFilter, chunkSourceFilter, chunkStatusFilter, chunkPage])

  const cropOptions = useMemo(() => {
    return (dashboard?.by_crop ?? []).map((c) => ({ slug: c.crop_slug, name: c.crop_name }))
  }, [dashboard])

  const topicOptions = useMemo(() => {
    return dashboard?.taxonomy.topics ?? []
  }, [dashboard])

  const openSourceDetail = async (id: number) => {
    try {
      const detail = await adminAiKnowledgeService.getSourceDetail(id)
      setSelectedSourceDetail(detail)
      setSourceReviewAction(null)
      setSourceReviewReason('')
    } catch (err) {
      setSourcesError(parseApiValidationError(err, 'Không thể mở chi tiết nguồn tài liệu.').message)
    }
  }

  const handleSubmitSourceReview = async () => {
    if (!selectedSourceDetail || !sourceReviewAction) return
    try {
      setSourceSubmitting(true)
      const updated = await adminAiKnowledgeService.reviewSource(selectedSourceDetail.id, {
        action: sourceReviewAction,
        reason: sourceReviewReason.trim() || undefined,
      })
      setSelectedSourceDetail(updated)
      setSourceReviewAction(null)
      setSourceReviewReason('')
      setFlashNotice(`Đã cập nhật trạng thái nguồn "${updated.title}".`)
      void fetchSources()
      void fetchDashboard()
      void fetchAllSourceOptions()
    } catch (err) {
      setSourcesError(parseApiValidationError(err, 'Không thể kiểm duyệt nguồn tài liệu.').message)
    } finally {
      setSourceSubmitting(false)
    }
  }

  const openCreateChunkModal = () => {
    setEditingChunk(null)
    setFormCropSlug(cropOptions.find((c) => c.slug !== '__regional__')?.slug ?? 'buoi-da-xanh')
    setFormTopicKey('soil_land_prep')
    setFormTitle('')
    setFormContent('')
    setFormRegionScope('ĐBSCL & Đông Nam Bộ')
    setFormVarietyScope('')
    setFormSourceId('')
    setFormSectionRef('')
    setFormPriority(70)
    setExactDup(null)
    setNearDups([])
    setEditorError(null)
    setEditorAdvancedOpen(false)
    setEditorOpen(true)
  }

  const openEditChunkModal = async (chunk: AiKnowledgeChunkItem) => {
    try {
      const full = await adminAiKnowledgeService.getChunkDetail(chunk.id)
      setEditingChunk(full)
      setFormCropSlug(full.crop_slug)
      setFormTopicKey(full.topic_key)
      setFormTitle(full.title)
      setFormContent(full.content)
      setFormRegionScope(full.region_scope || 'Nam Bộ')
      setFormVarietyScope(full.variety_scope || '')
      setFormSourceId(full.knowledge_source_id ?? '')
      setFormSectionRef(full.source_section_ref || '')
      setFormPriority(full.priority_weight || 60)
      setExactDup(null)
      setNearDups([])
      setEditorError(null)
      setEditorAdvancedOpen(false)
      setEditorOpen(true)
    } catch (err) {
      setChunksError(parseApiValidationError(err, 'Không thể tải chi tiết chunk để chỉnh sửa.').message)
    }
  }

  const handleCheckDuplicates = async () => {
    if (formContent.trim().length < 10) {
      setEditorError('Nhập tối thiểu 10 ký tự nội dung để kiểm tra trùng lặp.')
      return
    }
    try {
      setDupChecking(true)
      setEditorError(null)
      const res = await adminAiKnowledgeService.checkDuplicates({
        crop_slug: formCropSlug,
        topic_key: formTopicKey,
        content: formContent.trim(),
        exclude_chunk_id: editingChunk?.id,
      })
      setExactDup(res.exact_duplicate)
      setNearDups(res.near_duplicates)
    } catch (err) {
      setEditorError(parseApiValidationError(err, 'Không thể kiểm tra trùng lặp.').message)
    } finally {
      setDupChecking(false)
    }
  }

  const handleSaveChunk = async () => {
    if (formTitle.trim().length < 5 || formContent.trim().length < 20) {
      setEditorError('Tiêu đề tối thiểu 5 ký tự và nội dung tri thức tối thiểu 20 ký tự.')
      return
    }
    try {
      setEditorSubmitting(true)
      setEditorError(null)
      if (editingChunk) {
        const res = await adminAiKnowledgeService.updateChunk(editingChunk.id, {
          topic_key: formTopicKey,
          title: formTitle.trim(),
          content: formContent.trim(),
          region_scope: formRegionScope.trim() || 'Nam Bộ',
          variety_scope: formVarietyScope.trim() || undefined,
          knowledge_source_id: formSourceId === '' ? null : Number(formSourceId),
          source_section_ref: formSectionRef.trim() || undefined,
          priority_weight: formPriority,
        })
        setFlashNotice(res.message)
      } else {
        const res = await adminAiKnowledgeService.createChunk({
          crop_slug: formCropSlug,
          topic_key: formTopicKey,
          title: formTitle.trim(),
          content: formContent.trim(),
          region_scope: formRegionScope.trim() || 'Nam Bộ',
          variety_scope: formVarietyScope.trim() || undefined,
          knowledge_source_id: formSourceId === '' ? null : Number(formSourceId),
          source_section_ref: formSectionRef.trim() || undefined,
          priority_weight: formPriority,
        })
        setFlashNotice(res.message)
      }
      setEditorOpen(false)
      void fetchChunks()
      void fetchDashboard()
    } catch (err) {
      setEditorError(parseApiValidationError(err, 'Không thể lưu chunk tri thức.').message)
    } finally {
      setEditorSubmitting(false)
    }
  }

  const openChunkDetail = async (id: number) => {
    try {
      const full = await adminAiKnowledgeService.getChunkDetail(id)
      setSelectedChunkDetail(full)
    } catch (err) {
      setChunksError(parseApiValidationError(err, 'Không thể tải chi tiết chunk.').message)
    }
  }

  const openReviewModal = (
    chunk: AiKnowledgeChunkItem,
    defaultAction: 'mark_source_checked' | 'verify' | 'request_revision' | 'archive'
  ) => {
    setReviewTargetChunk(chunk)
    setReviewAction(defaultAction)
    setReviewReason('')
    setConfirmUnverifiedPublish(false)
    setReviewError(null)
  }

  const openVerifyContentModal = async (chunk: AiKnowledgeChunkItem) => {
    try {
      const full = await adminAiKnowledgeService.getChunkDetail(chunk.id)
      setVerifyTargetChunk(full)
      setVerifySectionRef(full.source_section_ref || '')
      setVerifyExcerpt(full.content_verified_excerpt || '')
      setVerifyByName(full.content_verified_by_name || '')
      setUnverifyReason('')
      setVerifyError(null)
    } catch (err) {
      setChunksError(parseApiValidationError(err, 'Không thể tải chi tiết chunk để kiểm tra nguồn.').message)
    }
  }

  const handleSubmitVerifyContent = async (action: 'verify' | 'unverify') => {
    if (!verifyTargetChunk) return
    try {
      setVerifySubmitting(true)
      setVerifyError(null)
      const res = await adminAiKnowledgeService.verifyChunkContent(
        verifyTargetChunk.id,
        action === 'verify'
          ? {
              action: 'verify',
              source_section_ref: verifySectionRef.trim(),
              content_verified_excerpt: verifyExcerpt.trim(),
              content_verified_by_name: verifyByName.trim() || undefined,
            }
          : {
              action: 'unverify',
              reason: unverifyReason.trim(),
            }
      )
      setFlashNotice(res.message)
      setVerifyTargetChunk(null)
      if (selectedChunkDetail?.id === res.data.id) {
        setSelectedChunkDetail(res.data)
      }
      void fetchChunks()
      void fetchDashboard()
    } catch (err) {
      setVerifyError(parseApiValidationError(err, 'Không thể cập nhật trạng thái xác minh nội dung.').message)
    } finally {
      setVerifySubmitting(false)
    }
  }

  const handleSubmitChunkReview = async () => {
    if (!reviewTargetChunk) return
    try {
      setReviewSubmitting(true)
      setReviewError(null)
      const updated = await adminAiKnowledgeService.reviewChunk(reviewTargetChunk.id, {
        action: reviewAction,
        reason: reviewReason.trim() || undefined,
      })
      setFlashNotice(`Đã cập nhật trạng thái chunk ${updated.chunk_code} → ${CHUNK_STATUS_BADGE[updated.verification_status].label}.`)
      setReviewTargetChunk(null)
      if (selectedChunkDetail?.id === updated.id) {
        setSelectedChunkDetail(updated)
      }
      void fetchChunks()
      void fetchDashboard()
    } catch (err) {
      setReviewError(parseApiValidationError(err, 'Không thể thực hiện kiểm duyệt chunk.').message)
    } finally {
      setReviewSubmitting(false)
    }
  }

  const openVersionsModal = async (chunk: AiKnowledgeChunkItem) => {
    setVersionsModalChunk(chunk)
    setVersionsList([])
    setRestoreReason('')
    try {
      setVersionsLoading(true)
      const res = await adminAiKnowledgeService.getChunkVersions(chunk.id)
      setVersionsList(res.versions)
    } catch (err) {
      setChunksError(parseApiValidationError(err, 'Không thể tải lịch sử phiên bản.').message)
    } finally {
      setVersionsLoading(false)
    }
  }

  const handleRestoreVersion = async (versionId: number) => {
    const reason = restoreReason.trim() || 'Khôi phục phiên bản trước thành bản nháp để rà soát.'
    try {
      setRestoringId(versionId)
      const restored = await adminAiKnowledgeService.restoreChunkVersion(versionId, reason)
      setFlashNotice(`Đã khôi phục thành phiên bản mới v${restored.version} (Bản nháp — cần kiểm duyệt trước khi phát hành).`)
      setVersionsModalChunk(null)
      void fetchChunks()
      void fetchDashboard()
    } catch (err) {
      setChunksError(parseApiValidationError(err, 'Không thể khôi phục phiên bản.').message)
    } finally {
      setRestoringId(null)
    }
  }

  return (
    <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-7 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-[24px] sm:text-[26px] font-bold font-heading text-[#063D2C] tracking-tight leading-tight">
            Trung tâm Quản trị Tri thức Meka AI
          </h1>
          <p className="text-[13.5px] text-[#64748B] mt-0.5">
            Quản lý nguồn tài liệu chính thống, kiểm duyệt Kho tri thức, theo dõi phiên bản và kiểm tra truy xuất Meka AI.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => {
              void fetchDashboard()
              if (activeTab === 'sources') void fetchSources()
              if (activeTab === 'chunks') void fetchChunks()
            }}
          >
            <RotateCw className="w-3.5 h-3.5 mr-1.5" aria-hidden="true" />
            Tải lại
          </Button>
          <Button
            type="button"
            variant={activeTab === 'dry-run' ? 'secondary' : 'primary'}
            size="sm"
            onClick={openCreateChunkModal}
          >
            <Plus className="w-4 h-4 mr-1" aria-hidden="true" />
            Tạo đoạn kiến thức
          </Button>
        </div>
      </div>

      {flashNotice && (
        <Alert variant="success">
          <div className="flex items-center justify-between gap-3">
            <span>{flashNotice}</span>
            <button
              type="button"
              onClick={() => setFlashNotice(null)}
              className="text-xs font-semibold underline hover:opacity-80 shrink-0 cursor-pointer"
            >
              Đóng
            </button>
          </div>
        </Alert>
      )}

      {/* Primary Module Tabs */}
      <div className="border-b border-[#E2E8F0] overflow-x-auto">
        <div className="flex items-center gap-1 min-w-max">
          {[
            { key: 'dashboard' as TabKey, label: 'Tổng quan', icon: LayoutDashboard },
            {
              key: 'sources' as TabKey,
              label: `Nguồn tài liệu (${dashboard?.sources.total ?? 0})`,
              icon: BookOpen,
            },
            {
              key: 'chunks' as TabKey,
              label: `Kho tri thức & Kiểm duyệt (${dashboard?.chunks.total ?? 0})`,
              icon: Database,
            },
            {
              key: 'dry-run' as TabKey,
              label: 'Kiểm tra truy xuất',
              icon: FileSearch,
            },
          ].map((t) => {
            const Icon = t.icon
            const active = activeTab === t.key
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setTab(t.key)}
                className={`inline-flex items-center gap-2 px-4 py-2.5 text-[13.5px] font-semibold border-b-2 transition-colors cursor-pointer ${
                  active
                    ? 'border-[#087F5B] text-[#087F5B]'
                    : 'border-transparent text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                <Icon className="w-4 h-4" aria-hidden="true" />
                <span>{t.label}</span>
              </button>
            )
          })}
        </div>
      </div>

      {/* TAB 1: DASHBOARD */}
      {activeTab === 'dashboard' && (
        <div className="space-y-5">
          {dashError && <Alert variant="error">{dashError}</Alert>}

          {dashLoading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-28 rounded-xl" />
              ))}
            </div>
          ) : dashboard ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white rounded-xl border border-[#E2E8F0] p-4">
                  <p className="text-[12.5px] font-medium text-[#64748B]">Nguồn tài liệu</p>
                  <p className="text-[26px] font-bold text-[#0F172A] mt-1">{dashboard.sources.total}</p>
                  <p className="text-[12px] text-[#475569] mt-1">
                    <span className="text-[#087F5B] font-semibold">{dashboard.sources.verified}</span> xác minh ·{' '}
                    <span className="text-[#B45309] font-semibold">{dashboard.sources.draft}</span> chờ ·{' '}
                    {dashboard.sources.archived} lưu trữ
                  </p>
                </div>

                <div className="bg-white rounded-xl border border-[#E2E8F0] p-4">
                  <p className="text-[12.5px] font-medium text-[#64748B]">Đoạn kiến thức đang phục vụ AI</p>
                  <p className="text-[26px] font-bold text-[#087F5B] mt-1">{dashboard.chunks.verified_active}</p>
                  <p className="text-[12px] text-[#475569] mt-1">
                    Trên tổng <strong>{dashboard.chunks.total}</strong> đoạn kiến thức trong hệ thống
                  </p>
                </div>

                <div className="bg-white rounded-xl border border-[#E2E8F0] p-4">
                  <p className="text-[12.5px] font-medium text-[#64748B]">Đoạn kiến thức chờ duyệt</p>
                  <p className="text-[26px] font-bold text-[#B45309] mt-1">{dashboard.chunks.unverified_total}</p>
                  <p className="text-[12px] text-[#475569] mt-1">
                    {dashboard.chunks.draft} bản nháp · {dashboard.chunks.source_checked} đã rà nguồn
                  </p>
                </div>

                <div className="bg-white rounded-xl border border-[#E2E8F0] p-4">
                  <p className="text-[12.5px] font-medium text-[#64748B]">Cập nhật gần nhất</p>
                  <p className="text-[15px] font-bold text-[#0F172A] mt-2">
                    {formatDateTime(dashboard.latest_updated_at)}
                  </p>
                  <button
                    type="button"
                    onClick={() => setTab('dry-run')}
                    className="mt-2 text-[12.5px] font-semibold text-[#087F5B] hover:underline cursor-pointer"
                  >
                    Mở Kiểm tra truy xuất →
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {/* Crop Distribution */}
                <div className="bg-white rounded-xl border border-[#E2E8F0] p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-[15px] font-bold text-[#0F172A]">Phân bố tri thức theo cây trồng</h2>
                    <button
                      type="button"
                      onClick={() => setTab('chunks')}
                      className="text-[12.5px] font-semibold text-[#087F5B] hover:underline cursor-pointer"
                    >
                      Quản lý kho tri thức
                    </button>
                  </div>
                  {dashboard.by_crop.length === 0 ? (
                    <p className="text-[13.5px] text-[#64748B]">Chưa có đoạn kiến thức nào.</p>
                  ) : (
                    <div className="space-y-2.5">
                      {dashboard.by_crop.map((item) => (
                        <div key={item.crop_slug} className="flex items-center justify-between gap-3 text-[13.5px] py-1.5 border-b border-[#F1F5F9] last:border-0">
                          <div>
                            <button
                              type="button"
                              onClick={() => {
                                setChunkCropFilter(item.crop_slug)
                                setChunkPage(1)
                                setTab('chunks')
                              }}
                              className="font-semibold text-[#0F172A] hover:text-[#087F5B] cursor-pointer text-left"
                            >
                              {item.crop_name}
                            </button>
                            <span className="ml-2 text-[11.5px] text-[#64748B]">{item.crop_slug}</span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0 text-[12px]">
                            <span className="px-2 py-0.5 rounded bg-[#E6F4EE] text-[#087F5B] font-semibold">
                              {item.verified_active} duyệt
                            </span>
                            {item.pending_review > 0 && (
                              <span className="px-2 py-0.5 rounded bg-[#FEF3C7] text-[#92400E] font-medium">
                                {item.pending_review} chờ
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* 12-Topic Distribution */}
                <div className="bg-white rounded-xl border border-[#E2E8F0] p-5 space-y-3">
                  <h2 className="text-[15px] font-bold text-[#0F172A]">Phân bố theo 12 nhóm kiến thức</h2>
                  <div className="space-y-2">
                    {dashboard.by_topic.map((t) => (
                      <div key={t.topic_key} className="flex items-center justify-between gap-2 text-[13px] py-1 border-b border-[#F1F5F9] last:border-0">
                        <button
                          type="button"
                          onClick={() => {
                            setChunkTopicFilter(t.topic_key)
                            setChunkPage(1)
                            setTab('chunks')
                          }}
                          className="text-[#334155] hover:text-[#087F5B] font-medium text-left cursor-pointer"
                        >
                          {t.topic_label}
                        </button>
                        <div className="flex items-center gap-2 shrink-0 text-[12px]">
                          <span className={`font-semibold ${t.verified_active > 0 ? 'text-[#087F5B]' : 'text-[#94A3B8]'}`}>
                            {t.verified_active} duyệt
                          </span>
                          <span className="text-[#94A3B8]">/ {t.total}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </>
          ) : null}
        </div>
      )}

      {/* TAB 2: SOURCES */}
      {activeTab === 'sources' && (
        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-[#E2E8F0] p-4 grid grid-cols-1 md:grid-cols-4 gap-3">
            <div className="md:col-span-2 relative">
              <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                type="text"
                value={sourceQ}
                onChange={(e) => {
                  setSourceQ(e.target.value)
                  setSourcePage(1)
                }}
                placeholder="Tìm theo tên tài liệu, mã nguồn, tổ chức hoặc số QĐ..."
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#CBD5E1] text-[13.5px] focus:outline-none focus:border-[#087F5B]"
              />
            </div>

            <select
              value={sourceStatusFilter}
              onChange={(e) => {
                setSourceStatusFilter(e.target.value as AiKnowledgeSourceStatus | '')
                setSourcePage(1)
              }}
              aria-label="Lọc trạng thái nguồn"
              className="rounded-lg border border-[#CBD5E1] px-3 py-2 text-[13.5px] bg-white"
            >
              <option value="">Tất cả trạng thái</option>
              <option value="verified">Đã xác minh</option>
              <option value="draft">Chờ xác minh</option>
              <option value="archived">Phiên bản lưu trữ</option>
            </select>

            <select
              value={sourceTierFilter}
              onChange={(e) => {
                setSourceTierFilter(e.target.value as AiKnowledgeSourceTier | '')
                setSourcePage(1)
              }}
              aria-label="Lọc loại nguồn"
              className="rounded-lg border border-[#CBD5E1] px-3 py-2 text-[13.5px] bg-white"
            >
              <option value="">Tất cả loại nguồn</option>
              <option value="legal_decision">Quyết định pháp lý</option>
              <option value="research_institute">Viện nghiên cứu</option>
              <option value="extension_center">Trung tâm Khuyến nông</option>
              <option value="university_reference">Tài liệu học thuật</option>
            </select>
          </div>

          {sourcesError && <Alert variant="error">{sourcesError}</Alert>}

          <div className="bg-white rounded-xl border border-[#E2E8F0] overflow-hidden">
            {sourcesLoading ? (
              <div className="p-5 space-y-3">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Skeleton key={i} className="h-12 rounded-lg" />
                ))}
              </div>
            ) : sources.length === 0 ? (
              <div className="p-10 text-center text-[14px] text-[#64748B]">
                Không tìm thấy nguồn tài liệu phù hợp với bộ lọc hiện tại.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[12px] font-semibold text-[#475569] uppercase tracking-wider">
                      <th className="py-3 px-4">Tài liệu / Cơ quan phát hành</th>
                      <th className="py-3 px-4">Loại nguồn</th>
                      <th className="py-3 px-4">Đoạn kiến thức</th>
                      <th className="py-3 px-4">Trạng thái</th>
                      <th className="py-3 px-4 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9] text-[13.5px]">
                    {sources.map((src) => {
                      const badge = SOURCE_STATUS_BADGE[src.verification_status] ?? SOURCE_STATUS_BADGE.draft
                      return (
                        <tr key={src.id} className="hover:bg-[#F8FAFC]">
                          <td className="py-3 px-4 max-w-[420px]">
                            <p className="font-semibold text-[#0F172A]">{src.title}</p>
                            <p className="text-[12.5px] text-[#64748B] mt-0.5">
                              {src.author_organization || src.publisher || 'Chưa rõ tổ chức'}
                              {src.legal_decision_no ? ` · ${src.legal_decision_no}` : ''}
                            </p>
                            <code className="text-[11px] text-[#64748B]">{src.code}</code>
                          </td>
                          <td className="py-3 px-4 text-[12.5px] text-[#334155]">
                            {SOURCE_TIER_LABELS[src.source_tier] ?? src.source_tier}
                          </td>
                          <td className="py-3 px-4 text-[13px]">
                            <span className="font-semibold text-[#087F5B]">{src.verified_chunks_count}</span>
                            <span className="text-[#64748B]"> / {src.chunks_count}</span>
                          </td>
                          <td className="py-3 px-4">
                            <span className={`inline-flex px-2.5 py-0.5 rounded-full text-[12px] font-semibold border ${badge.cls}`}>
                              {badge.label}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <Button type="button" variant="secondary" size="sm" onClick={() => void openSourceDetail(src.id)}>
                              <Eye className="w-3.5 h-3.5 mr-1" aria-hidden="true" />
                              Chi tiết
                            </Button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {sourcesMeta.last_page > 1 && (
              <div className="px-4 py-3 border-t border-[#E2E8F0] flex items-center justify-between text-[13px] text-[#475569]">
                <span>Trang {sourcesMeta.current_page} / {sourcesMeta.last_page} ({sourcesMeta.total} nguồn)</span>
                <div className="flex gap-2">
                  <Button type="button" variant="secondary" size="sm" disabled={sourcePage <= 1} onClick={() => setSourcePage((p) => p - 1)}>
                    Trước
                  </Button>
                  <Button type="button" variant="secondary" size="sm" disabled={sourcePage >= sourcesMeta.last_page} onClick={() => setSourcePage((p) => p + 1)}>
                    Sau
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: CHUNKS + REVIEW + VERSIONING */}
      {activeTab === 'chunks' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-[#DCEAE1] bg-[#F2FBF7]/80 px-4 py-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-[#065F46]">
            <span className="font-semibold text-[#063D2C]">Quy trình cập nhật:</span>
            <span>1. Tạo bản nháp</span>
            <span className="text-[#94A3B8]" aria-hidden="true">→</span>
            <span>2. Bấm <strong>Kiểm tra</strong> đối chiếu tài liệu gốc</span>
            <span className="text-[#94A3B8]" aria-hidden="true">→</span>
            <span>3. Bấm <strong>Duyệt</strong> để đưa vào bộ tìm kiếm AI</span>
          </div>

          <div className="bg-white rounded-xl border border-[#E2E8F0] p-4 grid grid-cols-1 md:grid-cols-5 gap-3">
            <div className="md:col-span-2 relative">
              <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                type="text"
                value={chunkQ}
                onChange={(e) => {
                  setChunkQ(e.target.value)
                  setChunkPage(1)
                }}
                placeholder="Tìm tiêu đề, nội dung hoặc mã đoạn kiến thức..."
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#CBD5E1] text-[13.5px] focus:outline-none focus:border-[#087F5B]"
              />
            </div>

            <select
              value={chunkCropFilter}
              onChange={(e) => {
                setChunkCropFilter(e.target.value)
                setChunkPage(1)
              }}
              aria-label="Lọc theo cây trồng"
              className="rounded-lg border border-[#CBD5E1] px-3 py-2 text-[13.5px] bg-white"
            >
              <option value="">Tất cả cây trồng</option>
              {cropOptions.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.name}
                </option>
              ))}
            </select>

            <select
              value={chunkTopicFilter}
              onChange={(e) => {
                setChunkTopicFilter(e.target.value)
                setChunkPage(1)
              }}
              aria-label="Lọc theo nhóm kiến thức"
              className="rounded-lg border border-[#CBD5E1] px-3 py-2 text-[13.5px] bg-white"
            >
              <option value="">Tất cả 12 nhóm</option>
              {topicOptions.map((t) => (
                <option key={t.key} value={t.key}>
                  {t.label}
                </option>
              ))}
            </select>

            <select
              value={chunkStatusFilter}
              onChange={(e) => {
                setChunkStatusFilter(e.target.value as AiKnowledgeChunkStatus | '')
                setChunkPage(1)
              }}
              aria-label="Lọc trạng thái kiểm duyệt"
              className="rounded-lg border border-[#CBD5E1] px-3 py-2 text-[13.5px] bg-white"
            >
              <option value="">Tất cả trạng thái</option>
              <option value="verified">Đã duyệt (Đang dùng)</option>
              <option value="source_checked">Đã rà nguồn</option>
              <option value="draft">Bản nháp</option>
              <option value="archived">Phiên bản lưu trữ</option>
            </select>

            <div className="md:col-span-5 flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-2">
                <label htmlFor="chunk-source-filter" className="text-[12.5px] text-[#64748B]">
                  Nguồn:
                </label>
                <select
                  id="chunk-source-filter"
                  value={chunkSourceFilter}
                  onChange={(e) => {
                    setChunkSourceFilter(e.target.value ? Number(e.target.value) : '')
                    setChunkPage(1)
                  }}
                  className="rounded-lg border border-[#CBD5E1] px-2.5 py-1.5 text-[12.5px] bg-white max-w-[340px]"
                >
                  <option value="">Tất cả nguồn tài liệu</option>
                  {allSourcesOptions.map((s) => (
                    <option key={s.id} value={s.id}>
                      [{s.code}] {s.title}
                    </option>
                  ))}
                </select>
              </div>

              {(chunkQ || chunkCropFilter || chunkTopicFilter || chunkSourceFilter || chunkStatusFilter) && (
                <button
                  type="button"
                  onClick={() => {
                    setChunkQ('')
                    setChunkCropFilter('')
                    setChunkTopicFilter('')
                    setChunkSourceFilter('')
                    setChunkStatusFilter('')
                    setChunkPage(1)
                  }}
                  className="text-[12.5px] text-[#087F5B] font-semibold hover:underline cursor-pointer"
                >
                  Xóa bộ lọc
                </button>
              )}
            </div>
          </div>

          {chunksError && <Alert variant="error">{chunksError}</Alert>}

          <div className="bg-white rounded-xl border border-[#E2E8F0] overflow-hidden">
            {chunksLoading ? (
              <div className="p-5 space-y-3">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Skeleton key={i} className="h-14 rounded-lg" />
                ))}
              </div>
            ) : chunks.length === 0 ? (
              <div className="p-10 text-center text-[14px] text-[#64748B]">
                Không tìm thấy đoạn kiến thức nào khớp bộ lọc.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[12px] font-semibold text-[#475569] uppercase tracking-wider">
                      <th className="py-3 px-4">Tiêu đề / Nội dung rút gọn</th>
                      <th className="py-3 px-4">Cây & Nhóm</th>
                      <th className="py-3 px-4">Phiên bản & Trạng thái</th>
                      <th className="py-3 px-4 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9] text-[13.5px]">
                    {chunks.map((c) => {
                      const badge = CHUNK_STATUS_BADGE[c.verification_status] ?? CHUNK_STATUS_BADGE.draft
                      return (
                        <tr key={c.id} className="hover:bg-[#F8FAFC] align-top">
                          <td className="py-3 px-4 max-w-[400px]">
                            <p className="font-semibold text-[#0F172A]">{c.title}</p>
                            <p className="text-[12.5px] text-[#475569] mt-0.5 line-clamp-2">{c.content}</p>
                            <div className="mt-1 flex flex-wrap items-center gap-2 text-[11.5px] text-[#64748B]">
                              <code>{c.chunk_code}</code>
                              {c.source && <span>· Nguồn: {c.source.code}</span>}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-[12.5px] whitespace-nowrap">
                            <p className="font-semibold text-[#0F172A]">{c.crop_name}</p>
                            <p className="text-[#64748B] mt-0.5">{c.topic_label}</p>
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <div className="flex flex-col gap-1 items-start">
                              <span className={`inline-flex px-2.5 py-0.5 rounded-full text-[12px] font-semibold border ${badge.cls}`}>
                                {badge.label}
                              </span>
                              <span
                                className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-medium border ${
                                  c.is_content_verified
                                    ? 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]'
                                    : 'bg-[#F8FAFC] text-[#64748B] border-[#E2E8F0]'
                                }`}
                              >
                                {c.is_content_verified ? 'Đã kiểm tra nguồn' : 'Chưa kiểm tra nguồn'}
                              </span>
                              <span className="text-[12px] text-[#64748B]">
                                v{c.version} · {c.is_retrieval_eligible ? 'Đang dùng trong AI' : 'Chưa phát hành'}
                              </span>
                            </div>
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex flex-wrap justify-end gap-1.5">
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                title="Xem chi tiết đoạn kiến thức"
                                aria-label="Xem chi tiết đoạn kiến thức"
                                onClick={() => void openChunkDetail(c.id)}
                              >
                                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                              </Button>
                              {c.verification_status !== 'archived' && (
                                <Button
                                  type="button"
                                  variant="secondary"
                                  size="sm"
                                  title="Chỉnh sửa đoạn kiến thức"
                                  aria-label="Chỉnh sửa đoạn kiến thức"
                                  onClick={() => void openEditChunkModal(c)}
                                >
                                  <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                                </Button>
                              )}
                              {c.verification_status !== 'archived' && (
                                <Button
                                  type="button"
                                  variant="secondary"
                                  size="sm"
                                  title="Kiểm tra và xác minh đối chiếu tài liệu gốc"
                                  onClick={() => void openVerifyContentModal(c)}
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5 mr-1" aria-hidden="true" />
                                  Kiểm tra
                                </Button>
                              )}
                              {c.verification_status !== 'archived' && (
                                <Button
                                  type="button"
                                  variant="primary"
                                  size="sm"
                                  onClick={() =>
                                    openReviewModal(
                                      c,
                                      c.verification_status === 'verified' ? 'request_revision' : 'verify'
                                    )
                                  }
                                >
                                  <ShieldCheck className="w-3.5 h-3.5 mr-1" aria-hidden="true" />
                                  Duyệt
                                </Button>
                              )}
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                title="Lịch sử phiên bản"
                                aria-label="Lịch sử phiên bản"
                                onClick={() => void openVersionsModal(c)}
                              >
                                <History className="w-3.5 h-3.5" aria-hidden="true" />
                              </Button>
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {chunksMeta.last_page > 1 && (
              <div className="px-4 py-3 border-t border-[#E2E8F0] flex items-center justify-between text-[13px] text-[#475569]">
                <span>Trang {chunksMeta.current_page} / {chunksMeta.last_page} ({chunksMeta.total} đoạn kiến thức)</span>
                <div className="flex gap-2">
                  <Button type="button" variant="secondary" size="sm" disabled={chunkPage <= 1} onClick={() => setChunkPage((p) => p - 1)}>
                    Trước
                  </Button>
                  <Button type="button" variant="secondary" size="sm" disabled={chunkPage >= chunksMeta.last_page} onClick={() => setChunkPage((p) => p + 1)}>
                    Sau
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: RAG DRY-RUN INSPECTOR */}
      {activeTab === 'dry-run' && (
        <AiKnowledgeDryRunTab cropOptions={cropOptions} topicOptions={topicOptions} />
      )}

      {/* MODAL: Source Detail & Provenance Review */}
      <Modal
        isOpen={selectedSourceDetail !== null}
        onClose={() => setSelectedSourceDetail(null)}
        title="Chi tiết Nguồn tài liệu Tri thức"
        size="lg"
      >
        {selectedSourceDetail && (
          <div className="space-y-4 text-[13.5px]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className={`inline-flex px-2.5 py-0.5 rounded-full text-[12px] font-semibold border ${SOURCE_STATUS_BADGE[selectedSourceDetail.verification_status].cls}`}>
                {SOURCE_STATUS_BADGE[selectedSourceDetail.verification_status].label}
              </span>
              <span className={`text-[12.5px] font-semibold ${selectedSourceDetail.passes_provenance_audit ? 'text-[#087F5B]' : 'text-[#B91C1C]'}`}>
                {selectedSourceDetail.passes_provenance_audit
                  ? '✓ Đạt kiểm tra xuất xứ tối thiểu'
                  : '✕ Thiếu xuất xứ (URL/QĐ hoặc tổ chức)'}
              </span>
            </div>

            <div>
              <h3 className="text-[15.5px] font-bold text-[#0F172A]">{selectedSourceDetail.title}</h3>
              <p className="text-[#475569] mt-1">
                {selectedSourceDetail.author_organization || selectedSourceDetail.publisher || '—'}
                {selectedSourceDetail.legal_decision_no ? ` · ${selectedSourceDetail.legal_decision_no}` : ''}
              </p>
              {selectedSourceDetail.url && (
                <a
                  href={selectedSourceDetail.url}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[12.5px] text-[#087F5B] hover:underline break-all inline-block mt-1"
                >
                  {selectedSourceDetail.url}
                </a>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 bg-[#F8FAFC] p-3 rounded-lg border border-[#E2E8F0] text-[12.5px]">
              <div><span className="text-[#64748B]">Mã nguồn:</span> <code>{selectedSourceDetail.code}</code></div>
              <div><span className="text-[#64748B]">Phân loại:</span> {SOURCE_TIER_LABELS[selectedSourceDetail.source_tier]}</div>
              <div><span className="text-[#64748B]">Đoạn kiến thức gắn nguồn:</span> {selectedSourceDetail.verified_chunks_count} duyệt / {selectedSourceDetail.chunks_count} tổng</div>
              <div><span className="text-[#64748B]">Cập nhật:</span> {formatDateTime(selectedSourceDetail.updated_at)}</div>
              {selectedSourceDetail.verification_notes && (
                <div className="sm:col-span-2"><span className="text-[#64748B]">Ghi chú xác minh:</span> {selectedSourceDetail.verification_notes}</div>
              )}
            </div>

            {/* Review actions */}
            <div className="border-t border-[#E2E8F0] pt-3 space-y-3">
              <div className="flex flex-wrap gap-2">
                {selectedSourceDetail.verification_status !== 'verified' && (
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    disabled={!selectedSourceDetail.passes_provenance_audit}
                    onClick={() => setSourceReviewAction('verify')}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 mr-1" aria-hidden="true" />
                    Xác minh nguồn
                  </Button>
                )}
                {selectedSourceDetail.verification_status !== 'draft' && (
                  <Button type="button" variant="secondary" size="sm" onClick={() => setSourceReviewAction('return_to_draft')}>
                    Trả về chờ xác minh
                  </Button>
                )}
                {selectedSourceDetail.verification_status !== 'archived' && (
                  <Button type="button" variant="destructive" size="sm" onClick={() => setSourceReviewAction('archive')}>
                    <Archive className="w-3.5 h-3.5 mr-1" aria-hidden="true" />
                    Lưu trữ / Từ chối
                  </Button>
                )}
              </div>

              {sourceReviewAction && (
                <div className="bg-[#F8FAFC] p-3 rounded-lg border border-[#CBD5E1] space-y-2.5">
                  <label className="block text-[12.5px] font-semibold text-[#0F172A]">
                    Ghi chú / Lý do ({sourceReviewAction === 'verify' ? 'tùy chọn' : 'bắt buộc'}):
                  </label>
                  <textarea
                    rows={2}
                    value={sourceReviewReason}
                    onChange={(e) => setSourceReviewReason(e.target.value)}
                    placeholder="Nhập lý do kiểm duyệt nguồn..."
                    className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-[13px]"
                  />
                  <div className="flex justify-end gap-2">
                    <Button type="button" variant="secondary" size="sm" onClick={() => setSourceReviewAction(null)}>
                      Hủy
                    </Button>
                    <Button type="button" variant="primary" size="sm" disabled={sourceSubmitting} onClick={() => void handleSubmitSourceReview()}>
                      {sourceSubmitting ? 'Đang lưu...' : 'Xác nhận'}
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* MODAL: Chunk Detail */}
      <Modal
        isOpen={selectedChunkDetail !== null}
        onClose={() => setSelectedChunkDetail(null)}
        title="Chi tiết đoạn kiến thức"
        size="lg"
      >
        {selectedChunkDetail && (
          <div className="space-y-4 text-[13.5px]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className={`inline-flex px-2.5 py-0.5 rounded-full text-[12px] font-semibold border ${CHUNK_STATUS_BADGE[selectedChunkDetail.verification_status].cls}`}>
                {CHUNK_STATUS_BADGE[selectedChunkDetail.verification_status].label} · v{selectedChunkDetail.version}
              </span>
              <code className="text-[12px] text-[#64748B]">{selectedChunkDetail.chunk_code}</code>
            </div>

            <h3 className="text-[15.5px] font-bold text-[#0F172A]">{selectedChunkDetail.title}</h3>
            <p className="whitespace-pre-line bg-[#F8FAFC] p-3.5 rounded-lg border border-[#E2E8F0] text-[#334155] leading-relaxed">
              {selectedChunkDetail.content}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[12.5px] bg-[#F8FAFC] p-3 rounded-lg border border-[#E2E8F0]">
              <div><span className="text-[#64748B]">Cây trồng:</span> <strong>{selectedChunkDetail.crop_name}</strong></div>
              <div><span className="text-[#64748B]">Nhóm:</span> <strong>{selectedChunkDetail.topic_label}</strong></div>
              <div><span className="text-[#64748B]">Phạm vi vùng:</span> {selectedChunkDetail.region_scope}</div>
              <div><span className="text-[#64748B]">Độ ưu tiên:</span> {selectedChunkDetail.priority_weight}/100</div>
              <div className="sm:col-span-2">
                <span className="text-[#64748B]">Nguồn gốc:</span>{' '}
                {selectedChunkDetail.source ? `${selectedChunkDetail.source.title} (${selectedChunkDetail.source.code})` : 'Chưa gắn nguồn'}
              </div>
              <div className="sm:col-span-2">
                <span className="text-[#64748B]">Mục / Trang tham chiếu:</span>{' '}
                <strong>{selectedChunkDetail.source_section_ref || '—'}</strong>
              </div>
              <div><span className="text-[#64748B]">Người duyệt RAG:</span> {selectedChunkDetail.reviewer_name || '—'}</div>
              <div><span className="text-[#64748B]">Thời điểm duyệt RAG:</span> {formatDateTime(selectedChunkDetail.reviewed_at)}</div>
              <div>
                <span className="text-[#64748B]">Đối chiếu tài liệu gốc:</span>{' '}
                <strong className={selectedChunkDetail.is_content_verified ? 'text-[#047857]' : 'text-[#64748B]'}>
                  {selectedChunkDetail.is_content_verified ? 'Đã kiểm tra nguồn' : 'Chưa kiểm tra nguồn'}
                </strong>
              </div>
              <div>
                <span className="text-[#64748B]">Người kiểm tra:</span>{' '}
                {selectedChunkDetail.content_verified_by_name
                  ? `${selectedChunkDetail.content_verified_by_name} (${formatDateTime(selectedChunkDetail.content_verified_at)})`
                  : '—'}
              </div>
              {selectedChunkDetail.content_verified_excerpt && (
                <div className="sm:col-span-2 pt-1.5 border-t border-[#E2E8F0]">
                  <p className="text-[#64748B] mb-1">Trích đoạn nguồn / Ghi chú đối chiếu:</p>
                  <p className="whitespace-pre-line bg-white p-2.5 rounded border border-[#E2E8F0] text-[#334155]">
                    {selectedChunkDetail.content_verified_excerpt}
                  </p>
                </div>
              )}
            </div>

            {selectedChunkDetail.verification_status !== 'archived' && (
              <div className="flex justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => void openVerifyContentModal(selectedChunkDetail)}
                >
                  <CheckCircle2 className="w-3.5 h-3.5 mr-1" aria-hidden="true" />
                  {selectedChunkDetail.is_content_verified ? 'Cập nhật / Gỡ kiểm tra nguồn' : 'Kiểm tra nguồn gốc'}
                </Button>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* MODAL: Create / Edit Chunk (Non-destructive versioning + Dedup Check) */}
      <Modal
        isOpen={editorOpen}
        onClose={() => setEditorOpen(false)}
        title={
          editingChunk
            ? `Chỉnh sửa đoạn kiến thức (${editingChunk.chunk_code} · v${editingChunk.version})`
            : 'Tạo đoạn kiến thức mới (Bản nháp)'
        }
        size="lg"
      >
        <div className="space-y-4 text-[13.5px]">
          {editingChunk?.verification_status === 'verified' && (
            <Alert variant="info">
              Đoạn kiến thức này đang <strong>Đã duyệt (Đang dùng)</strong>. Khi lưu, hệ thống sẽ tạo{' '}
              <strong>phiên bản Bản nháp mới (v{editingChunk.version + 1})</strong> và giữ nguyên bản đang dùng cho đến khi bạn duyệt bản mới.
            </Alert>
          )}

          {editorError && <Alert variant="error">{editorError}</Alert>}

          {/* Nhóm 1: Nội dung */}
          <div className="space-y-3 rounded-xl border border-[#E2E8F0] p-4 bg-white">
            <p className="text-[12px] font-bold uppercase tracking-wider text-[#087F5B]">1. Nội dung</p>

            <div>
              <label className="block text-[12.5px] font-semibold text-[#334155] mb-1">
                Tiêu đề đoạn kiến thức <span className="text-[#DC2626]">*</span>
              </label>
              <input
                type="text"
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                placeholder="Ví dụ: Bưởi da xanh — Cải tạo pH đất và lên liếp thoát nước"
                className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 focus:outline-none focus:border-[#087F5B]"
              />
            </div>

            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                <label className="text-[12.5px] font-semibold text-[#334155]">
                  Nội dung kiến thức <span className="text-[#DC2626]">*</span>
                </label>
                <button
                  type="button"
                  disabled={dupChecking}
                  onClick={() => void handleCheckDuplicates()}
                  title="Đối chiếu trùng lặp bằng SHA-256 và tương đồng Jaccard"
                  className="text-[12px] font-semibold text-[#087F5B] hover:underline cursor-pointer"
                >
                  {dupChecking ? 'Đang kiểm tra...' : 'Kiểm tra trùng lặp'}
                </button>
              </div>
              <textarea
                rows={5}
                value={formContent}
                onChange={(e) => setFormContent(e.target.value)}
                placeholder="Nhập kiến thức có căn cứ nguồn tài liệu, giữ nguyên đơn vị gốc (‰, pH, cm, kg/ha)..."
                className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 focus:outline-none focus:border-[#087F5B]"
              />
            </div>

            {exactDup && (
              <Alert variant="error">
                Trùng lặp tuyệt đối nội dung (<code>content_hash</code>) với đoạn kiến thức{' '}
                <strong>{exactDup.chunk_code}</strong> ({exactDup.title}).
              </Alert>
            )}

            {nearDups.length > 0 && (
              <div className="rounded-lg border border-[#FDE68A] bg-[#FFFBEB] p-3 text-[12.5px] text-[#92400E] space-y-1">
                <p className="font-semibold flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4" aria-hidden="true" />
                  Cảnh báo nội dung gần trùng (tương đồng ≥ 82%):
                </p>
                {nearDups.map((d) => (
                  <p key={d.id}>
                    • <code>{d.chunk_code}</code> — {d.title} (tương đồng {Math.round((d.similarity ?? 0) * 100)}%)
                  </p>
                ))}
              </div>
            )}
          </div>

          {/* Nhóm 2: Phân loại */}
          <div className="space-y-3 rounded-xl border border-[#E2E8F0] p-4 bg-white">
            <p className="text-[12px] font-bold uppercase tracking-wider text-[#087F5B]">2. Phân loại</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[12.5px] font-semibold text-[#334155] mb-1">Cây trồng / Phạm vi</label>
                <select
                  value={formCropSlug}
                  disabled={Boolean(editingChunk)}
                  onChange={(e) => setFormCropSlug(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 bg-white disabled:bg-[#F1F5F9]"
                >
                  {cropOptions.map((c) => (
                    <option key={c.slug} value={c.slug}>
                      {c.name} ({c.slug})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[12.5px] font-semibold text-[#334155] mb-1">Nhóm kiến thức (12 nhóm)</label>
                <select
                  value={formTopicKey}
                  onChange={(e) => setFormTopicKey(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 bg-white"
                >
                  {topicOptions.map((t) => (
                    <option key={t.key} value={t.key}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Nhóm 3: Nguồn tài liệu */}
          <div className="space-y-3 rounded-xl border border-[#E2E8F0] p-4 bg-white">
            <p className="text-[12px] font-bold uppercase tracking-wider text-[#087F5B]">3. Nguồn tài liệu</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[12.5px] font-semibold text-[#334155] mb-1">Nguồn tài liệu chính thống</label>
                <select
                  value={formSourceId}
                  onChange={(e) => setFormSourceId(e.target.value ? Number(e.target.value) : '')}
                  className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 bg-white"
                >
                  <option value="">— Chưa gắn nguồn (không thể duyệt phát hành) —</option>
                  {allSourcesOptions.map((s) => (
                    <option key={s.id} value={s.id}>
                      [{s.verification_status === 'verified' ? '✓' : 'Nháp'}] {s.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[12.5px] font-semibold text-[#334155] mb-1">Mục / Trang tham chiếu</label>
                <input
                  type="text"
                  value={formSectionRef}
                  onChange={(e) => setFormSectionRef(e.target.value)}
                  placeholder="Ví dụ: Mục 2.1, Trang 3 QĐ 115"
                  className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2"
                />
              </div>
            </div>
          </div>

          {/* Nhóm 4: Kiểm duyệt & Thông tin nâng cao (thu gọn mặc định) */}
          <div className="rounded-xl border border-[#E2E8F0] overflow-hidden bg-white">
            <button
              type="button"
              onClick={() => setEditorAdvancedOpen((prev) => !prev)}
              aria-expanded={editorAdvancedOpen}
              className="w-full flex items-center justify-between gap-2 px-4 py-3 text-left hover:bg-[#FAFAF7] transition-colors cursor-pointer"
            >
              <div>
                <span className="text-[12px] font-bold uppercase tracking-wider text-[#087F5B]">
                  4. Kiểm duyệt & Thiết lập nâng cao
                </span>
                <p className="text-[12px] text-[#64748B] mt-0.5">
                  Vùng: {formRegionScope || 'Nam Bộ'} · Ưu tiên: {formPriority}/100
                  {formVarietyScope ? ` · Giống: ${formVarietyScope}` : ''}
                </p>
              </div>
              {editorAdvancedOpen ? (
                <ChevronUp className="w-4 h-4 text-[#64748B] shrink-0" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-4 h-4 text-[#64748B] shrink-0" aria-hidden="true" />
              )}
            </button>

            {editorAdvancedOpen && (
              <div className="px-4 pb-4 pt-3 border-t border-[#F1F5F9] bg-[#FAFAF7]/50 grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[12.5px] font-semibold text-[#334155] mb-1">Phạm vi vùng</label>
                  <input
                    type="text"
                    value={formRegionScope}
                    onChange={(e) => setFormRegionScope(e.target.value)}
                    className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-[12.5px] font-semibold text-[#334155] mb-1">Phạm vi giống (tùy chọn)</label>
                  <input
                    type="text"
                    value={formVarietyScope}
                    onChange={(e) => setFormVarietyScope(e.target.value)}
                    className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block text-[12.5px] font-semibold text-[#334155] mb-1">Trọng số ưu tiên (1–100)</label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={formPriority}
                    onChange={(e) => setFormPriority(Number(e.target.value))}
                    className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2"
                  />
                </div>
              </div>
            )}

            <div className="px-4 py-2.5 bg-[#F8FAFC] border-t border-[#F1F5F9] text-[12px] text-[#475569]">
              <strong className="text-[#0F172A]">Trạng thái sau khi lưu:</strong> Bản nháp (không tự động phát hành). Sau khi lưu, dùng nút <strong>Kiểm tra</strong> và <strong>Duyệt</strong> ở danh sách để xuất bản.
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
            <Button type="button" variant="secondary" onClick={() => setEditorOpen(false)}>
              Hủy
            </Button>
            <Button type="button" variant="primary" disabled={editorSubmitting || Boolean(exactDup)} onClick={() => void handleSaveChunk()}>
              {editorSubmitting ? 'Đang lưu...' : 'Lưu Bản nháp'}
            </Button>
          </div>
        </div>
      </Modal>

      {/* MODAL: Chunk Review Workflow */}
      <Modal
        isOpen={reviewTargetChunk !== null}
        onClose={() => setReviewTargetChunk(null)}
        title="Kiểm duyệt đoạn kiến thức"
        size="md"
      >
        {reviewTargetChunk && (
          <div className="space-y-4 text-[13.5px]">
            <div className="bg-[#F8FAFC] p-3 rounded-lg border border-[#E2E8F0]">
              <p className="font-semibold text-[#0F172A]">{reviewTargetChunk.title}</p>
              <p className="text-[12px] text-[#64748B] mt-0.5">
                {reviewTargetChunk.chunk_code} · v{reviewTargetChunk.version} · Hiện tại:{' '}
                <strong>{CHUNK_STATUS_BADGE[reviewTargetChunk.verification_status].label}</strong>
              </p>
            </div>

            {reviewError && <Alert variant="error">{reviewError}</Alert>}

            <div>
              <label className="block text-[12.5px] font-semibold text-[#334155] mb-1.5">Hành động kiểm duyệt</label>
              <select
                value={reviewAction}
                onChange={(e) => {
                  setReviewAction(e.target.value as typeof reviewAction)
                  setConfirmUnverifiedPublish(false)
                }}
                className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 bg-white"
              >
                <option value="mark_source_checked">Đánh dấu đã rà nguồn</option>
                <option value="verify">Duyệt phát hành vào bộ tìm kiếm AI (Đã duyệt)</option>
                <option value="request_revision">Yêu cầu chỉnh sửa — trả về bản nháp</option>
                <option value="archive">Từ chối / Chuyển thành phiên bản lưu trữ</option>
              </select>
            </div>

            {reviewAction === 'verify' && !reviewTargetChunk.is_content_verified && (
              <div className="rounded-lg border border-[#FDE68A] bg-[#FFFBEB] p-3 text-[12.5px] text-[#92400E] space-y-2">
                <p className="font-semibold flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  Cảnh báo: Chunk này chưa được kiểm tra đối chiếu với tài liệu gốc
                </p>
                <p>
                  Nếu phát hành vào RAG ngay bây giờ, Meka AI vẫn hiển thị nhãn tham khảo chưa đối chiếu. Khuyến nghị bấm <strong>Kiểm tra</strong> đối chiếu nguồn trước khi phát hành.
                </p>
                <label className="flex items-start gap-2 pt-1 cursor-pointer select-none font-medium text-[#78350F]">
                  <input
                    type="checkbox"
                    checked={confirmUnverifiedPublish}
                    onChange={(e) => setConfirmUnverifiedPublish(e.target.checked)}
                    className="mt-0.5 rounded border-[#D97706]"
                  />
                  <span>Tôi xác nhận vẫn muốn phát hành chunk chưa kiểm tra nguồn vào RAG</span>
                </label>
              </div>
            )}

            <div>
              <label className="block text-[12.5px] font-semibold text-[#334155] mb-1">
                Lý do / Ghi chú kiểm duyệt ({reviewAction === 'request_revision' || reviewAction === 'archive' ? 'bắt buộc' : 'tùy chọn'})
              </label>
              <textarea
                rows={3}
                value={reviewReason}
                onChange={(e) => setReviewReason(e.target.value)}
                placeholder="Nhập ghi chú đối chiếu nguồn hoặc lý do yêu cầu chỉnh sửa/lưu trữ..."
                className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
              <Button type="button" variant="secondary" onClick={() => setReviewTargetChunk(null)}>
                Hủy
              </Button>
              <Button
                type="button"
                variant="primary"
                disabled={
                  reviewSubmitting ||
                  (reviewAction === 'verify' && !reviewTargetChunk.is_content_verified && !confirmUnverifiedPublish)
                }
                onClick={() => void handleSubmitChunkReview()}
              >
                {reviewSubmitting ? 'Đang xử lý...' : 'Xác nhận kiểm duyệt'}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* MODAL: Content Verification Against Original Source (GĐ8.10-2b) */}
      <Modal
        isOpen={verifyTargetChunk !== null}
        onClose={() => setVerifyTargetChunk(null)}
        title="Kiểm tra & Xác minh nguồn tài liệu"
        size="lg"
      >
        {verifyTargetChunk && (
          <div className="space-y-4 text-[13.5px]">
            <div className="bg-[#F8FAFC] p-3 rounded-lg border border-[#E2E8F0] space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-[#0F172A]">{verifyTargetChunk.title}</p>
                <span
                  className={`inline-flex px-2 py-0.5 rounded-full text-[11.5px] font-semibold border ${
                    verifyTargetChunk.is_content_verified
                      ? 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]'
                      : 'bg-white text-[#64748B] border-[#CBD5E1]'
                  }`}
                >
                  {verifyTargetChunk.is_content_verified ? 'Đã kiểm tra nguồn' : 'Chưa kiểm tra nguồn'}
                </span>
              </div>
              <p className="text-[12px] text-[#64748B]">
                <code>{verifyTargetChunk.chunk_code}</code> · v{verifyTargetChunk.version} · Trạng thái RAG:{' '}
                <strong>{CHUNK_STATUS_BADGE[verifyTargetChunk.verification_status].label}</strong>
              </p>
              <p className="text-[12px] text-[#475569]">
                Nguồn gắn kèm:{' '}
                <strong>
                  {verifyTargetChunk.source
                    ? `${verifyTargetChunk.source.title}${verifyTargetChunk.source.legal_decision_no ? ` (${verifyTargetChunk.source.legal_decision_no})` : ''}`
                    : 'Chưa gắn nguồn (không thể xác minh)'}
                </strong>
              </p>
            </div>

            <Alert variant="info">
              Xác nhận <strong>Đã kiểm tra nguồn</strong> chỉ lưu bằng chứng đối chiếu với tài liệu gốc,{' '}
              <strong>không tự động phát hành chunk vào RAG</strong>. Để phát hành, dùng nút <strong>Duyệt</strong> sau khi kiểm tra.
            </Alert>

            <div className="max-h-36 overflow-y-auto whitespace-pre-line bg-[#F8FAFC] p-3 rounded-lg border border-[#E2E8F0] text-[12.5px] text-[#334155]">
              {verifyTargetChunk.content}
            </div>

            {verifyError && <Alert variant="error">{verifyError}</Alert>}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[12.5px] font-semibold text-[#334155] mb-1">
                  Mục / Trang tài liệu gốc <span className="text-[#DC2626]">*</span>
                </label>
                <input
                  type="text"
                  value={verifySectionRef}
                  onChange={(e) => setVerifySectionRef(e.target.value)}
                  placeholder="Ví dụ: Phần II, Mục 5.2.1 (Trang 5)"
                  className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-[12.5px] font-semibold text-[#334155] mb-1">
                  Người kiểm tra (để trống sẽ lấy tên Admin hiện tại)
                </label>
                <input
                  type="text"
                  value={verifyByName}
                  onChange={(e) => setVerifyByName(e.target.value)}
                  placeholder="Họ tên người trực tiếp đối chiếu PDF..."
                  className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2"
                />
              </div>
            </div>

            <div>
              <label className="block text-[12.5px] font-semibold text-[#334155] mb-1">
                Trích đoạn nguồn / Ghi chú đối chiếu <span className="text-[#DC2626]">*</span> (tối thiểu 10 ký tự)
              </label>
              <textarea
                rows={3}
                value={verifyExcerpt}
                onChange={(e) => setVerifyExcerpt(e.target.value)}
                placeholder="Dán đoạn trích nguyên văn từ PDF hoặc ghi chú kết quả đối chiếu số liệu..."
                className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
              <Button type="button" variant="secondary" onClick={() => setVerifyTargetChunk(null)}>
                Đóng
              </Button>
              <Button
                type="button"
                variant="primary"
                disabled={
                  verifySubmitting ||
                  !verifyTargetChunk.source ||
                  verifySectionRef.trim().length < 3 ||
                  verifyExcerpt.trim().length < 10
                }
                onClick={() => void handleSubmitVerifyContent('verify')}
              >
                {verifySubmitting ? 'Đang lưu...' : 'Xác nhận Đã kiểm tra'}
              </Button>
            </div>

            {verifyTargetChunk.is_content_verified && (
              <div className="pt-3 border-t border-[#E2E8F0] space-y-2.5 bg-[#FEF2F2]/60 p-3 rounded-lg border border-[#FECACA]">
                <p className="text-[12.5px] font-semibold text-[#991B1B]">
                  Gỡ trạng thái xác minh về Chưa kiểm tra (không làm thay đổi trạng thái phát hành RAG)
                </p>
                <input
                  type="text"
                  value={unverifyReason}
                  onChange={(e) => setUnverifyReason(e.target.value)}
                  placeholder="Nhập lý do gỡ xác minh (tối thiểu 3 ký tự)..."
                  className="w-full rounded-lg border border-[#FCA5A5] bg-white px-3 py-2 text-[13px]"
                />
                <div className="flex justify-end">
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    disabled={verifySubmitting || unverifyReason.trim().length < 3}
                    onClick={() => void handleSubmitVerifyContent('unverify')}
                  >
                    Gỡ về Chưa kiểm tra
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* MODAL: Version History & Non-Destructive Restore */}
      <Modal
        isOpen={versionsModalChunk !== null}
        onClose={() => setVersionsModalChunk(null)}
        title={`Lịch sử phiên bản · ${versionsModalChunk?.chunk_code ?? ''}`}
        size="lg"
      >
        <div className="space-y-4 text-[13.5px]">
          {versionsLoading ? (
            <Skeleton className="h-32 rounded-lg" />
          ) : versionsList.length === 0 ? (
            <p className="text-[#64748B]">Chưa có lịch sử phiên bản.</p>
          ) : (
            <>
              <div>
                <label className="block text-[12.5px] font-semibold text-[#334155] mb-1">
                  Lý do khôi phục (nếu cần khôi phục phiên bản cũ thành bản nháp mới)
                </label>
                <input
                  type="text"
                  value={restoreReason}
                  onChange={(e) => setRestoreReason(e.target.value)}
                  placeholder="Ví dụ: Khôi phục số liệu chuẩn v1 để rà soát lại"
                  className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-[13px]"
                />
              </div>

              <div className="space-y-3 max-h-[60vh] overflow-y-auto pr-1">
                {versionsList.map((v) => {
                  const badge = CHUNK_STATUS_BADGE[v.verification_status] ?? CHUNK_STATUS_BADGE.draft
                  return (
                    <div key={v.id} className="rounded-xl border border-[#E2E8F0] p-3.5 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-[#0F172A]">Phiên bản v{v.version}</span>
                          <span className={`inline-flex px-2 py-0.5 rounded-full text-[11.5px] font-semibold border ${badge.cls}`}>
                            {badge.label}
                          </span>
                          <code className="text-[11.5px] text-[#64748B]">{v.chunk_code}</code>
                        </div>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          disabled={restoringId === v.id}
                          onClick={() => void handleRestoreVersion(v.id)}
                        >
                          <RotateCcw className="w-3.5 h-3.5 mr-1" aria-hidden="true" />
                          {restoringId === v.id ? 'Đang khôi phục...' : 'Khôi phục thành bản nháp'}
                        </Button>
                      </div>

                      <div className="text-[12px] text-[#64748B]">
                        Tạo: {formatDateTime(v.created_at)} {v.creator_name ? `bởi ${v.creator_name}` : ''}
                        {v.reviewer_name ? ` · Duyệt bởi ${v.reviewer_name} (${formatDateTime(v.reviewed_at)})` : ''}
                      </div>

                      <p className="font-semibold text-[#0F172A]">{v.title}</p>
                      <p className="text-[13px] text-[#334155] whitespace-pre-line bg-[#F8FAFC] p-2.5 rounded border border-[#F1F5F9]">
                        {v.content}
                      </p>

                      {v.previous_content && v.previous_content !== v.content && (
                        <details className="text-[12.5px] text-[#475569]">
                          <summary className="cursor-pointer font-semibold text-[#087F5B]">
                            So sánh với nội dung phiên bản liền trước
                          </summary>
                          <p className="mt-1.5 whitespace-pre-line bg-[#FFFBEB] p-2.5 rounded border border-[#FDE68A] text-[#78350F]">
                            {v.previous_content}
                          </p>
                        </details>
                      )}
                    </div>
                  )
                })}
              </div>
            </>
          )}
        </div>
      </Modal>
    </div>
  )
}

export default AdminAiKnowledgePage

import { useState, type KeyboardEvent } from 'react'
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Code2,
  Database,
  Filter,
  Info,
  Layers,
  Play,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sprout,
  X,
} from 'lucide-react'
import { Alert, Button } from '../../../components/ui'
import {
  adminAiKnowledgeService,
  type AiKnowledgeDryRunResult,
  type AiKnowledgeTopicMeta,
} from '../../../services/api/adminAiKnowledgeService'
import { parseApiValidationError } from '../../../utils/apiError'

interface CropOption {
  slug: string
  name: string
}

interface AiKnowledgeDryRunTabProps {
  cropOptions: CropOption[]
  topicOptions: AiKnowledgeTopicMeta[]
}

const SAMPLE_QUERIES = [
  'Ngưỡng độ mặn nước tưới khuyến cáo của bưởi da xanh là bao nhiêu?',
  'Lúa nước ĐBSCL áp dụng tưới ướt khô xen kẽ AWD giai đoạn nào và cần chú ý ngưỡng mặn ra sao?',
  'Cây sầu riêng bị xì mủ ở thân có chắc chắn là do nấm Phytophthora không?',
  'Đất chua pH 4,8 khác gì với đất phèn ở Đồng Tháp Mười?',
  'React là gì và khác gì Vue?',
] as const

interface QuickScenario {
  tag: string
  title: string
  query: string
  tone: string
}

const QUICK_SCENARIOS: QuickScenario[] = [
  {
    tag: 'Ngưỡng mặn',
    title: 'Bưởi da xanh — ngưỡng độ mặn nước tưới',
    query: SAMPLE_QUERIES[0],
    tone: 'bg-[#E6F4EE] text-[#087F5B] border-[#B7E1CD]',
  },
  {
    tag: 'Lúa · AWD',
    title: 'Lúa nước ĐBSCL — tưới AWD & ngưỡng mặn',
    query: SAMPLE_QUERIES[1],
    tone: 'bg-[#E6F4EE] text-[#087F5B] border-[#B7E1CD]',
  },
  {
    tag: 'Đa nguyên nhân',
    title: 'Sầu riêng — chẩn đoán phân biệt xì mủ thân',
    query: SAMPLE_QUERIES[2],
    tone: 'bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]',
  },
  {
    tag: 'Đất phèn/chua',
    title: 'Phân biệt đất chua pH 4,8 và đất phèn',
    query: SAMPLE_QUERIES[3],
    tone: 'bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]',
  },
  {
    tag: 'Ngoài phạm vi · 0 RAG',
    title: 'Câu hỏi phổ thông ngoài lĩnh vực nông nghiệp',
    query: SAMPLE_QUERIES[4],
    tone: 'bg-[#F1F5F9] text-[#475569] border-[#CBD5E1]',
  },
]

function tierMeta(tier: string): {
  shortLabel: string
  technicalCode: string
  fullLabel: string
  tone: string
  kpiTone: string
} {
  switch (tier) {
    case 'tier1_verified':
      return {
        shortLabel: 'Mức 1 (Tier 1)',
        technicalCode: 'tier1_verified',
        fullLabel: 'Tri thức đã kiểm chứng',
        tone: 'bg-[#E6F4EE] text-[#087F5B] border-[#B7E1CD]',
        kpiTone: 'text-[#087F5B]',
      }
    case 'tier2_unverified_fallback':
      return {
        shortLabel: 'Mức 2 (Tier 2)',
        technicalCode: 'tier2_unverified_fallback',
        fullLabel: 'Dự phòng an toàn (chưa có hồ sơ duyệt)',
        tone: 'bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]',
        kpiTone: 'text-[#B45309]',
      }
    case 'tier3_general':
    case 'tier3_non_agronomy':
    case 'general':
      return {
        shortLabel: 'Mức 3 (Tier 3)',
        technicalCode: tier,
        fullLabel: 'Ngoài nông nghiệp (0 RAG)',
        tone: 'bg-[#F1F5F9] text-[#475569] border-[#CBD5E1]',
        kpiTone: 'text-[#475569]',
      }
    default:
      return {
        shortLabel: tier || 'Chưa rõ',
        technicalCode: tier || 'unknown',
        fullLabel: 'Ngoài nông nghiệp (0 RAG)',
        tone: 'bg-[#F1F5F9] text-[#475569] border-[#CBD5E1]',
        kpiTone: 'text-[#475569]',
      }
  }
}

function isOutOfDomainResult(result: AiKnowledgeDryRunResult): boolean {
  const tier = (result.routing.coverage_tier || '').toLowerCase()
  return result.routing.domain === 'general' || tier.startsWith('tier3')
}

function isLongChunkContent(content: string): boolean {
  return content.length > 340 || content.split('\n').length > 5
}

export function AiKnowledgeDryRunTab({ cropOptions, topicOptions }: AiKnowledgeDryRunTabProps) {
  const [question, setQuestion] = useState('')
  const [cropSlug, setCropSlug] = useState('')
  const [topicKey, setTopicKey] = useState('')
  const [maxChunks, setMaxChunks] = useState(6)
  const [running, setRunning] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<AiKnowledgeDryRunResult | null>(null)

  const [filtersOpen, setFiltersOpen] = useState(false)
  const [technicalOpen, setTechnicalOpen] = useState(false)
  const [expandedChunks, setExpandedChunks] = useState<Record<string, boolean>>({})

  const handleRun = async (
    overrideQuestion?: string,
    overrideFilters?: { cropSlug?: string; topicKey?: string; maxChunks?: number },
  ) => {
    if (running) return

    const q = (overrideQuestion ?? question).trim()
    if (q.length < 2) {
      setError('Vui lòng nhập câu hỏi tối thiểu 2 ký tự để chạy kiểm tra truy xuất.')
      return
    }
    if (overrideQuestion !== undefined) {
      setQuestion(overrideQuestion)
    }

    const activeCropSlug = overrideFilters?.cropSlug !== undefined ? overrideFilters.cropSlug : cropSlug
    const activeTopicKey = overrideFilters?.topicKey !== undefined ? overrideFilters.topicKey : topicKey
    const activeMaxChunks = overrideFilters?.maxChunks !== undefined ? overrideFilters.maxChunks : maxChunks

    try {
      setRunning(true)
      setError(null)
      const data = await adminAiKnowledgeService.dryRun({
        question: q,
        crop_slug: activeCropSlug || undefined,
        topic_key: activeTopicKey || undefined,
        max_chunks: activeMaxChunks,
      })
      setResult(data)
      setExpandedChunks({})
    } catch (err) {
      setError(parseApiValidationError(err, 'Không thể chạy kiểm tra truy xuất. Vui lòng thử lại.').message)
    } finally {
      setRunning(false)
    }
  }

  const handleTextareaKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault()
      if (!running && question.trim().length > 0) {
        void handleRun()
      }
    }
  }

  const handleResetFilters = () => {
    setCropSlug('')
    setTopicKey('')
    setMaxChunks(6)
  }

  const toggleChunkExpand = (key: string) => {
    setExpandedChunks((prev) => ({ ...prev, [key]: !prev[key] }))
  }

  const customFilterCount = (cropSlug ? 1 : 0) + (topicKey ? 1 : 0) + (maxChunks !== 6 ? 1 : 0)
  const selectedCropLabel = cropOptions.find((c) => c.slug === cropSlug)?.name ?? 'Tự động'
  const selectedTopicLabel = topicOptions.find((t) => t.key === topicKey)?.label ?? 'Tất cả 12 nhóm'
  const filterSummary = `${selectedCropLabel} · ${selectedTopicLabel} · Tối đa ${maxChunks}`

  const budget = result?.budget_report
  const totalBudget = budget?.totalBudgetTokens ?? 1800
  const usedTokens = budget?.usedTokens ?? 0
  const slotATokens = budget?.slotATokens ?? 0
  const slotBTokens = budget?.slotBTokens ?? 0
  const slotCTokens = budget?.slotCTokens ?? 0
  const notesTokens = budget?.notesTokens ?? 0
  const usedPct = Math.min(100, Math.round((usedTokens / Math.max(1, totalBudget)) * 100))
  const slotAPct = Math.min(100, (slotATokens / Math.max(1, totalBudget)) * 100)
  const slotBPct = Math.min(100 - slotAPct, (slotBTokens / Math.max(1, totalBudget)) * 100)
  const slotCPct = Math.min(100 - slotAPct - slotBPct, (slotCTokens / Math.max(1, totalBudget)) * 100)
  const notesPct = Math.min(
    100 - slotAPct - slotBPct - slotCPct,
    (notesTokens / Math.max(1, totalBudget)) * 100,
  )

  const currentTier = result ? tierMeta(result.routing.coverage_tier) : null
  const outOfDomain = result ? isOutOfDomainResult(result) : false
  const filteredOutByInspector =
    result !== null && result.total_retrieved_before_inspector_filter > 0 && result.chunks.length === 0

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 lg:gap-6 items-start">
      {/* LEFT COLUMN — QUERY WORKSPACE (5/12 on >=1280px) */}
      <div className="xl:col-span-5 space-y-4 min-w-0">
        {/* A. Query Editor */}
        <section className="bg-white rounded-xl border border-[#E2E8F0] p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-[15.5px] font-bold text-[#063D2C] leading-snug">
                Kiểm tra truy xuất tri thức
              </h2>
              <p className="text-[13px] text-[#64748B] mt-0.5 leading-relaxed">
                Nhập câu hỏi để kiểm tra cách bộ tìm kiếm tri thức nhận diện và xếp hạng đoạn kiến thức phù hợp.
              </p>
            </div>
            {question.length > 0 && (
              <button
                type="button"
                disabled={running}
                onClick={() => {
                  setQuestion('')
                  setError(null)
                }}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[12px] font-medium text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9] transition-colors shrink-0 cursor-pointer disabled:opacity-50"
                title="Xóa nội dung câu hỏi"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
                Xóa
              </button>
            )}
          </div>

          <div>
            <label htmlFor="dry-run-question" className="sr-only">
              Câu hỏi kiểm tra truy xuất
            </label>
            <textarea
              id="dry-run-question"
              rows={4}
              value={question}
              onChange={(e) => {
                setQuestion(e.target.value)
                if (error) setError(null)
              }}
              onKeyDown={handleTextareaKeyDown}
              placeholder="Nhập câu hỏi nông nghiệp hoặc câu hỏi phổ thông để xem bộ tìm kiếm tri thức chọn đoạn kiến thức và nguồn tham khảo nào..."
              className="w-full rounded-lg border border-[#CBD5E1] bg-[#FAFAF7] focus:bg-white px-3.5 py-2.5 text-[14px] text-[#0F172A] placeholder:text-[#94A3B8] leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#087F5B]/20 focus:border-[#087F5B] transition-colors resize-y"
            />
          </div>

          <div className="space-y-2">
            <Button
              type="button"
              variant="primary"
              disabled={running || question.trim().length === 0}
              loading={running}
              loadingText="Đang tìm kiếm tri thức..."
              onClick={() => void handleRun()}
              className="w-full justify-center h-11 text-[14px]"
            >
              <Play className="w-4 h-4 mr-1.5" aria-hidden="true" />
              Chạy Dry-Run
            </Button>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#64748B] px-0.5">
              <span className="inline-flex items-center gap-1.5">
                <Database className="w-3.5 h-3.5 text-[#087F5B] shrink-0" aria-hidden="true" />
                Tìm trực tiếp trên MySQL · Không gọi Gemini (0 quota)
              </span>
              <span className="hidden sm:inline-flex items-center gap-1 text-[#94A3B8]">
                <kbd className="px-1.5 py-0.5 rounded bg-[#F8FAFC] border border-[#E2E8F0] text-[11px] font-sans text-[#475569]">
                  Ctrl
                </kbd>
                <span>+</span>
                <kbd className="px-1.5 py-0.5 rounded bg-[#F8FAFC] border border-[#E2E8F0] text-[11px] font-sans text-[#475569]">
                  Enter
                </kbd>
              </span>
            </div>
          </div>

          {error && <Alert variant="error">{error}</Alert>}
        </section>

        {/* B. Advanced Filters Accordion */}
        <section className="bg-white rounded-xl border border-[#E2E8F0] overflow-hidden">
          <button
            type="button"
            onClick={() => setFiltersOpen((prev) => !prev)}
            aria-expanded={filtersOpen}
            className="w-full flex items-center justify-between gap-3 px-5 py-3.5 text-left hover:bg-[#FAFAF7] transition-colors cursor-pointer"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-[#087F5B] shrink-0" aria-hidden="true" />
                <span className="text-[14px] font-semibold text-[#0F172A]">Tùy chỉnh bộ lọc</span>
                {customFilterCount > 0 && (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#E6F4EE] text-[#087F5B] border border-[#B7E1CD]">
                    {customFilterCount} tùy chỉnh
                  </span>
                )}
              </div>
              <p className="text-[12px] text-[#64748B] mt-0.5 truncate">{filterSummary}</p>
            </div>
            {filtersOpen ? (
              <ChevronUp className="w-4 h-4 text-[#64748B] shrink-0" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-4 h-4 text-[#64748B] shrink-0" aria-hidden="true" />
            )}
          </button>

          {filtersOpen && (
            <div className="px-5 pb-5 pt-3 border-t border-[#F1F5F9] space-y-3.5 bg-[#FAFAF7]/50">
              <div>
                <label htmlFor="dry-run-crop" className="block text-[12.5px] font-medium text-[#334155] mb-1">
                  Ngữ cảnh cây trồng (tùy chọn)
                </label>
                <select
                  id="dry-run-crop"
                  value={cropSlug}
                  onChange={(e) => setCropSlug(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-[13.5px] text-[#0F172A] bg-white focus:outline-none focus:ring-2 focus:ring-[#087F5B]/20 focus:border-[#087F5B]"
                >
                  <option value="">Tự động theo câu hỏi</option>
                  {cropOptions.map((c) => (
                    <option key={c.slug} value={c.slug}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="dry-run-topic" className="block text-[12.5px] font-medium text-[#334155] mb-1">
                  Lọc hiển thị nhóm kiến thức
                </label>
                <select
                  id="dry-run-topic"
                  value={topicKey}
                  onChange={(e) => setTopicKey(e.target.value)}
                  className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-[13.5px] text-[#0F172A] bg-white focus:outline-none focus:ring-2 focus:ring-[#087F5B]/20 focus:border-[#087F5B]"
                >
                  <option value="">Tất cả 12 nhóm</option>
                  {topicOptions.map((t) => (
                    <option key={t.key} value={t.key}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="dry-run-max" className="block text-[12.5px] font-medium text-[#334155] mb-1">
                  Số đoạn kiến thức hiển thị tối đa
                </label>
                <select
                  id="dry-run-max"
                  value={maxChunks}
                  onChange={(e) => setMaxChunks(Number(e.target.value))}
                  className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-[13.5px] text-[#0F172A] bg-white focus:outline-none focus:ring-2 focus:ring-[#087F5B]/20 focus:border-[#087F5B]"
                >
                  {[2, 4, 6, 8].map((n) => (
                    <option key={n} value={n}>
                      Tối đa {n} đoạn kiến thức
                    </option>
                  ))}
                </select>
              </div>

              {customFilterCount > 0 && (
                <div className="pt-1 flex justify-end">
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#087F5B] hover:text-[#065F46] cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    Đặt lại bộ lọc mặc định
                  </button>
                </div>
              )}
            </div>
          )}
        </section>

        {/* C. Quick Test Scenarios */}
        <section className="bg-white rounded-xl border border-[#E2E8F0] p-5 space-y-3">
          <div>
            <h3 className="text-[14.5px] font-bold text-[#063D2C]">Kịch bản kiểm thử</h3>
            <p className="text-[12.5px] text-[#64748B] mt-0.5">
              Chọn tình huống để kiểm tra ngay các trường hợp tìm kiếm khác nhau.
            </p>
          </div>

          <div className="space-y-2">
            {QUICK_SCENARIOS.map((scenario) => {
              const isSelected = result?.input.question === scenario.query
              return (
                <button
                  key={scenario.query}
                  type="button"
                  disabled={running}
                  onClick={() => void handleRun(scenario.query)}
                  className={`w-full text-left rounded-lg border px-3.5 py-2.5 transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                    isSelected
                      ? 'border-[#087F5B] bg-[#F2FBF7]'
                      : 'border-[#E2E8F0] bg-white hover:border-[#B7E1CD] hover:bg-[#FAFAF7]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold border ${scenario.tone}`}
                    >
                      {scenario.tag}
                    </span>
                    <span className="text-[11.5px] font-medium text-[#087F5B] shrink-0">
                      {isSelected ? 'Đang xem' : 'Chạy ngay →'}
                    </span>
                  </div>
                  <p className="text-[13px] font-semibold text-[#0F172A] leading-snug">{scenario.title}</p>
                  <p className="text-[12.5px] text-[#64748B] mt-0.5 line-clamp-2 leading-relaxed">
                    {scenario.query}
                  </p>
                </button>
              )
            })}
          </div>
        </section>
      </div>

      {/* RIGHT COLUMN — RETRIEVAL RESULTS & TECHNICAL DETAILS (7/12 on >=1280px) */}
      <div className="xl:col-span-7 space-y-4 min-w-0">
        {/* Loading State (initial run) */}
        {running && !result && (
          <div className="bg-white rounded-xl border border-[#E2E8F0] p-8 sm:p-10 text-center space-y-3">
            <div className="w-10 h-10 rounded-full border-2 border-[#E6F4EE] border-t-[#087F5B] animate-spin mx-auto" />
            <p className="text-[14.5px] font-semibold text-[#063D2C]">Đang tìm kiếm trong Kho tri thức...</p>
            <p className="text-[13px] text-[#64748B]">
              Bộ tìm kiếm tri thức đang phân tích câu hỏi, xếp hạng mức phù hợp và đối chiếu nguồn tham khảo.
            </p>
          </div>
        )}

        {/* A. Empty State (before first run) */}
        {!result && !running && (
          <section className="bg-white rounded-xl border border-[#E2E8F0] p-7 sm:p-9 space-y-6">
            <div className="text-center max-w-lg mx-auto space-y-2.5">
              <div className="w-12 h-12 rounded-xl bg-[#F2FBF7] border border-[#DCEAE1] text-[#087F5B] flex items-center justify-center mx-auto">
                <Search className="w-5 h-5" aria-hidden="true" />
              </div>
              <h2 className="text-[17px] font-bold text-[#063D2C]">Chưa có kết quả truy xuất</h2>
              <p className="text-[13.5px] text-[#64748B] leading-relaxed">
                Nhập câu hỏi hoặc chọn một kịch bản kiểm thử bên trái để xem cách hệ thống chọn đoạn kiến thức và nguồn tham khảo.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-[#F1F5F9]">
              {[
                {
                  step: '01',
                  title: 'Phân tích câu hỏi',
                  desc: 'Xác định lĩnh vực, cây trồng, mục đích câu hỏi và mức xử lý phù hợp.',
                },
                {
                  step: '02',
                  title: 'Xếp hạng mức phù hợp',
                  desc: 'Bộ tìm kiếm tri thức chấm điểm và chọn các đoạn kiến thức liên quan nhất.',
                },
                {
                  step: '03',
                  title: 'Nguồn tham khảo & ngữ cảnh',
                  desc: 'Kiểm tra giới hạn ngữ cảnh 1.800 tokens và đối chiếu tài liệu gốc.',
                },
              ].map((item) => (
                <div
                  key={item.step}
                  className="rounded-lg bg-[#FAFAF7] border border-[#E2E8F0]/80 p-3.5 space-y-1.5"
                >
                  <span className="inline-block text-[11px] font-bold tracking-wider text-[#087F5B]">
                    BƯỚC {item.step}
                  </span>
                  <p className="text-[13.5px] font-semibold text-[#0F172A]">{item.title}</p>
                  <p className="text-[12.5px] text-[#64748B] leading-relaxed">{item.desc}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* B-F. Result View */}
        {result && currentTier && (
          <div className={`space-y-4 transition-opacity ${running ? 'opacity-60 pointer-events-none' : ''}`}>
            {running && (
              <div className="rounded-lg border border-[#B7E1CD] bg-[#F2FBF7] px-3.5 py-2 text-[12.5px] font-medium text-[#065F46] flex items-center gap-2">
                <div className="w-3.5 h-3.5 rounded-full border-2 border-[#B7E1CD] border-t-[#087F5B] animate-spin shrink-0" />
                Đang cập nhật kết quả truy xuất mới...
              </div>
            )}

            {/* B. Top 4 Key Metrics */}
            <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="bg-white rounded-xl border border-[#E2E8F0] p-3.5 space-y-1 min-w-0">
                <div className="flex items-center justify-between gap-1.5 text-[12px] text-[#64748B]">
                  <span className="truncate">Mức xử lý</span>
                  <Layers className="w-3.5 h-3.5 text-[#94A3B8] shrink-0" aria-hidden="true" />
                </div>
                <p className={`text-[15.5px] font-bold leading-tight truncate ${currentTier.kpiTone}`}>
                  {currentTier.shortLabel}
                </p>
                <p className="text-[11.5px] text-[#64748B] truncate" title={currentTier.fullLabel}>
                  {currentTier.fullLabel}
                </p>
              </div>

              <div className="bg-white rounded-xl border border-[#E2E8F0] p-3.5 space-y-1 min-w-0">
                <div className="flex items-center justify-between gap-1.5 text-[12px] text-[#64748B]">
                  <span className="truncate">Cây trồng</span>
                  <Sprout className="w-3.5 h-3.5 text-[#94A3B8] shrink-0" aria-hidden="true" />
                </div>
                <p
                  className="text-[15.5px] font-bold text-[#0F172A] leading-tight truncate"
                  title={result.routing.resolved_crop_name || 'Không xác định'}
                >
                  {result.routing.resolved_crop_name || 'Không xác định'}
                </p>
                <p className="text-[11.5px] text-[#64748B] truncate">
                  {result.routing.matched_crop_slug ? result.routing.matched_crop_slug : 'Chưa gắn thực thể cây'}
                </p>
              </div>

              <div className="bg-white rounded-xl border border-[#E2E8F0] p-3.5 space-y-1 min-w-0">
                <div className="flex items-center justify-between gap-1.5 text-[12px] text-[#64748B]">
                  <span className="truncate">Tốc độ</span>
                  <Clock className="w-3.5 h-3.5 text-[#94A3B8] shrink-0" aria-hidden="true" />
                </div>
                <p className="text-[17px] font-bold text-[#0F172A] leading-tight">{result.elapsed_ms} ms</p>
                <p className="text-[11.5px] text-[#64748B] truncate">Bộ tìm kiếm tri thức</p>
              </div>

              <div className="bg-white rounded-xl border border-[#E2E8F0] p-3.5 space-y-1 min-w-0">
                <div className="flex items-center justify-between gap-1.5 text-[12px] text-[#64748B]">
                  <span className="truncate">Đoạn kiến thức</span>
                  <Database className="w-3.5 h-3.5 text-[#94A3B8] shrink-0" aria-hidden="true" />
                </div>
                <p className="text-[17px] font-bold text-[#0F172A] leading-tight">
                  {result.chunks.length}
                  <span className="text-[13px] font-medium text-[#64748B]">
                    {' '}
                    / {result.total_retrieved_before_inspector_filter}
                  </span>
                </p>
                <p className="text-[11.5px] text-[#64748B] truncate">Hiển thị / Tìm thấy</p>
              </div>
            </section>

            {/* Lexicon Advisory Notes (highlighted directly when present) */}
            {result.routing.lexicon_notes.length > 0 && (
              <section className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-4 text-[13px] text-[#92400E] space-y-1.5">
                <div className="font-semibold flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  Lưu ý chuyên môn nông học (VietnamAgronomyLexicon)
                </div>
                <ul className="space-y-1 pl-5 list-disc">
                  {result.routing.lexicon_notes.map((note, idx) => (
                    <li key={idx} className="leading-relaxed">
                      {note}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {/* Empty Retrieval (3 distinct API-backed states) */}
            {result.chunks.length === 0 && (
              <section
                className={`rounded-xl border p-4 sm:p-5 space-y-3 ${
                  outOfDomain
                    ? 'border-[#CBD5E1] bg-[#F8FAFC]'
                    : 'border-[#FDE68A] bg-[#FFFBEB]'
                }`}
              >
                <div className="flex items-start gap-3">
                  {outOfDomain ? (
                    <Info className="w-5 h-5 text-[#475569] shrink-0 mt-0.5" aria-hidden="true" />
                  ) : filteredOutByInspector ? (
                    <Filter className="w-5 h-5 text-[#B45309] shrink-0 mt-0.5" aria-hidden="true" />
                  ) : (
                    <AlertTriangle className="w-5 h-5 text-[#B45309] shrink-0 mt-0.5" aria-hidden="true" />
                  )}

                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-[14.5px] font-bold text-[#0F172A]">
                        Không tìm thấy đoạn kiến thức phù hợp
                      </h3>
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11.5px] font-semibold border ${currentTier.tone}`}
                      >
                        {currentTier.shortLabel}
                      </span>
                    </div>

                    {outOfDomain ? (
                      <p className="text-[13.5px] text-[#334155] leading-relaxed">
                        Câu hỏi thuộc <strong>ngoài lĩnh vực nông nghiệp</strong> (Lĩnh vực:{' '}
                        <code>{result.routing.domain}</code>). Bộ tìm kiếm tri thức chủ động bỏ qua RAG để không ghép kiến thức sai ngữ cảnh.
                      </p>
                    ) : filteredOutByInspector ? (
                      <div className="space-y-2">
                        <p className="text-[13.5px] text-[#92400E] leading-relaxed">
                          Bộ tìm kiếm đã tìm thấy{' '}
                          <strong>{result.total_retrieved_before_inspector_filter} đoạn kiến thức</strong> trước khi lọc, nhưng không còn đoạn nào khớp với bộ lọc hiển thị đang bật.
                        </p>
                        {topicKey && (
                          <button
                            type="button"
                            onClick={() => {
                              setTopicKey('')
                              void handleRun(result.input.question, { topicKey: '' })
                            }}
                            className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#087F5B] hover:text-[#065F46] underline cursor-pointer"
                          >
                            Bỏ lọc nhóm kiến thức và chạy lại
                          </button>
                        )}
                      </div>
                    ) : (
                      <p className="text-[13.5px] text-[#92400E] leading-relaxed">
                        Câu hỏi thuộc lĩnh vực nông nghiệp nhưng Kho tri thức hiện chưa có đoạn kiến thức đã duyệt khớp với yêu cầu.
                      </p>
                    )}

                    {result.empty_reason && (
                      <div className="rounded-lg bg-white/80 border border-black/5 px-3 py-2 text-[12.5px] text-[#334155]">
                        <span className="font-semibold">Lý do từ hệ thống (empty_reason): </span>
                        <span>{result.empty_reason}</span>
                      </div>
                    )}
                  </div>
                </div>
              </section>
            )}

            {/* PRIMARY SURFACE: Selected Knowledge Chunks */}
            {result.chunks.length > 0 && (
              <section className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
                  <h3 className="text-[14.5px] font-bold text-[#063D2C]">
                    Đoạn kiến thức được chọn ({result.chunks.length})
                  </h3>
                  <span className="text-[12px] text-[#64748B]">Theo thứ tự xếp hạng mức phù hợp</span>
                </div>

                {result.chunks.map((c) => {
                  const chunkKey = `${c.evidence_id}-${c.chunk_code}`
                  const isLong = isLongChunkContent(c.content)
                  const isExpanded = Boolean(expandedChunks[chunkKey])

                  return (
                    <article
                      key={chunkKey}
                      className="bg-white rounded-xl border border-[#E2E8F0] overflow-hidden"
                    >
                      {/* Chunk Header */}
                      <div className="px-4 py-3.5 border-b border-[#F1F5F9] space-y-1.5">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="flex items-start gap-2 min-w-0 flex-1">
                            <span className="px-2 py-0.5 rounded bg-[#087F5B] text-white text-[12px] font-bold shrink-0 mt-0.5">
                              [{c.evidence_id}]
                            </span>
                            <h4 className="text-[14px] font-semibold text-[#0F172A] leading-snug break-words">
                              {c.title}
                            </h4>
                          </div>

                          <div className="flex items-center gap-1.5 text-[12px] shrink-0">
                            <span
                              className="px-2 py-0.5 rounded bg-[#E6F4EE] text-[#087F5B] font-semibold"
                              title="Điểm xếp hạng mức phù hợp (Ranking Score)"
                            >
                              Điểm phù hợp: {c.score}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-[#F1F5F9] text-[#334155] font-medium">
                              Slot {c.slot}
                            </span>
                            <span className="text-[#64748B] font-medium pl-0.5">{c.tokens} tok</span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] text-[#64748B]">
                          <span>
                            Cây: <strong className="text-[#334155]">{c.crop_slug}</strong>
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            Nhóm: <strong className="text-[#334155]">{c.topic_label}</strong>
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            Mã: <code className="text-[#475569]">{c.chunk_code}</code>
                          </span>
                        </div>
                      </div>

                      {/* Chunk Body */}
                      <div className="px-4 py-3.5">
                        <p
                          className={`text-[13.5px] text-[#1E293B] leading-[1.65] whitespace-pre-line bg-[#FAFAF7] rounded-lg px-3.5 py-3 border border-[#EDF2EF] break-words ${
                            isLong && !isExpanded ? 'line-clamp-5' : ''
                          }`}
                        >
                          {c.content}
                        </p>

                        {isLong && (
                          <button
                            type="button"
                            onClick={() => toggleChunkExpand(chunkKey)}
                            className="mt-2 inline-flex items-center gap-1 text-[12.5px] font-semibold text-[#087F5B] hover:text-[#065F46] cursor-pointer"
                          >
                            {isExpanded ? (
                              <>
                                <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                                Thu gọn nội dung
                              </>
                            ) : (
                              <>
                                <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                                Xem toàn bộ nội dung
                              </>
                            )}
                          </button>
                        )}
                      </div>

                      {/* Chunk Footer — Citation */}
                      {c.source && (
                        <div className="px-4 py-2.5 bg-[#FAFAF7]/70 border-t border-[#F1F5F9] flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[12.5px] text-[#065F46]">
                          <BookOpen className="w-3.5 h-3.5 shrink-0 text-[#087F5B]" aria-hidden="true" />
                          <span className="font-semibold">Nguồn tham khảo:</span>
                          <span className="text-[#0F172A] font-medium">{c.source.title}</span>
                          {c.source.organization && (
                            <span className="text-[#475569]">· {c.source.organization}</span>
                          )}
                          {c.source.legalDecisionNo && (
                            <span className="text-[#475569]">({c.source.legalDecisionNo})</span>
                          )}
                          {c.source_section_ref && (
                            <span className="text-[#64748B]">— {c.source_section_ref}</span>
                          )}
                        </div>
                      )}
                    </article>
                  )
                })}
              </section>
            )}

            {/* Citations Summary */}
            {result.sources.length > 0 && (
              <section className="bg-white rounded-xl border border-[#E2E8F0] p-4 space-y-2.5">
                <h3 className="text-[14px] font-bold text-[#063D2C] flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-[#087F5B] shrink-0" aria-hidden="true" />
                  Tổng hợp nguồn tham khảo ({result.sources.length})
                </h3>
                <ul className="divide-y divide-[#F1F5F9] text-[13px] text-[#334155]">
                  {result.sources.map((src) => (
                    <li key={src.id} className="py-2 first:pt-0 last:pb-0 flex flex-wrap items-baseline gap-1.5">
                      <code className="text-[11.5px] px-1.5 py-0.5 rounded bg-[#F1F5F9] text-[#475569]">
                        {src.id}
                      </code>
                      <span className="font-medium text-[#0F172A]">{src.title}</span>
                      {src.organization && <span className="text-[#64748B]">· {src.organization}</span>}
                      {src.legalDecisionNo && <span className="text-[#087F5B]">({src.legalDecisionNo})</span>}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {/* Context Budget Inspector (always clear & scannable) */}
            {budget && totalBudget > 0 && (
              <section className="bg-white rounded-xl border border-[#E2E8F0] p-4 sm:p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-[14px] font-bold text-[#063D2C]">
                      Giới hạn ngữ cảnh (Token Budget)
                    </h3>
                    <p className="text-[12px] text-[#64748B]">
                      Phân bổ Slot A / B / C trong giới hạn {totalBudget.toLocaleString('vi-VN')} tokens.
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="text-[13.5px] font-bold text-[#0F172A]">
                      {usedTokens.toLocaleString('vi-VN')} / {totalBudget.toLocaleString('vi-VN')}
                    </span>
                    <span className="ml-1.5 text-[12px] font-medium text-[#64748B]">({usedPct}%)</span>
                  </div>
                </div>

                {/* Segmented Progress Bar */}
                <div
                  className="w-full h-2.5 rounded-full bg-[#F1F5F9] overflow-hidden flex"
                  role="img"
                  aria-label={`Đã dùng ${usedTokens} trên ${totalBudget} tokens (${usedPct}%)`}
                >
                  {slotAPct > 0 && (
                    <div
                      className="h-full bg-[#065F46] transition-all"
                      style={{ width: `${slotAPct}%` }}
                      title={`Slot A: ${slotATokens} tokens`}
                    />
                  )}
                  {slotBPct > 0 && (
                    <div
                      className="h-full bg-[#10B981] transition-all"
                      style={{ width: `${slotBPct}%` }}
                      title={`Slot B: ${slotBTokens} tokens`}
                    />
                  )}
                  {slotCPct > 0 && (
                    <div
                      className="h-full bg-[#6EE7B7] transition-all"
                      style={{ width: `${slotCPct}%` }}
                      title={`Slot C: ${slotCTokens} tokens`}
                    />
                  )}
                  {notesPct > 0 && (
                    <div
                      className="h-full bg-[#CBD5E1] transition-all"
                      style={{ width: `${notesPct}%` }}
                      title={`Ghi chú: ${notesTokens} tokens`}
                    />
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[12.5px] pt-0.5">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[#475569]">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-sm bg-[#065F46]" aria-hidden="true" />
                      Slot A: <strong className="text-[#0F172A]">{slotATokens}</strong>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-sm bg-[#10B981]" aria-hidden="true" />
                      Slot B: <strong className="text-[#0F172A]">{slotBTokens}</strong>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-sm bg-[#6EE7B7]" aria-hidden="true" />
                      Slot C: <strong className="text-[#0F172A]">{slotCTokens}</strong>
                    </span>
                    {notesTokens > 0 && (
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-sm bg-[#CBD5E1]" aria-hidden="true" />
                        Ghi chú: <strong className="text-[#0F172A]">{notesTokens}</strong>
                      </span>
                    )}
                  </div>

                  {(budget.truncatedChunks ?? 0) === 0 ? (
                    <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#087F5B]">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />0 đoạn kiến thức bị cắt ngang
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#B45309]">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      {budget.truncatedChunks} đoạn kiến thức bị cắt ngang
                    </span>
                  )}
                </div>
              </section>
            )}

            {/* Technical Details Accordion (Domain, Intents, ASCII, Retriever Gate, Budget Meta) */}
            <section className="bg-white rounded-xl border border-[#E2E8F0] overflow-hidden">
              <button
                type="button"
                onClick={() => setTechnicalOpen((prev) => !prev)}
                aria-expanded={technicalOpen}
                className="w-full flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 text-left hover:bg-[#FAFAF7] transition-colors cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Code2 className="w-4 h-4 text-[#087F5B] shrink-0" aria-hidden="true" />
                    <span className="text-[14px] font-bold text-[#063D2C]">Chi tiết kỹ thuật</span>
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border ${currentTier.tone}`}
                    >
                      {currentTier.shortLabel}
                    </span>
                  </div>
                  <p className="text-[12px] text-[#64748B] mt-0.5 truncate">
                    Lĩnh vực: {result.routing.domain === 'agronomy' ? 'Nông học' : 'Phổ thông'} · Mục đích:{' '}
                    {result.routing.intents.length > 0 ? result.routing.intents.join(', ') : 'Không có'} · Từ khóa chuẩn hóa
                  </p>
                </div>
                {technicalOpen ? (
                  <ChevronUp className="w-4 h-4 text-[#64748B] shrink-0" aria-hidden="true" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-[#64748B] shrink-0" aria-hidden="true" />
                )}
              </button>

              {technicalOpen && (
                <div className="px-4 sm:px-5 pb-4 pt-3 border-t border-[#F1F5F9] space-y-3">
                  <dl className="divide-y divide-[#F1F5F9] text-[13px]">
                    <div className="py-2 grid grid-cols-1 sm:grid-cols-12 gap-1 sm:gap-3">
                      <dt className="sm:col-span-4 text-[#64748B] font-medium">Câu hỏi đầu vào</dt>
                      <dd className="sm:col-span-8 text-[#0F172A] font-medium break-words">{result.input.question}</dd>
                    </div>

                    <div className="py-2 grid grid-cols-1 sm:grid-cols-12 gap-1 sm:gap-3">
                      <dt className="sm:col-span-4 text-[#64748B] font-medium">Lĩnh vực (Domain)</dt>
                      <dd className="sm:col-span-8 text-[#0F172A]">
                        {result.routing.domain === 'agronomy' ? 'Nông học (agronomy)' : 'Phổ thông (general)'}
                      </dd>
                    </div>

                    <div className="py-2 grid grid-cols-1 sm:grid-cols-12 gap-1 sm:gap-3">
                      <dt className="sm:col-span-4 text-[#64748B] font-medium">Mức xử lý (Tier)</dt>
                      <dd className="sm:col-span-8 flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-[#0F172A]">{currentTier.shortLabel}</span>
                        <code className="px-1.5 py-0.5 rounded bg-[#F8FAFC] border border-[#E2E8F0] text-[12px] text-[#475569]">
                          {currentTier.technicalCode}
                        </code>
                      </dd>
                    </div>

                    <div className="py-2 grid grid-cols-1 sm:grid-cols-12 gap-1 sm:gap-3">
                      <dt className="sm:col-span-4 text-[#64748B] font-medium">Mục đích câu hỏi (Intents)</dt>
                      <dd className="sm:col-span-8">
                        {result.routing.intents.length > 0 ? (
                          <div className="flex flex-wrap gap-1.5">
                            {result.routing.intents.map((intent) => (
                              <span
                                key={intent}
                                className="px-2 py-0.5 rounded bg-[#F8FAFC] border border-[#E2E8F0] text-[#334155] text-[12px] font-medium"
                              >
                                {intent}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className="text-[#94A3B8]">Không có</span>
                        )}
                      </dd>
                    </div>

                    <div className="py-2 grid grid-cols-1 sm:grid-cols-12 gap-1 sm:gap-3">
                      <dt className="sm:col-span-4 text-[#64748B] font-medium">Nhóm kiến thức suy luận</dt>
                      <dd className="sm:col-span-8">
                        {result.routing.inferred_topics.length > 0 ? (
                          <div className="flex flex-wrap gap-1.5">
                            {result.routing.inferred_topics.map((tk) => (
                              <span
                                key={tk}
                                className="px-2 py-0.5 rounded bg-[#F2FBF7] border border-[#DCEAE1] text-[#065F46] text-[12px] font-medium"
                              >
                                {tk}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className="text-[#94A3B8]">Không có</span>
                        )}
                      </dd>
                    </div>

                    <div className="py-2 grid grid-cols-1 sm:grid-cols-12 gap-1 sm:gap-3">
                      <dt className="sm:col-span-4 text-[#64748B] font-medium">Từ khóa chuẩn hóa (ASCII)</dt>
                      <dd className="sm:col-span-8 min-w-0">
                        <code className="inline-block max-w-full break-words px-2 py-0.5 rounded bg-[#F8FAFC] border border-[#E2E8F0] text-[12px] text-[#334155]">
                          {result.input.normalized_query}
                        </code>
                      </dd>
                    </div>
                  </dl>

                  <div className="rounded-lg bg-[#FAFAF7] border border-[#E2E8F0] p-3 text-[12px] text-[#475569] space-y-1.5">
                    <p>
                      <span className="font-semibold text-[#334155]">Cổng lọc bộ tìm kiếm (Retriever gate):</span>{' '}
                      <code>{result.applied_filters.retrieval_gate}</code> (chỉ lấy đoạn kiến thức{' '}
                      <code>verified</code> + <code>is_active=true</code> có nguồn <code>verified</code>).
                    </p>
                    <p>
                      <span className="font-semibold text-[#334155]">Trạng thái gọi RAG:</span>{' '}
                      rag_requested=<code>{String(result.routing.rag_requested)}</code> · rag_retrieved=
                      <code>{String(result.routing.rag_retrieved)}</code> · greeting=
                      <code>{String(result.routing.is_pure_greeting)}</code>
                    </p>
                    <p>
                      <span className="font-semibold text-[#334155]">Bộ lọc áp dụng:</span> cây=
                      <code>{result.applied_filters.crop_context_passed || 'auto'}</code> · nhóm=
                      <code>{result.applied_filters.inspector_topic_filter || 'all'}</code> · max_chunks=
                      <code>{result.applied_filters.inspector_max_chunks}</code>
                    </p>
                    {budget && (
                      <p>
                        <span className="font-semibold text-[#334155]">Chi tiết ngân sách ngữ cảnh:</span> còn lại=
                        <code>{budget.remainingTokens ?? 0}</code> · notesTokens=
                        <code>{budget.notesTokens ?? 0}</code> · spilloverB=
                        <code>{budget.slotBSpilloverTokens ?? 0}</code> · bỏ qua quá cỡ=
                        <code>{budget.skippedOversizeChunks ?? 0}</code>
                      </p>
                    )}
                  </div>
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </div>
  )
}

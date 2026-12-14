import { useState } from 'react'
import { AlertTriangle, BookOpen, CheckCircle2, Info, Play, Search } from 'lucide-react'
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
]

function tierLabel(tier: string): { label: string; tone: string } {
  switch (tier) {
    case 'tier1_verified':
      return { label: 'Tier 1 · Tri thức đã kiểm chứng', tone: 'bg-[#E6F4EE] text-[#087F5B] border-[#B7E1CD]' }
    case 'tier2_unverified_fallback':
      return { label: 'Tier 2 · Fallback an toàn (chưa có hồ sơ duyệt)', tone: 'bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]' }
    default:
      return { label: 'Tier 3 · Phổ thông / Ngoài nông nghiệp (0 RAG)', tone: 'bg-[#F1F5F9] text-[#475569] border-[#CBD5E1]' }
  }
}

export function AiKnowledgeDryRunTab({ cropOptions, topicOptions }: AiKnowledgeDryRunTabProps) {
  const [question, setQuestion] = useState('')
  const [cropSlug, setCropSlug] = useState('')
  const [topicKey, setTopicKey] = useState('')
  const [maxChunks, setMaxChunks] = useState(6)
  const [running, setRunning] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<AiKnowledgeDryRunResult | null>(null)

  const handleRun = async (overrideQuestion?: string) => {
    const q = (overrideQuestion ?? question).trim()
    if (q.length < 2) {
      setError('Vui lòng nhập câu hỏi tối thiểu 2 ký tự để chạy kiểm tra Retrieval.')
      return
    }
    if (overrideQuestion !== undefined) {
      setQuestion(overrideQuestion)
    }

    try {
      setRunning(true)
      setError(null)
      const data = await adminAiKnowledgeService.dryRun({
        question: q,
        crop_slug: cropSlug || undefined,
        topic_key: topicKey || undefined,
        max_chunks: maxChunks,
      })
      setResult(data)
    } catch (err) {
      setError(parseApiValidationError(err, 'Không thể chạy RAG Dry-Run. Vui lòng thử lại.').message)
    } finally {
      setRunning(false)
    }
  }

  const budget = result?.budget_report
  const totalBudget = budget?.totalBudgetTokens ?? 1800
  const usedTokens = budget?.usedTokens ?? 0
  const usedPct = Math.min(100, Math.round((usedTokens / Math.max(1, totalBudget)) * 100))

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-[#B7E1CD] bg-[#F2FBF7] px-4 py-3 text-[13.5px] text-[#065F46] flex items-start gap-2.5">
        <Info className="w-4 h-4 shrink-0 mt-0.5 text-[#087F5B]" aria-hidden="true" />
        <div>
          <span className="font-semibold">RAG Dry-Run Inspector (0 quota Gemini):</span> Công cụ gọi trực tiếp{' '}
          <code className="px-1.5 py-0.5 rounded bg-white border border-[#D1FAE5] text-[12px]">MekaRagRetriever::retrieve()</code>{' '}
          trên MySQL, <strong>không gọi Gemini</strong>, không tiêu tốn RPD/TPM và chỉ kiểm tra tầng Truy xuất (không đánh giá câu trả lời do LLM sinh ra).
        </div>
      </div>

      {/* Query Form */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] p-5 space-y-4">
        <div>
          <label htmlFor="dry-run-question" className="block text-[14px] font-semibold text-[#0F172A] mb-1.5">
            Câu hỏi kiểm tra truy xuất
          </label>
          <textarea
            id="dry-run-question"
            rows={3}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Nhập câu hỏi nông nghiệp hoặc câu hỏi phổ thông để soi định tuyến, từ vựng 4 tầng và các chunk được chọn..."
            className="w-full rounded-lg border border-[#CBD5E1] px-3.5 py-2.5 text-[14px] text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#087F5B]/25 focus:border-[#087F5B]"
          />
          <div className="mt-2 flex flex-wrap gap-1.5">
            <span className="text-[12px] text-[#64748B] self-center mr-1">Thử nhanh:</span>
            {SAMPLE_QUERIES.map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => void handleRun(sample)}
                className="text-[12px] px-2.5 py-1 rounded-full bg-[#F8FAFC] hover:bg-[#E6F4EE] text-[#334155] hover:text-[#087F5B] border border-[#E2E8F0] transition-colors cursor-pointer text-left"
              >
                {sample.length > 52 ? `${sample.slice(0, 52)}...` : sample}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div>
            <label htmlFor="dry-run-crop" className="block text-[12.5px] font-medium text-[#475569] mb-1">
              Ngữ cảnh cây trồng (tùy chọn)
            </label>
            <select
              id="dry-run-crop"
              value={cropSlug}
              onChange={(e) => setCropSlug(e.target.value)}
              className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-[13.5px] text-[#0F172A] bg-white focus:outline-none focus:border-[#087F5B]"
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
            <label htmlFor="dry-run-topic" className="block text-[12.5px] font-medium text-[#475569] mb-1">
              Lọc hiển thị nhóm kiến thức
            </label>
            <select
              id="dry-run-topic"
              value={topicKey}
              onChange={(e) => setTopicKey(e.target.value)}
              className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-[13.5px] text-[#0F172A] bg-white focus:outline-none focus:border-[#087F5B]"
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
            <label htmlFor="dry-run-max" className="block text-[12.5px] font-medium text-[#475569] mb-1">
              Số chunk hiển thị tối đa
            </label>
            <select
              id="dry-run-max"
              value={maxChunks}
              onChange={(e) => setMaxChunks(Number(e.target.value))}
              className="w-full rounded-lg border border-[#CBD5E1] px-3 py-2 text-[13.5px] text-[#0F172A] bg-white focus:outline-none focus:border-[#087F5B]"
            >
              {[2, 4, 6, 8].map((n) => (
                <option key={n} value={n}>
                  Tối đa {n} chunks
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-end">
            <Button
              type="button"
              variant="primary"
              disabled={running}
              onClick={() => void handleRun()}
              className="w-full justify-center"
            >
              <Play className="w-4 h-4 mr-1.5" aria-hidden="true" />
              {running ? 'Đang chạy Dry-Run...' : 'Chạy Dry-Run'}
            </Button>
          </div>
        </div>

        {error && <Alert variant="error">{error}</Alert>}
      </div>

      {/* Results */}
      {!result && !running && (
        <div className="bg-white rounded-xl border border-dashed border-[#CBD5E1] p-10 text-center">
          <Search className="w-8 h-8 text-[#94A3B8] mx-auto mb-2.5" aria-hidden="true" />
          <p className="text-[14.5px] font-semibold text-[#0F172A]">Chưa chạy phiên Dry-Run nào</p>
          <p className="text-[13.5px] text-[#64748B] mt-1">
            Nhập một câu hỏi hoặc chọn câu thử nhanh phía trên để kiểm tra cách RAG V2 định tuyến, chấm điểm và ghép nguồn trích dẫn.
          </p>
        </div>
      )}

      {result && (
        <div className="space-y-4">
          {/* Routing & Query Analysis Summary */}
          <div className="bg-white rounded-xl border border-[#E2E8F0] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F1F5F9] pb-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-[12px] font-semibold border ${tierLabel(result.routing.coverage_tier).tone}`}>
                  {tierLabel(result.routing.coverage_tier).label}
                </span>
                <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[12px] font-medium bg-[#F8FAFC] text-[#334155] border border-[#E2E8F0]">
                  Domain: {result.routing.domain}
                </span>
                <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[12px] font-medium bg-[#F8FAFC] text-[#334155] border border-[#E2E8F0]">
                  Thời gian RAG: {result.elapsed_ms} ms
                </span>
              </div>
              <span className="text-[12.5px] text-[#64748B]">
                Hiển thị {result.chunks.length} / {result.total_retrieved_before_inspector_filter} chunks truy xuất
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-[13.5px]">
              <div className="space-y-2">
                <div>
                  <span className="text-[#64748B] font-medium">Câu hỏi gốc: </span>
                  <span className="text-[#0F172A]">{result.input.question}</span>
                </div>
                <div>
                  <span className="text-[#64748B] font-medium">Query chuẩn hóa ASCII: </span>
                  <code className="px-1.5 py-0.5 rounded bg-[#F8FAFC] border border-[#E2E8F0] text-[12.5px] text-[#334155]">
                    {result.input.normalized_query}
                  </code>
                </div>
                <div>
                  <span className="text-[#64748B] font-medium">Thực thể cây trồng nhận diện: </span>
                  <span className="font-semibold text-[#0F172A]">
                    {result.routing.resolved_crop_name || 'Không xác định'}
                  </span>
                  {result.routing.matched_crop_slug && (
                    <span className="ml-1.5 text-[12px] text-[#087F5B] bg-[#E6F4EE] px-2 py-0.5 rounded">
                      {result.routing.matched_crop_slug}
                    </span>
                  )}
                </div>
              </div>

              <div className="space-y-2">
                <div>
                  <span className="text-[#64748B] font-medium">Ý định phát hiện (Intents): </span>
                  {result.routing.intents.length > 0 ? (
                    <span className="inline-flex flex-wrap gap-1 align-middle">
                      {result.routing.intents.map((intent) => (
                        <span
                          key={intent}
                          className="px-2 py-0.5 rounded bg-[#EFF6FF] text-[#1D4ED8] text-[12px] font-medium"
                        >
                          {intent}
                        </span>
                      ))}
                    </span>
                  ) : (
                    <span className="text-[#64748B]">Không có</span>
                  )}
                </div>

                <div>
                  <span className="text-[#64748B] font-medium">Nhóm kiến thức suy luận: </span>
                  {result.routing.inferred_topics.length > 0 ? (
                    <span className="inline-flex flex-wrap gap-1 align-middle">
                      {result.routing.inferred_topics.map((tk) => (
                        <span
                          key={tk}
                          className="px-2 py-0.5 rounded bg-[#F3E8FF] text-[#6B21A8] text-[12px] font-medium"
                        >
                          {tk}
                        </span>
                      ))}
                    </span>
                  ) : (
                    <span className="text-[#64748B]">Không có</span>
                  )}
                </div>

                <div className="text-[12.5px] text-[#64748B]">
                  <span className="font-medium text-[#475569]">Cổng lọc Retrieval:</span> chỉ lấy chunk{' '}
                  <code>verified</code> + <code>is_active=true</code> có nguồn <code>verified</code>.
                </div>
              </div>
            </div>

            {/* Lexicon advisory notes */}
            {result.routing.lexicon_notes.length > 0 && (
              <div className="rounded-lg border border-[#FDE68A] bg-[#FFFBEB] p-3 text-[13px] text-[#92400E] space-y-1">
                <div className="font-semibold flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  Ghi chú nông học từ VietnamAgronomyLexicon (Tầng 2 / Tầng 3):
                </div>
                {result.routing.lexicon_notes.map((note, idx) => (
                  <p key={idx} className="pl-5">
                    • {note}
                  </p>
                ))}
              </div>
            )}

            {/* Elastic Budget Bar */}
            {budget && totalBudget > 0 && (
              <div className="pt-2 border-t border-[#F1F5F9] space-y-1.5">
                <div className="flex flex-wrap items-center justify-between text-[12.5px] text-[#475569]">
                  <span className="font-semibold">
                    Elastic Context Budget: {usedTokens} / {totalBudget} tokens ({usedPct}%)
                  </span>
                  <span>
                    Slot A: {budget.slotATokens ?? 0} · Slot B: {budget.slotBTokens ?? 0} · Slot C: {budget.slotCTokens ?? 0} · Cắt ngang chunk:{' '}
                    <strong className="text-[#087F5B]">{budget.truncatedChunks ?? 0}</strong>
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-[#F1F5F9] overflow-hidden">
                  <div className="h-full bg-[#087F5B] rounded-full transition-all" style={{ width: `${usedPct}%` }} />
                </div>
              </div>
            )}
          </div>

          {/* Empty Reason */}
          {result.empty_reason && (
            <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-4 text-[13.5px] text-[#92400E] flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="font-semibold">Không có chunk truy xuất hiển thị</p>
                <p className="mt-0.5">{result.empty_reason}</p>
              </div>
            </div>
          )}

          {/* Retrieved Chunks */}
          {result.chunks.length > 0 && (
            <div className="space-y-3">
              <h3 className="text-[14.5px] font-semibold text-[#0F172A]">
                Các chunk được truy xuất ({result.chunks.length})
              </h3>
              {result.chunks.map((c) => (
                <div key={`${c.evidence_id}-${c.chunk_code}`} className="bg-white rounded-xl border border-[#E2E8F0] p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2 py-0.5 rounded bg-[#087F5B] text-white text-[12px] font-bold">
                        [{c.evidence_id}]
                      </span>
                      <span className="text-[14px] font-semibold text-[#0F172A]">{c.title}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-[12px]">
                      <span className="px-2 py-0.5 rounded bg-[#F1F5F9] text-[#334155] font-medium">
                        Slot {c.slot}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-[#E6F4EE] text-[#087F5B] font-semibold">
                        Điểm: {c.score}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-[#F8FAFC] text-[#64748B] border border-[#E2E8F0]">
                        {c.tokens} tokens
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 text-[12px] text-[#64748B]">
                    <span>Mã: <code>{c.chunk_code}</code></span>
                    <span>·</span>
                    <span>Cây: <strong>{c.crop_slug}</strong></span>
                    <span>·</span>
                    <span>Nhóm: <strong>{c.topic_label}</strong></span>
                  </div>

                  <p className="text-[13.5px] text-[#334155] leading-relaxed whitespace-pre-line bg-[#F8FAFC] rounded-lg p-3 border border-[#F1F5F9]">
                    {c.content}
                  </p>

                  {c.source && (
                    <div className="flex flex-wrap items-center gap-1.5 text-[12.5px] text-[#065F46]">
                      <BookOpen className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span className="font-medium">Nguồn trích dẫn:</span>
                      <span>{c.source.title}</span>
                      {c.source.legalDecisionNo && (
                        <span className="text-[#475569]">({c.source.legalDecisionNo})</span>
                      )}
                      {c.source_section_ref && (
                        <span className="text-[#64748B]">— {c.source_section_ref}</span>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Citations Summary */}
          {result.sources.length > 0 && (
            <div className="bg-white rounded-xl border border-[#E2E8F0] p-4 space-y-2">
              <h3 className="text-[14px] font-semibold text-[#0F172A] flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-[#087F5B]" aria-hidden="true" />
                Tổng hợp nguồn tài liệu tương ứng ({result.sources.length})
              </h3>
              <ul className="space-y-1.5 text-[13px] text-[#334155]">
                {result.sources.map((src) => (
                  <li key={src.id} className="flex flex-wrap items-baseline gap-1.5">
                    <code className="text-[11.5px] px-1.5 py-0.5 rounded bg-[#F1F5F9] text-[#475569]">{src.id}</code>
                    <span className="font-medium text-[#0F172A]">{src.title}</span>
                    {src.organization && <span className="text-[#64748B]">· {src.organization}</span>}
                    {src.legalDecisionNo && <span className="text-[#087F5B]">({src.legalDecisionNo})</span>}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

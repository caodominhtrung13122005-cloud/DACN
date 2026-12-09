import { useEffect, useMemo } from 'react'
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  Clock,
  MessageSquareText,
  Sprout,
  X,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { CropCatalogIcon } from './CropCatalogIcon'
import {
  buildFarmingAiNavigationContract,
  FARMING_AI_TOPICS,
  type CropCatalogEntry,
  type FarmingAiNavigationContract,
  type FarmingAiTopicKey,
} from '../../../data/farming/cropCatalog'

export interface CropQuickViewPanelProps {
  crop: CropCatalogEntry
  categoryName: string
  isPublished: boolean
  selectedTopic: FarmingAiTopicKey
  onSelectTopic: (topic: FarmingAiTopicKey) => void
  onClose: () => void
  showAiComingSoonNotice: boolean
  onAskAiClick: (contract: FarmingAiNavigationContract) => void
}

/**
 * Reusable Inline Crop Quick View Panel (Task FARMING-CROP-QUICK-VIEW-007A)
 * - No crop images, no Modal; rendered inline inside the Crop Library section
 * - Shows crop name, category name, aliases (if present), and Publication Gate status
 * - Lets user pick 1 of 5 AI topics and prepares the AI Navigation Contract
 *   ({ cropSlug, cropName, selectedTopic }) for /farming-solutions/ai
 */
export function CropQuickViewPanel({
  crop,
  categoryName,
  isPublished,
  selectedTopic,
  onSelectTopic,
  onClose,
  showAiComingSoonNotice,
  onAskAiClick,
}: CropQuickViewPanelProps) {
  const aiContract = useMemo(
    () => buildFarmingAiNavigationContract(crop, selectedTopic),
    [crop, selectedTopic]
  )

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  return (
    <div
      id="crop-quick-view-panel"
      role="region"
      aria-labelledby="quick-view-question-heading"
      className="rounded-2xl border border-[#087F5B]/35 bg-[#F4FAF6] p-4 sm:p-5 shadow-2xs space-y-4 transition-all"
    >
      {/* 1. Top Row: Crop Metadata + Publication Gate Status + Close Button */}
      <div className="flex items-start justify-between gap-3 pb-3.5 border-b border-[#CBEAD5]/80">
        <div className="space-y-1.5 min-w-0">
          <div className="flex items-center flex-wrap gap-2">
            <CropCatalogIcon slug={crop.slug} className="w-7 h-7 shrink-0" />

            <span
              id="quick-view-crop-name"
              className="font-heading font-extrabold text-base sm:text-lg text-[#063D2C]"
            >
              {crop.name}
            </span>

            <span
              id="quick-view-category-name"
              className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-white text-[#063D2C] border border-[#CBEAD5]"
            >
              Nhóm: {categoryName}
            </span>

            {isPublished ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#E3F5EA] text-[#087F5B] border border-[#B2E2C4]">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Tài liệu đã công bố</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-white text-stone-600 border border-stone-200">
                <Clock className="w-3 h-3 shrink-0 text-stone-400" aria-hidden="true" />
                <span>Chưa có tài liệu · Hỏi Meka AI tham khảo</span>
              </span>
            )}
          </div>

          {crop.aliases.length > 0 && (
            <p
              id="quick-view-crop-aliases"
              className="text-xs text-stone-600 pl-0.5"
            >
              <span className="font-semibold text-stone-700">
                Tên khác / giống phổ biến:
              </span>{' '}
              {crop.aliases.join(', ')}
            </p>
          )}
        </div>

        <button
          id="close-quick-view-btn"
          type="button"
          onClick={onClose}
          aria-label={`Đóng bảng thông tin nhanh cây ${crop.name}`}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-stone-600 hover:text-stone-900 bg-white/90 hover:bg-white border border-stone-200/90 transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087F5B]"
        >
          <span>Đóng</span>
          <X className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>

      {/* 2. Middle Row: Heading "Bạn muốn tìm hiểu điều gì về cây ...?" + 5 AI Topic Buttons */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h4
            id="quick-view-question-heading"
            className="font-heading font-bold text-sm sm:text-base text-[#063D2C]"
          >
            Bạn muốn tìm hiểu điều gì về cây {crop.name}?
          </h4>
          <span className="text-[11px] font-medium text-stone-500">
            Chọn chủ đề gợi ý để chuẩn bị hỏi Meka AI
          </span>
        </div>

        <div
          role="group"
          aria-label={`Chủ đề hỏi Meka AI về cây ${crop.name}`}
          className="flex items-center flex-wrap gap-2"
        >
          {FARMING_AI_TOPICS.map((topic, index) => {
            const isTopicSelected = selectedTopic === topic.key
            return (
              <button
                key={topic.key}
                id={`ai-topic-btn-${topic.key}`}
                type="button"
                aria-pressed={isTopicSelected}
                onClick={() => onSelectTopic(topic.key)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-[13px] font-bold transition-all cursor-pointer border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087F5B] ${
                  isTopicSelected
                    ? 'bg-[#13794B] text-white border-[#13794B] shadow-2xs'
                    : 'bg-white text-stone-700 border-stone-200/90 hover:border-[#087F5B]/60 hover:text-[#063D2C]'
                }`}
              >
                <span
                  className={`w-4 h-4 rounded-full text-[10px] flex items-center justify-center shrink-0 ${
                    isTopicSelected
                      ? 'bg-white/20 text-white'
                      : 'bg-[#E9F7EE] text-[#087F5B]'
                  }`}
                >
                  {index + 1}
                </span>
                <span>{topic.label}</span>
              </button>
            )
          })}
        </div>

        {/* Sample Prompt Preview (Framed strictly as a question suggestion, not published technical advice) */}
        <p
          id="quick-view-sample-prompt"
          className="text-xs text-stone-600 bg-white/85 border border-[#CBEAD5]/80 rounded-xl px-3.5 py-2.5"
        >
          {aiContract.suggestedPrompt}
        </p>
      </div>

      {/* 3. Bottom Action Row: "Hỏi AI về cây [Tên cây]" + Optional Published Profile Link + Coming Soon Status */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-1">
        <div className="flex items-center flex-wrap gap-2.5">
          <button
            id="ask-ai-crop-btn"
            type="button"
            data-crop-slug={aiContract.cropSlug}
            data-crop-name={aiContract.cropName}
            data-selected-topic={aiContract.selectedTopic}
            data-target-url={aiContract.targetUrl}
            onClick={() => onAskAiClick(aiContract)}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full text-xs sm:text-sm font-semibold text-white bg-[#13794B] hover:bg-[#0E623C] shadow-2xs transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087F5B] focus-visible:ring-offset-2"
          >
            <MessageSquareText className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Hỏi Meka AI về cây {crop.name}</span>
            <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
          </button>

          {isPublished && (
            <Link
              id="view-crop-knowledge-btn"
              to={`/farming-solutions/crops/${crop.slug}`}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full text-xs sm:text-sm font-semibold text-[#087F5B] bg-white hover:bg-[#E9F7EE] border border-[#087F5B]/50 shadow-2xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087F5B]"
            >
              <span>Xem hướng dẫn</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          )}

          <Link
            id="open-crop-tools-btn"
            to={`/farming-tools?tool=condition&crop=${encodeURIComponent(crop.slug)}`}
            className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full text-xs sm:text-sm font-semibold text-[#063D2C] bg-white hover:bg-[#E9F7EE] border border-[#CFE7D7] shadow-2xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087F5B]"
          >
            <Sprout className="w-4 h-4 text-[#087F5B] shrink-0" aria-hidden="true" />
            <span>Mở Công cụ nông vụ</span>
            <ArrowRight className="w-3.5 h-3.5 text-[#087F5B] shrink-0" aria-hidden="true" />
          </Link>
        </div>

        {showAiComingSoonNotice && (
          <div
            id="quick-view-ai-coming-soon-notice"
            role="status"
            aria-live="polite"
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold text-amber-950 bg-amber-50/95 border border-amber-300 shadow-2xs"
          >
            <Bot className="w-4 h-4 text-amber-700 shrink-0" aria-hidden="true" />
            <span>
              Meka AI sắp ra mắt • Đã chọn:{' '}
              <strong>
                {aiContract.cropName} ({aiContract.topicLabel})
              </strong>
            </span>
          </div>
        )}
      </div>
    </div>
  )
}

export default CropQuickViewPanel

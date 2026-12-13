import type { RefObject } from 'react'
import { ArrowRight, Sparkles } from 'lucide-react'
import {
  buildCleanFarmingAiPrompt,
  type MergedCropCatalogEntry,
} from '../../../data/farming/cropCatalog'
import { useMekaAiChat } from '../../meka-ai/MekaAiChatContext'
import type { CropCategoryKey } from '../types'

export interface FarmingAiAssistantSectionProps {
  selectedCrop?: MergedCropCatalogEntry | null
  onTransferToLibrarySearch?: (
    keyword: string,
    category?: CropCategoryKey | 'all'
  ) => void
  questionInputRef?: RefObject<HTMLTextAreaElement | null>
}

/**
 * Meka AI Banner (Left column of 2-column row on /farming-solutions)
 * - Keeps Meka AI robot mascot while opening the Floating Widget directly with crop context
 */
export function FarmingAiAssistantSection({
  selectedCrop = null,
}: FarmingAiAssistantSectionProps) {
  const { openChatWithPrompt } = useMekaAiChat()

  const handleOpenMekaAi = () => {
    if (selectedCrop) {
      openChatWithPrompt({
        cropSlug: selectedCrop.slug,
        cropName: selectedCrop.name,
        prompt: buildCleanFarmingAiPrompt(selectedCrop.name, 'planting_care'),
      })
      return
    }
    openChatWithPrompt({
      prompt: 'Tôi cần tư vấn kỹ thuật canh tác, đất và nước tưới cho cây trồng Nam Bộ.',
    })
  }

  return (
    <section
      id="farming-ai-assistant"
      aria-labelledby="ai-assistant-heading"
      className="h-full min-h-[168px] rounded-2xl border border-[#CBEAD5] bg-gradient-to-r from-[#E1F4E7] via-[#EAF8EF] to-[#DDF2E4] p-5 sm:p-6 shadow-[0_1px_4px_rgba(15,23,42,0.03)] flex items-center gap-4 sm:gap-6"
    >
      {/* Left: Prominent Meka AI Mascot (Preserved) */}
      <div className="w-20 h-20 sm:w-28 sm:h-28 shrink-0 flex items-center justify-center">
        <img
          src="/images/farming/ai-mascot-left.webp"
          alt="Linh vật Meka AI canh tác MEKAGREEN"
          className="h-full w-full object-contain drop-shadow-xs"
          loading="lazy"
        />
      </div>

      {/* Right: Title, Clear Farmer Question, and 44px Pill CTA */}
      <div className="flex-1 flex flex-col justify-between gap-3.5 min-w-0">
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5">
            <h2
              id="ai-assistant-heading"
              className="font-heading font-extrabold text-lg sm:text-xl text-[#063D2C] tracking-tight"
            >
              Meka AI
            </h2>
            <Sparkles
              className="w-4 h-4 sm:w-5 sm:h-5 text-amber-400 fill-amber-400 shrink-0"
              aria-hidden="true"
            />
          </div>
          <p className="text-sm text-stone-700 leading-relaxed">
            {selectedCrop
              ? `Hỏi đáp nhanh về đất, nước tưới, sâu bệnh và kỹ thuật cho ${selectedCrop.name}.`
              : 'Hỏi đáp kỹ thuật canh tác, sâu bệnh và dinh dưỡng theo từng loại cây Nam Bộ.'}
          </p>
        </div>

        <div>
          <button
            id="open-ai-page-btn"
            type="button"
            onClick={handleOpenMekaAi}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 sm:px-5 py-2.5 rounded-full text-xs sm:text-sm font-semibold text-white bg-[#13794B] hover:bg-[#0E623C] shadow-xs whitespace-nowrap transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087F5B] focus-visible:ring-offset-2"
          >
            <span>{selectedCrop ? `Hỏi về ${selectedCrop.name}` : 'Hỏi Meka AI'}</span>
            <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
          </button>
        </div>
      </div>
    </section>
  )
}

export default FarmingAiAssistantSection

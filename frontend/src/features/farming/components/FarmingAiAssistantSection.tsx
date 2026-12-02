import type { RefObject } from 'react'
import { ArrowRight, Sparkles } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { CropCategoryKey } from '../types'

export interface FarmingAiAssistantSectionProps {
  onTransferToLibrarySearch?: (
    keyword: string,
    category?: CropCategoryKey | 'all'
  ) => void
  questionInputRef?: RefObject<HTMLTextAreaElement | null>
}

/**
 * Section 3A: Meka AI Horizontal Banner (Left column of 2-column row, matching Reference Image)
 * - Soft mint surface (#E3F5EA -> #EAF8EF)
 * - Large Meka AI robot mascot on left
 * - Right: "Meka AI ✨", "Hỏi đáp kỹ thuật canh tác, sâu bệnh, dinh dưỡng.", and green pill button "Hỏi Meka AI ->"
 */
export function FarmingAiAssistantSection(
  _props: FarmingAiAssistantSectionProps
) {
  return (
    <section
      id="farming-ai-assistant"
      aria-labelledby="ai-assistant-heading"
      className="h-full min-h-[156px] sm:min-h-[168px] rounded-2xl border border-[#CBEAD5] bg-gradient-to-r from-[#E1F4E7] via-[#EAF8EF] to-[#DDF2E4] px-5 py-5 sm:px-6 sm:py-6 shadow-2xs flex items-center gap-4 sm:gap-6"
    >
      {/* Left: Prominent Meka AI Mascot (Preserved) */}
      <div className="w-24 h-24 sm:w-28 sm:h-28 shrink-0 flex items-center justify-center">
        <img
          src="/images/farming/ai-mascot-left.webp"
          alt="Linh vật Meka AI canh tác MEKAGREEN"
          className="h-full w-full object-contain drop-shadow-xs"
          loading="lazy"
        />
      </div>

      {/* Right: Title, Clear Farmer Question, and 44px Pill CTA */}
      <div className="space-y-3 min-w-0">
        <div className="space-y-1">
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
          <p className="text-sm sm:text-[15px] text-stone-700 leading-snug font-medium">
            Bạn đang gặp vấn đề với cây trồng?
          </p>
        </div>

        <div>
          <Link
            id="open-ai-page-btn"
            to="/farming-solutions/ai"
            className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full text-sm font-semibold text-white bg-[#13794B] hover:bg-[#0E623C] shadow-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087F5B] focus-visible:ring-offset-2"
          >
            <span>Hỏi Meka AI</span>
            <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  )
}

export default FarmingAiAssistantSection

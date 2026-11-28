import { useState } from 'react'
import {
  BookOpen,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Droplets,
  HelpCircle,
  Layers,
  ShieldPlus,
  Sprout,
} from 'lucide-react'

const QUICK_GUIDE_STEPS = [
  { number: 1, label: 'Chọn cây' },
  { number: 2, label: 'Xem thông tin' },
  { number: 3, label: 'Hỏi Meka AI' },
] as const

const KNOWLEDGE_TOPICS = [
  { label: 'Kỹ thuật', icon: Sprout },
  { label: 'Sâu bệnh', icon: ShieldPlus },
  { label: 'Dinh dưỡng', icon: Droplets },
] as const

const WEBSITE_FAQS = [
  {
    question: 'Làm sao tìm cây trồng trong Thư viện?',
    answer:
      'Bạn chọn 1 trong 6 nhóm cây hoặc gõ tên cây (có dấu hoặc không dấu) vào ô tìm kiếm dưới tiêu đề Thư viện.',
  },
  {
    question: 'Cây gắn nhãn “Đang cập nhật” có bấm chọn được không?',
    answer:
      'Có. Toàn bộ 52 cây trồng đều bấm chọn được để mở bảng thông tin nhanh và chọn chủ đề hỏi Meka AI.',
  },
  {
    question: 'Khi cần hỏi về tình trạng cây trồng thì làm thế nào?',
    answer:
      'Bạn bấm vào cây trồng trong Thư viện rồi chọn “Hỏi Meka AI”, hoặc mở trực tiếp trang Meka AI (/farming-solutions/ai).',
  },
] as const

/**
 * Section 5: Ultra-Compact Bottom 3-Column Row matching the Owner's Reference Design
 * - Column 1: Hướng dẫn nhanh (3 bước sử dụng cơ bản: 1 Chọn cây | 2 Xem thông tin | 3 Hỏi Meka AI)
 * - Column 2: Kiến thức canh tác (Tìm hiểu theo chủ đề: Kỹ thuật | Sâu bệnh | Dinh dưỡng)
 * - Column 3: Câu hỏi thường gặp (Các thắc mắc phổ biến — compact expandable card)
 */
export function FarmingGuideAndFaqSection() {
  const [isFaqDrawerOpen, setIsFaqDrawerOpen] = useState(false)
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0)

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch">
        {/* Column 1: Hướng dẫn nhanh */}
        <section
          id="how-to-use-library"
          aria-labelledby="how-to-use-heading"
          className="rounded-2xl border border-stone-200/90 bg-white p-4 sm:p-5 shadow-2xs flex flex-col justify-between gap-3.5"
        >
          <div className="flex items-start gap-2.5">
            <BookOpen
              className="w-5 h-5 text-[#087F5B] shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div>
              <h2
                id="how-to-use-heading"
                className="font-heading font-extrabold text-sm sm:text-base text-[#063D2C] leading-snug"
              >
                Hướng dẫn nhanh
              </h2>
              <p className="text-xs text-stone-500">3 bước sử dụng cơ bản.</p>
            </div>
          </div>

          <ol className="flex items-center flex-wrap gap-2">
            {QUICK_GUIDE_STEPS.map((step) => (
              <li
                key={step.number}
                className="flex-1 min-w-[95px] inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl bg-[#EEF8F2] border border-[#D4EBD9] text-xs font-bold text-[#063D2C]"
              >
                <span className="w-5 h-5 rounded-full bg-[#13794B] text-white text-[11px] flex items-center justify-center shrink-0">
                  {step.number}
                </span>
                <span className="whitespace-nowrap">{step.label}</span>
              </li>
            ))}
          </ol>
        </section>

        {/* Column 2: Kiến thức canh tác */}
        <section
          id="library-knowledge-scope"
          aria-labelledby="library-scope-heading"
          className="rounded-2xl border border-stone-200/90 bg-white p-4 sm:p-5 shadow-2xs flex flex-col justify-between gap-3.5"
        >
          <div className="flex items-start gap-2.5">
            <Layers
              className="w-5 h-5 text-[#087F5B] shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div>
              <h2
                id="library-scope-heading"
                className="font-heading font-extrabold text-sm sm:text-base text-[#063D2C] leading-snug"
              >
                Kiến thức canh tác
              </h2>
              <p className="text-xs text-stone-500">Tìm hiểu theo chủ đề.</p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {KNOWLEDGE_TOPICS.map((topic) => {
              const IconComponent = topic.icon
              return (
                <div
                  key={topic.label}
                  className="flex flex-col items-center justify-center gap-1 py-2 px-2 rounded-xl bg-[#EEF8F2] border border-[#D4EBD9] text-center"
                >
                  <IconComponent
                    className="w-4 h-4 text-[#087F5B]"
                    aria-hidden="true"
                  />
                  <span className="font-heading font-bold text-xs text-[#063D2C]">
                    {topic.label}
                  </span>
                </div>
              )
            })}
          </div>
        </section>

        {/* Column 3: Câu hỏi thường gặp */}
        <section
          id="farming-library-faq"
          aria-labelledby="farming-faq-heading"
          className="rounded-2xl border border-stone-200/90 bg-white p-4 sm:p-5 shadow-2xs flex flex-col justify-center"
        >
          <button
            id="faq-panel-toggle-btn"
            type="button"
            aria-expanded={isFaqDrawerOpen}
            onClick={() => setIsFaqDrawerOpen((prev) => !prev)}
            className="w-full h-full flex items-center justify-between gap-3 text-left cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087F5B] rounded-xl"
          >
            <div className="flex items-start gap-2.5">
              <HelpCircle
                className="w-5 h-5 text-[#087F5B] shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div>
                <h2
                  id="farming-faq-heading"
                  className="font-heading font-extrabold text-sm sm:text-base text-[#063D2C] group-hover:text-[#087F5B] transition-colors leading-snug"
                >
                  Câu hỏi thường gặp
                </h2>
                <p className="text-xs text-stone-500">
                  Các thắc mắc phổ biến.
                </p>
              </div>
            </div>

            <span className="w-8 h-8 rounded-full bg-stone-50 group-hover:bg-[#E9F7EE] flex items-center justify-center transition-colors shrink-0">
              <ChevronRight
                className={`w-4 h-4 text-stone-500 group-hover:text-[#087F5B] transition-transform ${
                  isFaqDrawerOpen ? 'rotate-90 text-[#087F5B]' : ''
                }`}
                aria-hidden="true"
              />
            </span>
          </button>
        </section>
      </div>

      {/* Expandable FAQ Accordion List (when user clicks "Câu hỏi thường gặp") */}
      {isFaqDrawerOpen && (
        <div
          id="faq-expanded-list"
          className="rounded-2xl border border-[#CBEAD5] bg-white p-4 sm:p-5 shadow-2xs space-y-2"
        >
          {WEBSITE_FAQS.map((faq, idx) => {
            const isOpen = openFaqIndex === idx
            return (
              <div
                key={faq.question}
                className="rounded-xl border border-stone-200/90 bg-[#FAFAF8] overflow-hidden"
              >
                <button
                  id={`faq-toggle-btn-${idx}`}
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() =>
                    setOpenFaqIndex((prev) => (prev === idx ? null : idx))
                  }
                  className="w-full flex items-center justify-between gap-2.5 px-4 py-2.5 text-left font-heading font-bold text-xs sm:text-sm text-stone-800 hover:text-[#063D2C] hover:bg-[#F2FAF5] transition-colors cursor-pointer"
                >
                  <span>{faq.question}</span>
                  {isOpen ? (
                    <ChevronUp className="w-4 h-4 text-[#087F5B] shrink-0" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-stone-500 shrink-0" />
                  )}
                </button>
                {isOpen && (
                  <div className="px-4 pb-3 pt-1.5 text-xs sm:text-sm text-stone-600 leading-relaxed border-t border-stone-200/60 bg-white">
                    {faq.answer}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

export default FarmingGuideAndFaqSection

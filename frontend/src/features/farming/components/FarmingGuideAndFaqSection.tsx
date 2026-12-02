import { useState } from 'react'
import {
  ArrowRight,
  ArrowUp,
  BookOpen,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  Layers,
} from 'lucide-react'
import { Link } from 'react-router-dom'

export interface FarmingGuideAndFaqSectionProps {
  onFocusLibrarySearch?: () => void
}

const WEBSITE_FAQS = [
  {
    question: 'Làm sao tìm nhanh cây trồng trong Thư viện?',
    answer:
      'Bạn có thể chọn 1 trong 6 nhóm cây, bấm nút tìm nhanh (Xoài, Sầu riêng, Bưởi) hoặc gõ tên cây có dấu hay không dấu vào ô tìm kiếm. Hệ thống sẽ tìm trên toàn bộ 52 loại cây mà không bị giới hạn bởi nhóm đang chọn.',
  },
  {
    question: 'Khác nhau giữa “Xem hướng dẫn” và “Hỏi Meka AI” là gì?',
    answer:
      'Cây gắn nhãn “Xem hướng dẫn” đã có tài liệu kỹ thuật được kiểm duyệt công bố trên MEKAGREEN. Các cây khác hiển thị “Hỏi Meka AI” để bạn chọn chủ đề và trao đổi câu hỏi tham khảo nhanh cùng trợ lý Meka AI.',
  },
  {
    question: 'Gợi ý từ Meka AI có thay thế kiểm tra thực tế tại vườn không?',
    answer:
      'Không. Nội dung từ Meka AI chỉ mang tính tham khảo kỹ thuật canh tác, không thay thế việc kiểm tra trực tiếp tại vườn hoặc tư vấn từ cán bộ bảo vệ thực vật địa phương.',
  },
] as const

/**
 * Section 5: Balanced 3-Column Bottom Row (80/20 Upgrade — real actions only, zero fake links)
 * - Card 1: Hướng dẫn nhanh -> /guide ("Xem hướng dẫn →")
 * - Card 2: Kiến thức canh tác -> Scroll & focus Library Search ("Tra cứu cây trồng ↑")
 * - Card 3: Câu hỏi thường gặp -> Expand inline FAQ accordion ("Xem giải đáp →")
 */
export function FarmingGuideAndFaqSection({
  onFocusLibrarySearch,
}: FarmingGuideAndFaqSectionProps = {}) {
  const [isFaqDrawerOpen, setIsFaqDrawerOpen] = useState(false)
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0)

  return (
    <div className="space-y-3.5">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
        {/* Card 1: Hướng dẫn nhanh -> /guide */}
        <section
          id="how-to-use-library"
          aria-labelledby="how-to-use-heading"
          className="rounded-2xl border border-stone-200/90 bg-white p-5 shadow-[0_1px_4px_rgba(15,23,42,0.03)] hover:border-[#087F5B]/50 transition-colors duration-150 flex flex-col justify-between gap-4"
        >
          <div className="flex items-start gap-3">
            <span className="w-10 h-10 rounded-xl bg-[#EAF8EF] text-[#087F5B] flex items-center justify-center shrink-0">
              <BookOpen className="w-5 h-5" aria-hidden="true" />
            </span>
            <div className="space-y-1">
              <h2
                id="how-to-use-heading"
                className="font-heading font-bold text-base text-[#063D2C] leading-snug"
              >
                Hướng dẫn nhanh
              </h2>
              <p className="text-sm text-stone-600 leading-relaxed">
                Tìm hiểu cách sử dụng.
              </p>
            </div>
          </div>

          <div>
            <Link
              to="/guide"
              className="min-h-[40px] inline-flex items-center gap-1.5 text-sm font-semibold text-[#087F5B] hover:text-[#063D2C] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087F5B] rounded-lg"
            >
              <span>Xem hướng dẫn</span>
              <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
            </Link>
          </div>
        </section>

        {/* Card 2: Kiến thức canh tác -> Scroll up & focus Library Search */}
        <section
          id="library-knowledge-scope"
          aria-labelledby="library-scope-heading"
          className="rounded-2xl border border-stone-200/90 bg-white p-5 shadow-[0_1px_4px_rgba(15,23,42,0.03)] hover:border-[#087F5B]/50 transition-colors duration-150 flex flex-col justify-between gap-4"
        >
          <div className="flex items-start gap-3">
            <span className="w-10 h-10 rounded-xl bg-[#EAF8EF] text-[#087F5B] flex items-center justify-center shrink-0">
              <Layers className="w-5 h-5" aria-hidden="true" />
            </span>
            <div className="space-y-1">
              <h2
                id="library-scope-heading"
                className="font-heading font-bold text-base text-[#063D2C] leading-snug"
              >
                Kiến thức canh tác
              </h2>
              <p className="text-sm text-stone-600 leading-relaxed">
                Kỹ thuật, sâu bệnh, dinh dưỡng.
              </p>
            </div>
          </div>

          <div>
            <button
              id="focus-library-search-btn"
              type="button"
              onClick={() => onFocusLibrarySearch?.()}
              className="min-h-[40px] inline-flex items-center gap-1.5 text-sm font-semibold text-[#087F5B] hover:text-[#063D2C] transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087F5B] rounded-lg"
            >
              <span>Tra cứu cây trồng</span>
              <ArrowUp className="w-4 h-4 shrink-0" aria-hidden="true" />
            </button>
          </div>
        </section>

        {/* Card 3: Câu hỏi thường gặp -> Toggle FAQ Accordion */}
        <section
          id="farming-library-faq"
          aria-labelledby="farming-faq-heading"
          className={`rounded-2xl border bg-white p-5 shadow-[0_1px_4px_rgba(15,23,42,0.03)] transition-colors duration-150 flex flex-col justify-between gap-4 ${
            isFaqDrawerOpen
              ? 'border-[#087F5B] bg-[#F7FCF9]'
              : 'border-stone-200/90 hover:border-[#087F5B]/50'
          }`}
        >
          <div className="flex items-start gap-3">
            <span className="w-10 h-10 rounded-xl bg-[#EAF8EF] text-[#087F5B] flex items-center justify-center shrink-0">
              <HelpCircle className="w-5 h-5" aria-hidden="true" />
            </span>
            <div className="space-y-1">
              <h2
                id="farming-faq-heading"
                className="font-heading font-bold text-base text-[#063D2C] leading-snug"
              >
                Câu hỏi thường gặp
              </h2>
              <p className="text-sm text-stone-600 leading-relaxed">
                Giải đáp thắc mắc.
              </p>
            </div>
          </div>

          <div>
            <button
              id="faq-panel-toggle-btn"
              type="button"
              aria-expanded={isFaqDrawerOpen}
              onClick={() => setIsFaqDrawerOpen((prev) => !prev)}
              className="min-h-[40px] inline-flex items-center gap-1.5 text-sm font-semibold text-[#087F5B] hover:text-[#063D2C] transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087F5B] rounded-lg"
            >
              <span>{isFaqDrawerOpen ? 'Thu gọn giải đáp' : 'Xem giải đáp'}</span>
              {isFaqDrawerOpen ? (
                <ChevronUp className="w-4 h-4 shrink-0" aria-hidden="true" />
              ) : (
                <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
              )}
            </button>
          </div>
        </section>
      </div>

      {/* Expandable FAQ Accordion List (when user clicks "Xem giải đáp") */}
      {isFaqDrawerOpen && (
        <div
          id="faq-expanded-list"
          className="rounded-2xl border border-[#CBEAD5] bg-white p-4 sm:p-5 shadow-2xs space-y-2.5"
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
                  className="w-full min-h-[48px] flex items-center justify-between gap-3 px-4 py-3 text-left font-heading font-semibold text-sm sm:text-[15px] text-stone-800 hover:text-[#063D2C] hover:bg-[#F2FAF5] transition-colors duration-150 cursor-pointer"
                >
                  <span>{faq.question}</span>
                  {isOpen ? (
                    <ChevronUp className="w-4 h-4 text-[#087F5B] shrink-0" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-stone-500 shrink-0" />
                  )}
                </button>
                {isOpen && (
                  <div className="px-4 pb-3.5 pt-2 text-sm text-stone-600 leading-relaxed border-t border-stone-200/60 bg-white">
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

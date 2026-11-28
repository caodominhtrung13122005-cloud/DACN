import {
  BookOpen,
  ExternalLink,
  Info,
  ShieldCheck,
} from 'lucide-react'
import type { KnowledgeSource, PublicDatasetMetadata } from '../types'

export interface PublicationStatusSectionProps {
  metadata?: PublicDatasetMetadata
  sources: KnowledgeSource[]
  isDatasetEmpty: boolean
}

export function PublicationStatusSection({
  metadata: _metadata,
  sources,
  isDatasetEmpty,
}: PublicationStatusSectionProps) {
  return (
    <section
      id="publication-status"
      aria-labelledby="status-heading"
      className="space-y-4 scroll-mt-28 sm:scroll-mt-32 md:scroll-mt-36"
    >
      {/* Section Header */}
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <Info className="w-5 h-5 text-[#087F5B]" aria-hidden="true" />
          <h2
            id="status-heading"
            className="font-heading font-extrabold text-lg sm:text-xl md:text-2xl text-stone-900 tracking-tight"
          >
            Thông tin nguồn & trạng thái
          </h2>
        </div>
        <p className="text-xs sm:text-sm text-stone-600 leading-relaxed">
          Tiêu chuẩn thẩm định và đối chiếu tài liệu kỹ thuật nông nghiệp.
        </p>
      </div>

      {/* Transparency Card Matching Mockup */}
      <div className="bg-[#F8FAF8] rounded-2xl border border-stone-200/90 p-5 space-y-4 shadow-xs">
        {/* Item 1: Published Content Gate */}
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-emerald-100/80 flex items-center justify-center text-[#087F5B] shrink-0">
            <ShieldCheck className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h3 className="font-heading font-bold text-xs sm:text-sm text-stone-900 leading-snug">
              Nội dung công bố
            </h3>
            <p className="text-xs text-stone-600 mt-1 leading-relaxed">
              Chỉ hiển thị các hồ sơ đã được kiểm duyệt.
            </p>
          </div>
        </div>

        {/* Item 2: Grounded Citations & Sources */}
        <div className="flex items-start gap-3 pt-3 border-t border-stone-200/70">
          <div className="w-9 h-9 rounded-xl bg-emerald-100/80 flex items-center justify-center text-[#087F5B] shrink-0">
            <BookOpen className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h3 className="font-heading font-bold text-xs sm:text-sm text-stone-900 leading-snug">
              Nguồn tham khảo
            </h3>
            <p className="text-xs text-stone-600 mt-1 leading-relaxed">
              Tổng hợp từ tài liệu khuyến nông và nguồn chuyên môn đáng tin cậy.
            </p>
          </div>
        </div>

        {/* Sources List (Only if sources exist in public dataset) */}
        {!isDatasetEmpty && sources.length > 0 && (
          <div className="pt-3 border-t border-stone-200/70 space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
              Tài liệu đã đối chiếu ({sources.length})
            </div>
            <div className="space-y-1.5">
              {sources.map((src) => (
                <div
                  key={src.id}
                  className="p-2.5 bg-white rounded-xl border border-stone-200/80 text-xs space-y-0.5"
                >
                  <div className="font-medium text-stone-900 flex items-start justify-between gap-1.5">
                    <span className="line-clamp-1">{src.title}</span>
                    {src.url && (
                      <a
                        href={src.url}
                        target="_blank"
                        rel="noreferrer noopener"
                        className="text-[#087F5B] hover:text-[#063D2C] shrink-0"
                        aria-label={`Mở liên kết tài liệu ${src.title}`}
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                  <p className="text-[11px] text-stone-500 line-clamp-1">
                    {src.authorOrganization}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  )
}

export default PublicationStatusSection


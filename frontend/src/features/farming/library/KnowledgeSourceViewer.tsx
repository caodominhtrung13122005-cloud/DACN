import { BookOpen, ExternalLink, FileCheck, Shield } from 'lucide-react'
import type { KnowledgeSource } from '../types'

export interface KnowledgeSourceViewerProps {
  sources: KnowledgeSource[]
  className?: string
}

export function KnowledgeSourceViewer({
  sources,
  className = '',
}: KnowledgeSourceViewerProps) {
  if (!sources || sources.length === 0) {
    return (
      <div className="p-6 border border-dashed border-stone-200 rounded-xl bg-stone-50 text-center text-xs text-slate-500">
        Chưa có tài liệu nguồn tham chiếu được liên kết cho hồ sơ này.
      </div>
    )
  }

  return (
    <div className={`space-y-4 ${className}`}>
      {/* Transparency Banner */}
      <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200/80 flex items-start gap-3">
        <Shield className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
        <div className="space-y-1 text-xs text-emerald-950">
          <span className="font-bold block">
            Nguyên tắc minh bạch dữ liệu nông học (Evidence-First Policy)
          </span>
          <p className="leading-relaxed opacity-90">
            MEKAGREEN tuyệt đối không tự phát minh liều lượng thuốc BVTV, hoạt chất hóa học hay khuyến nghị chưa được kiểm chứng. Mọi quy trình canh tác đều được đối chiếu từ tài liệu khuyến nông và viện nghiên cứu chuyên ngành tại Nam Bộ.
          </p>
        </div>
      </div>

      {/* Source Cards List */}
      <div className="space-y-3">
        {sources.map((source) => (
          <div
            key={source.id}
            className="p-5 rounded-2xl border border-stone-200/90 bg-white shadow-xs space-y-3 hover:border-emerald-300 transition-all"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <div className="p-2.5 rounded-xl bg-stone-100 text-stone-700 shrink-0 mt-0.5">
                  <BookOpen className="w-4 h-4 text-emerald-700" aria-hidden="true" />
                </div>
                <div className="space-y-1">
                  <h4 className="font-heading font-semibold text-slate-900 text-sm leading-snug">
                    {source.title}
                  </h4>
                  <div className="text-xs text-slate-500">
                    <span className="font-medium text-slate-700">{source.authorOrganization}</span>
                    {source.publisher && <span> • {source.publisher}</span>}
                  </div>
                </div>
              </div>

              {source.url && (
                <a
                  href={source.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-900 shrink-0 p-1 rounded hover:bg-emerald-50 transition-colors"
                  aria-label={`Xem tài liệu gốc ${source.title}`}
                >
                  <span>Xem nguồn</span>
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-stone-100 text-xs">
              {source.legalDecisionNo && (
                <div className="flex items-center gap-1.5 text-slate-600">
                  <FileCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
                  <span>Quyết định ban hành: <strong className="text-slate-800">{source.legalDecisionNo}</strong></span>
                </div>
              )}
              {source.scope && (
                <div className="text-slate-500">
                  Phạm vi địa lý: <span className="font-medium text-slate-700">{source.scope}</span>
                </div>
              )}
            </div>

            {source.supportedTopics && source.supportedTopics.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <span className="text-[11px] text-slate-400 mr-1">Nội dung hỗ trợ:</span>
                {source.supportedTopics.map((topic, idx) => (
                  <span
                    key={idx}
                    className="px-2 py-0.5 rounded-md bg-stone-100 text-stone-700 text-[11px] font-medium"
                  >
                    {topic}
                  </span>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

export default KnowledgeSourceViewer

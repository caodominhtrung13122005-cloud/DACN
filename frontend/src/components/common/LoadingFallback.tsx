export function PageLoadingFallback() {
  return (
    <div className="min-h-[50vh] flex flex-col items-center justify-center gap-3 p-8" role="status" aria-label="Đang tải dữ liệu">
      <div className="w-8 h-8 rounded-full border-2 border-emerald-600 border-t-transparent animate-spin" aria-hidden="true" />
      <span className="text-xs font-medium text-stone-500">Đang tải nội dung...</span>
    </div>
  )
}

export function LayoutLoadingFallback() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-[#F8F9F5] p-8" role="status" aria-label="Đang tải giao diện">
      <div className="w-8 h-8 rounded-full border-2 border-emerald-600 border-t-transparent animate-spin" aria-hidden="true" />
      <span className="text-xs font-medium text-stone-500">Đang tải MEKAGREEN...</span>
    </div>
  )
}


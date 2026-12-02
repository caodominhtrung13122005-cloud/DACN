import { Link } from 'react-router-dom'
import { ArrowLeft, Home, MapPin, Search } from 'lucide-react'

export function NotFoundPage() {
  return (
    <div className="min-h-[calc(100vh-160px)] bg-[#F8F9F5] flex items-center justify-center px-4 py-16 sm:py-24">
      <div className="max-w-xl w-full text-center">
        {/* Visual Badge */}
        <div className="inline-flex items-center justify-center w-20 h-20 rounded-full bg-emerald-50 text-emerald-700 ring-8 ring-emerald-50/60 mb-6">
          <span className="font-heading font-extrabold text-2xl tracking-tighter">404</span>
        </div>

        {/* Heading */}
        <h1 className="font-heading text-2xl sm:text-3xl font-extrabold text-stone-900 tracking-tight">
          Không tìm thấy trang yêu cầu
        </h1>

        {/* Explanation */}
        <p className="mt-3 text-sm sm:text-base text-stone-600 leading-relaxed max-w-md mx-auto">
          Đường dẫn bạn vừa truy cập không tồn tại, đã được thay đổi hoặc tạm thời chưa khả dụng trong hệ thống MEKAGREEN.
        </p>

        {/* Action Buttons */}
        <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
          <Link
            to="/"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-medium text-sm transition-colors shadow-xs"
          >
            <Home className="w-4 h-4" />
            Về Trang chủ
          </Link>

          <Link
            to="/farming-solutions"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-white hover:bg-stone-50 text-stone-700 font-medium text-sm border border-stone-300 transition-colors shadow-xs"
          >
            <Search className="w-4 h-4 text-stone-500" />
            Giải pháp canh tác
          </Link>

          <Link
            to="/map"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-white hover:bg-stone-50 text-stone-700 font-medium text-sm border border-stone-300 transition-colors shadow-xs"
          >
            <MapPin className="w-4 h-4 text-stone-500" />
            Bản đồ nông nghiệp
          </Link>
        </div>

        {/* Quick Back Helper */}
        <div className="mt-6">
          <button
            type="button"
            onClick={() => window.history.back()}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800 hover:text-emerald-900 hover:underline transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Quay lại trang trước đó
          </button>
        </div>

        <p className="mt-12 text-xs text-stone-400">
          MEKAGREEN • Nền tảng hỗ trợ canh tác &amp; kết nối đầu ra nông sản Nam Bộ
        </p>
      </div>
    </div>
  )
}

export default NotFoundPage

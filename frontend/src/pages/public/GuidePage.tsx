import { useEffect } from 'react'
import { Link, useLocation } from 'react-router-dom'
import {
  ArrowRight,
  BookOpen,
  HelpCircle,
  Lock,
  MapPin,
  ShieldCheck,
  Sprout,
  UserCheck,
} from 'lucide-react'
import { Alert, Badge, Card, CardContent } from '../../components/ui'

export function GuidePage() {
  const { hash } = useLocation()

  useEffect(() => {
    if (!hash) return
    const targetId = hash.replace(/^#/, '')
    const el = document.getElementById(targetId)
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }, [hash])

  const guideItems = [
    {
      title: '1. Đăng ký tài khoản & Hoàn thiện hồ sơ',
      badge: 'Đang hoạt động',
      badgeVariant: 'success' as const,
      icon: UserCheck,
      description:
        'Người dùng chọn đúng vai trò Nhà vườn (Nông hộ / Hợp tác xã) hoặc Đơn vị thu mua khi đăng ký bằng số điện thoại, sau đó cập nhật thông tin liên hệ và địa giới hành chính cấp xã/phường trong cổng cá nhân.',
    },
    {
      title: '2. Khai báo Vùng sản xuất của Nhà vườn',
      badge: 'Đang hoạt động',
      badgeVariant: 'success' as const,
      icon: Sprout,
      description:
        'Sau khi hoàn tất Hồ sơ Nông hộ, nhà vườn truy cập Cổng Nông dân (/farmer/production-areas) để đăng ký tên vườn, diện tích canh tác, tiêu chuẩn áp dụng và tọa độ điểm (nếu có).',
    },
    {
      title: '3. Tra cứu Bản đồ nông nghiệp & Quyền riêng tư GPS',
      badge: 'Bảo mật dữ liệu',
      badgeVariant: 'info' as const,
      icon: MapPin,
      description:
        'Bản đồ công khai chỉ hiển thị số liệu tổng hợp theo cấp tỉnh/thành (8 tỉnh/thành Nam Bộ) từ các tin nguồn cung đã duyệt có sự đồng ý công bố. Tọa độ GPS thực tế của nhà vườn luôn được bảo mật mặc định và không tự động chia sẻ cho tài khoản khác.',
    },
    {
      title: '4. Quản lý Mùa vụ, Kết nối đầu ra & Meka AI',
      badge: 'Đang hoạt động',
      badgeVariant: 'success' as const,
      icon: BookOpen,
      description:
        'Nhà vườn có thể tạo mùa vụ, ghi nhật ký chăm sóc, đăng tin nguồn cung và xác nhận thỏa thuận hai chiều với đơn vị thu mua ngay trong cổng cá nhân. Trợ lý Meka AI hỗ trợ hỏi đáp kỹ thuật cây trồng ở mức tham khảo dựa trên thư viện tài liệu đã thẩm định.',
    },
  ]

  return (
    <div className="bg-[#FAFAF7] min-h-[calc(100vh-80px)] py-8 sm:py-12 text-stone-900">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        {/* Breadcrumb */}
        <nav aria-label="Breadcrumb" className="text-xs text-stone-500 flex items-center gap-1.5">
          <Link to="/" className="hover:text-[#087F5B] transition-colors">
            Trang chủ
          </Link>
          <span>/</span>
          <span className="text-stone-900 font-semibold">Hướng dẫn sử dụng</span>
        </nav>

        {/* Header */}
        <section className="bg-white rounded-3xl border border-stone-200/90 p-6 sm:p-10 shadow-xs space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider text-[#087F5B] bg-[#EAF4EC] border border-emerald-200/80">
            <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Tài liệu Hướng dẫn — MEKAGREEN</span>
          </div>

          <h1 className="font-heading font-extrabold text-2xl sm:text-3xl text-[#063D2C] tracking-tight">
            Hướng dẫn sử dụng nền tảng MEKAGREEN
          </h1>

          <p className="text-sm sm:text-base text-stone-600 leading-relaxed max-w-3xl">
            Trang tổng hợp quy trình bắt đầu dành cho Nhà vườn, Hợp tác xã và Đối tác thu mua trên <strong>MEKAGREEN – Nền tảng kết nối nguồn cung nông sản và quản lý vùng sản xuất tại Nam Bộ</strong>, đối chiếu trung thực theo các chức năng đang hoạt động.
          </p>

          <div className="pt-2 flex flex-wrap items-center gap-3">
            <Link
              to="/register"
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-[#087F5B] hover:bg-[#063D2C] text-white font-semibold text-xs sm:text-sm transition-colors shadow-xs"
            >
              <span>Tạo tài khoản mới</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
            <Link
              to="/login"
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-white hover:bg-stone-50 text-[#063D2C] font-semibold text-xs sm:text-sm border border-stone-300 transition-colors"
            >
              <span>Đăng nhập hệ thống</span>
            </Link>
          </div>
        </section>

        {/* Core Guide Cards */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-5" aria-label="Các bước hướng dẫn cơ bản">
          {guideItems.map((item) => {
            const IconComponent = item.icon
            return (
              <Card key={item.title} className="bg-white border-stone-200/90 h-full">
                <CardContent className="p-6 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="w-10 h-10 rounded-xl bg-[#EAF4EC] text-[#087F5B] border border-emerald-200/70 flex items-center justify-center shrink-0">
                      <IconComponent className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <Badge variant={item.badgeVariant}>{item.badge}</Badge>
                  </div>
                  <h2 className="font-heading font-bold text-base text-stone-900">
                    {item.title}
                  </h2>
                  <p className="text-xs sm:text-sm text-stone-600 leading-relaxed">
                    {item.description}
                  </p>
                </CardContent>
              </Card>
            )
          })}
        </section>

        {/* FAQ Anchor Section */}
        <section id="faq" className="bg-white rounded-3xl border border-stone-200/90 p-6 sm:p-8 space-y-4">
          <div className="flex items-center gap-2 text-[#063D2C]">
            <HelpCircle className="w-5 h-5 text-[#087F5B]" aria-hidden="true" />
            <h2 className="font-heading font-bold text-lg sm:text-xl">Câu hỏi thường gặp</h2>
          </div>

          <div className="space-y-3 text-xs sm:text-sm text-stone-600 leading-relaxed">
            <div className="p-4 rounded-2xl bg-stone-50 border border-stone-200/70">
              <strong className="text-stone-900 block mb-1">
                Khách chưa đăng nhập có xem được thông tin gì?
              </strong>
              Khách vãng lai có thể xem thông tin giới thiệu, thư viện giải pháp canh tác, chào hỏi tìm hiểu Meka AI, bản đồ nông nghiệp tổng hợp cấp tỉnh/thành và tài liệu hướng dẫn công khai; đăng nhập tài khoản MEKAGREEN để sử dụng tư vấn kỹ thuật canh tác chuyên sâu và nhận diện sâu bệnh bằng hình ảnh.
            </div>
            <div className="p-4 rounded-2xl bg-stone-50 border border-stone-200/70">
              <strong className="text-stone-900 block mb-1">
                Dữ liệu vùng trồng của nông hộ có bị lộ tọa độ chính xác không?
              </strong>
              Không. Tọa độ GPS gốc của vùng sản xuất được bảo vệ mặc định; việc đăng nhập tài khoản khác không cấp quyền truy cập vào dữ liệu riêng hoặc vị trí chính xác của nhà vườn.
            </div>
          </div>
        </section>

        {/* Terms Anchor Section */}
        <section id="dieu-khoan" className="scroll-mt-24 space-y-4">
          <Alert variant="info" title="Điều khoản sử dụng nền tảng MEKAGREEN">
            <div className="space-y-1.5 text-xs leading-relaxed">
              <p className="flex items-start gap-1.5">
                <ShieldCheck className="w-4 h-4 text-[#087F5B] shrink-0 mt-0.5" aria-hidden="true" />
                <span>Người dùng chịu trách nhiệm về tính trung thực của thông tin hồ sơ vùng trồng, mùa vụ, tin nguồn cung và hồ sơ đơn vị thu mua khi tự kê khai trên nền tảng.</span>
              </p>
              <p className="flex items-start gap-1.5">
                <Lock className="w-4 h-4 text-[#087F5B] shrink-0 mt-0.5" aria-hidden="true" />
                <span>MEKAGREEN là công cụ quản lý canh tác và kết nối đầu ra nông sản, không thay thế cơ quan chứng nhận pháp lý và không trực tiếp thu hộ hay giữ tiền thanh toán.</span>
              </p>
            </div>
          </Alert>
        </section>

        {/* Privacy Policy Anchor Section */}
        <section id="bao-mat" className="scroll-mt-24 space-y-4">
          <div className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-6 space-y-3">
            <div className="flex items-center gap-2">
              <Lock className="w-5 h-5 text-[#087F5B]" aria-hidden="true" />
              <h2 className="font-heading text-lg font-bold text-stone-900">
                Chính sách bảo mật &amp; Quyền riêng tư dữ liệu
              </h2>
            </div>
            <ul className="space-y-2 text-xs sm:text-sm text-stone-600 leading-relaxed list-disc pl-5">
              <li>
                <strong className="text-stone-900">Bảo vệ tọa độ GPS vùng trồng:</strong> Tọa độ chính xác của khu vườn được giữ riêng tư mặc định, không công khai trực tiếp trên bản đồ hay chia sẻ cho tài khoản khác.
              </li>
              <li>
                <strong className="text-stone-900">Bản đồ công khai chỉ hiển thị số liệu tổng hợp:</strong> Dữ liệu trên Bản đồ nông nghiệp chỉ tổng hợp theo cấp tỉnh/thành từ các tin nguồn cung đã được kiểm duyệt và có sự đồng ý công bố của nhà vườn.
              </li>
              <li>
                <strong className="text-stone-900">Chia sẻ thông tin liên hệ có kiểm soát:</strong> Số điện thoại, Zalo hoặc email cá nhân của nhà vườn và thương nhân chỉ được mở sau khi cả hai bên xác nhận thỏa thuận thu mua, và hệ thống có lưu nhật ký truy cập liên hệ.
              </li>
              <li>
                <strong className="text-stone-900">An toàn tài khoản:</strong> Mật khẩu được mã hóa một chiều trên máy chủ; người dùng có thể chủ động đổi mật khẩu bất cứ lúc nào trong menu tài khoản tại cổng của mình.
              </li>
            </ul>
          </div>
        </section>
      </div>
    </div>
  )
}

export default GuidePage


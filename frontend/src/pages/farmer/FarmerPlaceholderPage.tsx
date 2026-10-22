import { Link } from 'react-router-dom'
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  FileEdit,
  MapPin,
  Sprout,
  Store,
  User,
} from 'lucide-react'
import { Alert, Badge, Button, Card, CardContent } from '../../components/ui'
import { useAuth } from '../../features/auth'

export function FarmerPlaceholderPage() {
  const { user } = useAuth()
  const isProfileComplete = user?.is_profile_completed

  return (
    <div className="p-4 md:p-8 max-w-5xl mx-auto space-y-6">
      {/* Onboarding Alert Banner if Profile is Incomplete */}
      {!isProfileComplete ? (
        <Alert variant="warning">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="font-bold text-amber-900 flex items-center gap-2">
                <AlertCircle className="w-5 h-5 text-amber-600 shrink-0" />
                Hồ sơ Nông hộ chưa hoàn thiện!
              </div>
              <p className="text-xs text-amber-800 leading-relaxed">
                Vui lòng hoàn tất thông tin nhà vườn, số điện thoại liên hệ và địa giới xã/phường để bắt đầu đăng tin thu hoạch và kết nối thương nhân.
              </p>
            </div>
            <Link to="/farmer/profile" className="shrink-0">
              <Button variant="primary" size="sm" className="bg-amber-600 hover:bg-amber-700 text-white font-semibold">
                Hoàn thiện hồ sơ ngay
                <ArrowRight className="w-3.5 h-3.5 ml-1.5" />
              </Button>
            </Link>
          </div>
        </Alert>
      ) : (
        <Alert variant="success">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-emerald-900 text-xs font-medium">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Hồ sơ nông hộ của bạn đã hoàn tất đầy đủ trên hệ thống MEKAGREEN.</span>
            </div>
            <Link to="/farmer/profile" className="text-xs font-semibold text-emerald-700 hover:underline">
              Xem & chỉnh sửa
            </Link>
          </div>
        </Alert>
      )}

      {/* Welcome & Overview Card */}
      <div className="bg-gradient-to-r from-emerald-800 to-teal-900 rounded-[var(--radius-lg,12px)] p-6 md:p-8 text-white shadow-sm">
        <div className="max-w-2xl space-y-3">
          <div className="inline-flex items-center gap-2 px-3 py-1 bg-white/10 backdrop-blur rounded-full text-xs font-medium text-emerald-100">
            <Sprout className="w-3.5 h-3.5" />
            Cổng Quản Trị Nông Hộ MEKAGREEN
          </div>
          <h1 className="text-2xl md:text-3xl font-extrabold font-heading tracking-tight">
            Xin chào, {user?.full_name || 'Nhà vườn'}!
          </h1>
          <p className="text-emerald-100/90 text-sm leading-relaxed">
            Nền tảng hỗ trợ bạn số hóa quy trình canh tác, kết nối thương nhân thu mua trước mùa thu hoạch 15–30 ngày và minh bạch chuỗi cung ứng nông sản Nam Bộ.
          </p>
        </div>
      </div>

      {/* Action Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <Card>
          <CardContent className="p-6 space-y-3">
            <div className="w-10 h-10 rounded-[var(--radius-md,8px)] bg-emerald-50 text-emerald-700 flex items-center justify-center font-bold">
              <User className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <div className="font-bold text-sm text-[var(--color-text-primary)] flex items-center justify-between">
                <span>Hồ sơ Nông hộ</span>
                <Badge variant={isProfileComplete ? 'success' : 'warning'}>
                  {isProfileComplete ? 'Hoàn thành' : 'Chưa xong'}
                </Badge>
              </div>
              <p className="text-xs text-[var(--color-text-muted)]">
                Quản lý tên nhà vườn, người đại diện, số Zalo và địa bàn xã trực thuộc.
              </p>
            </div>
            <Link to="/farmer/profile" className="block pt-2">
              <Button variant="secondary" size="sm" className="w-full justify-center text-xs">
                <FileEdit className="w-3.5 h-3.5 mr-1.5" />
                {isProfileComplete ? 'Cập nhật hồ sơ' : 'Điền hồ sơ ngay'}
              </Button>
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6 space-y-3 opacity-90">
            <div className="w-10 h-10 rounded-[var(--radius-md,8px)] bg-slate-100 text-slate-700 flex items-center justify-center font-bold">
              <MapPin className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <div className="font-bold text-sm text-[var(--color-text-primary)] flex items-center justify-between">
                <span>Vùng sản xuất & Vườn</span>
                <span className="text-[10px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded font-mono">
                  Phase S2
                </span>
              </div>
              <p className="text-xs text-[var(--color-text-muted)]">
                Đăng ký tọa độ vườn trồng, hồ sơ chứng nhận VietGAP / GlobalGAP.
              </p>
            </div>
            <div className="pt-2">
              <Button variant="ghost" size="sm" disabled className="w-full justify-center text-xs text-slate-400">
                Sắp ra mắt
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6 space-y-3">
            <div className="w-10 h-10 rounded-[var(--radius-md,8px)] bg-emerald-50 text-emerald-700 flex items-center justify-center font-bold">
              <Store className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <div className="font-bold text-sm text-[var(--color-text-primary)]">
                Chợ Nông sản Nam Bộ
              </div>
              <p className="text-xs text-[var(--color-text-muted)]">
                Khảo sát thị trường, xem nguồn cung và mức giá tham khảo tại các địa phương.
              </p>
            </div>
            <Link to="/marketplace" className="block pt-2">
              <Button variant="secondary" size="sm" className="w-full justify-center text-xs">
                Xem Chợ nguồn cung
                <ArrowRight className="w-3.5 h-3.5 ml-1.5" />
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

export default FarmerPlaceholderPage

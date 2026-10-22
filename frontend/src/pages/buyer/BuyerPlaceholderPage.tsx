import { Link } from 'react-router-dom'
import {
  AlertCircle,
  ArrowRight,
  Building2,
  CheckCircle2,
  FileEdit,
  Handshake,
  Store,
} from 'lucide-react'
import { Alert, Badge, Button, Card, CardContent } from '../../components/ui'
import { useAuth } from '../../features/auth'

export function BuyerPlaceholderPage() {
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
                Hồ sơ Thương nhân chưa hoàn thiện!
              </div>
              <p className="text-xs text-amber-800 leading-relaxed">
                Vui lòng cập nhật tên đơn vị thu mua, loại hình kinh doanh và địa chỉ trụ sở để mở khóa đầy đủ quyền gửi đề xuất và liên hệ nhà vườn.
              </p>
            </div>
            <Link to="/buyer/profile" className="shrink-0">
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
              <span>Hồ sơ thương nhân của bạn đã được xác thực hoàn tất trên hệ thống MEKAGREEN.</span>
            </div>
            <Link to="/buyer/profile" className="text-xs font-semibold text-emerald-700 hover:underline">
              Xem & chỉnh sửa
            </Link>
          </div>
        </Alert>
      )}

      {/* Welcome & Overview Card */}
      <div className="bg-gradient-to-r from-teal-800 to-slate-900 rounded-[var(--radius-lg,12px)] p-6 md:p-8 text-white shadow-sm">
        <div className="max-w-2xl space-y-3">
          <div className="inline-flex items-center gap-2 px-3 py-1 bg-white/10 backdrop-blur rounded-full text-xs font-medium text-teal-100">
            <Building2 className="w-3.5 h-3.5" />
            Cổng Thương Nhân & Đơn Vị Thu Mua MEKAGREEN
          </div>
          <h1 className="text-2xl md:text-3xl font-extrabold font-heading tracking-tight">
            Xin chào, {user?.full_name || 'Đối tác thu mua'}!
          </h1>
          <p className="text-teal-100/90 text-sm leading-relaxed">
            Tìm kiếm nguồn cung nông sản chất lượng cao tại Đồng bằng sông Cửu Long, gửi đề xuất thu mua trước thu hoạch và theo dõi nhật ký vùng trồng minh bạch.
          </p>
        </div>
      </div>

      {/* Action Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <Card>
          <CardContent className="p-6 space-y-3">
            <div className="w-10 h-10 rounded-[var(--radius-md,8px)] bg-teal-50 text-teal-700 flex items-center justify-center font-bold">
              <Building2 className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <div className="font-bold text-sm text-[var(--color-text-primary)] flex items-center justify-between">
                <span>Hồ sơ Thương nhân</span>
                <Badge variant={isProfileComplete ? 'success' : 'warning'}>
                  {isProfileComplete ? 'Hoàn thành' : 'Chưa xong'}
                </Badge>
              </div>
              <p className="text-xs text-[var(--color-text-muted)]">
                Quản lý tên công ty, loại hình thu mua, mã số thuế và thông tin kho bãi.
              </p>
            </div>
            <Link to="/buyer/profile" className="block pt-2">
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
              <Handshake className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <div className="font-bold text-sm text-[var(--color-text-primary)] flex items-center justify-between">
                <span>Đề xuất & Thỏa thuận</span>
                <span className="text-[10px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded font-mono">
                  Phase S2
                </span>
              </div>
              <p className="text-xs text-[var(--color-text-muted)]">
                Quản lý các đề xuất thu mua (Purchase Proposals) và thỏa thuận với nhà vườn.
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
                Chợ Nguồn Cung Nông Sản
              </div>
              <p className="text-xs text-[var(--color-text-muted)]">
                Khám phá các lô sầu riêng, xoài cát, vú sữa sắp thu hoạch tại các tỉnh Nam Bộ.
              </p>
            </div>
            <Link to="/marketplace" className="block pt-2">
              <Button variant="secondary" size="sm" className="w-full justify-center text-xs">
                Duyệt nguồn cung
                <ArrowRight className="w-3.5 h-3.5 ml-1.5" />
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

export default BuyerPlaceholderPage

import { useState, type FormEvent } from 'react'
import { Eye, EyeOff, KeyRound } from 'lucide-react'
import { Alert, Button, Input, Modal } from '../ui'
import { authService } from '../../services/api/authService'
import { parseApiValidationError } from '../../utils/apiError'

interface ChangePasswordModalProps {
  isOpen: boolean
  onClose: () => void
}

export function ChangePasswordModal({ isOpen, onClose }: ChangePasswordModalProps) {
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')

  const [showCurrent, setShowCurrent] = useState(false)
  const [showNew, setShowNew] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const resetState = () => {
    setCurrentPassword('')
    setNewPassword('')
    setConfirmPassword('')
    setShowCurrent(false)
    setShowNew(false)
    setShowConfirm(false)
    setFieldErrors({})
    setSubmitError(null)
    setSuccessMessage(null)
  }

  const handleClose = () => {
    if (submitting) return
    resetState()
    onClose()
  }

  const clearFieldError = (key: string) => {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev
      const next = { ...prev }
      delete next[key]
      return next
    })
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (submitting) return

    const errors: Record<string, string> = {}
    if (!currentPassword) {
      errors.current_password = 'Vui lòng nhập mật khẩu hiện tại.'
    }
    if (!newPassword) {
      errors.password = 'Vui lòng nhập mật khẩu mới.'
    } else if (newPassword.length < 8) {
      errors.password = 'Mật khẩu mới phải có ít nhất 8 ký tự.'
    } else if (newPassword.length > 128) {
      errors.password = 'Mật khẩu mới tối đa 128 ký tự.'
    } else if (currentPassword && newPassword === currentPassword) {
      errors.password = 'Mật khẩu mới phải khác mật khẩu hiện tại.'
    }
    if (!confirmPassword) {
      errors.password_confirmation = 'Vui lòng nhập lại mật khẩu mới.'
    } else if (newPassword && confirmPassword !== newPassword) {
      errors.password_confirmation = 'Xác nhận mật khẩu mới không khớp.'
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors)
      setSubmitError(null)
      setSuccessMessage(null)
      return
    }

    setSubmitting(true)
    setFieldErrors({})
    setSubmitError(null)
    setSuccessMessage(null)

    try {
      const res = await authService.changePassword({
        current_password: currentPassword,
        password: newPassword,
        password_confirmation: confirmPassword,
      })
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      setSuccessMessage(
        res.message || 'Đổi mật khẩu thành công. Vui lòng sử dụng mật khẩu mới cho lần đăng nhập tiếp theo.',
      )
    } catch (err) {
      const parsed = parseApiValidationError(
        err,
        'Không thể đổi mật khẩu lúc này. Vui lòng kiểm tra thông tin và thử lại.',
      )
      setFieldErrors(parsed.fieldErrors)
      setSubmitError(Object.keys(parsed.fieldErrors).length > 0 ? null : parsed.message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title="Đổi mật khẩu tài khoản"
      size="sm"
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {successMessage && (
          <Alert variant="success" title="Cập nhật thành công">
            {successMessage}
          </Alert>
        )}

        {submitError && (
          <Alert variant="error" title="Không thể đổi mật khẩu">
            {submitError}
          </Alert>
        )}

        <div className="space-y-3">
          <div className="relative">
            <Input
              id="change-password-current-input"
              label="Mật khẩu hiện tại"
              type={showCurrent ? 'text' : 'password'}
              autoComplete="current-password"
              required
              value={currentPassword}
              onChange={(e) => {
                setCurrentPassword(e.target.value)
                clearFieldError('current_password')
              }}
              error={fieldErrors.current_password}
              disabled={submitting}
              className="pr-10"
            />
            <button
              type="button"
              onClick={() => setShowCurrent((v) => !v)}
              aria-label={showCurrent ? 'Ẩn mật khẩu hiện tại' : 'Hiện mật khẩu hiện tại'}
              className="absolute right-2.5 top-[34px] text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
            >
              {showCurrent ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>

          <div className="relative">
            <Input
              id="change-password-new-input"
              label="Mật khẩu mới (tối thiểu 8 ký tự)"
              type={showNew ? 'text' : 'password'}
              autoComplete="new-password"
              required
              value={newPassword}
              onChange={(e) => {
                setNewPassword(e.target.value)
                clearFieldError('password')
              }}
              error={fieldErrors.password}
              disabled={submitting}
              className="pr-10"
            />
            <button
              type="button"
              onClick={() => setShowNew((v) => !v)}
              aria-label={showNew ? 'Ẩn mật khẩu mới' : 'Hiện mật khẩu mới'}
              className="absolute right-2.5 top-[34px] text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
            >
              {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>

          <div className="relative">
            <Input
              id="change-password-confirm-input"
              label="Nhập lại mật khẩu mới"
              type={showConfirm ? 'text' : 'password'}
              autoComplete="new-password"
              required
              value={confirmPassword}
              onChange={(e) => {
                setConfirmPassword(e.target.value)
                clearFieldError('password_confirmation')
              }}
              error={fieldErrors.password_confirmation}
              disabled={submitting}
              className="pr-10"
            />
            <button
              type="button"
              onClick={() => setShowConfirm((v) => !v)}
              aria-label={showConfirm ? 'Ẩn xác nhận mật khẩu' : 'Hiện xác nhận mật khẩu'}
              className="absolute right-2.5 top-[34px] text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
            >
              {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <p className="text-xs text-[var(--color-text-muted)] leading-relaxed">
          Phiên làm việc hiện tại của bạn vẫn được giữ nguyên sau khi đổi mật khẩu.
        </p>

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--color-border-subtle)]">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={handleClose}
            disabled={submitting}
          >
            {successMessage ? 'Đóng' : 'Hủy'}
          </Button>
          <Button
            id="change-password-submit-btn"
            type="submit"
            variant="primary"
            size="sm"
            disabled={submitting}
            icon={<KeyRound className="w-3.5 h-3.5" />}
          >
            {submitting ? 'Đang cập nhật...' : 'Lưu mật khẩu mới'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}

export default ChangePasswordModal

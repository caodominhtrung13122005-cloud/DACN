import { forwardRef, type ReactNode } from 'react'
import { AlertCircle, ChevronDown, Loader2 } from 'lucide-react'
import type {
  FormFieldProps,
  WorkspaceButtonProps,
  WorkspaceInputProps,
  WorkspaceSelectProps,
  WorkspaceTextareaProps,
} from './types'

// ============================================================================
// 1. FormField Wrapper
// ============================================================================

export function FormField({
  id,
  label,
  required = false,
  helperText,
  error,
  className = '',
  children,
}: FormFieldProps) {
  const errorId = `${id}-error`
  const helperId = `${id}-helper`

  return (
    <div className={`w-full space-y-1.5 ${className}`}>
      {label && (
        <label
          htmlFor={id}
          className="block text-xs sm:text-sm font-medium text-slate-700"
        >
          {label}
          {required && (
            <span className="text-red-600 ml-1 font-semibold" aria-hidden="true">
              *
            </span>
          )}
        </label>
      )}

      {children}

      {error ? (
        <p
          id={errorId}
          role="alert"
          className="text-xs text-red-600 font-medium flex items-center gap-1 mt-1"
        >
          <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      ) : helperText ? (
        <p id={helperId} className="text-xs text-slate-500 mt-1">
          {helperText}
        </p>
      ) : null}
    </div>
  )
}

// ============================================================================
// 2. WorkspaceInput
// ============================================================================

export const WorkspaceInput = forwardRef<HTMLInputElement, WorkspaceInputProps>(
  ({ icon, suffix, error, className = '', disabled, id, ...props }, ref) => {
    return (
      <div className="relative w-full">
        {icon && (
          <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400">
            {icon}
          </div>
        )}
        <input
          ref={ref}
          id={id}
          disabled={disabled}
          className={`w-full rounded-lg bg-white text-slate-900 placeholder:text-slate-400 transition-colors text-sm min-h-[44px] md:min-h-[40px] ${
            icon ? 'pl-10' : 'pl-3.5'
          } ${suffix ? 'pr-10' : 'pr-3.5'} py-2 ${
            error
              ? 'border-2 border-red-500 focus:border-red-600 focus:outline-none focus:ring-2 focus:ring-red-100'
              : 'border border-slate-300 focus:border-2 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100'
          } disabled:bg-slate-100 disabled:border-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed ${className}`}
          {...props}
        />
        {suffix && (
          <div className="absolute inset-y-0 right-0 flex items-center pr-3.5 text-slate-400">
            {suffix}
          </div>
        )}
      </div>
    )
  }
)
WorkspaceInput.displayName = 'WorkspaceInput'

// ============================================================================
// 3. WorkspaceSelect
// ============================================================================

export const WorkspaceSelect = forwardRef<HTMLSelectElement, WorkspaceSelectProps>(
  ({ options, error, placeholder, className = '', disabled, id, ...props }, ref) => {
    return (
      <div className="relative w-full">
        <select
          ref={ref}
          id={id}
          disabled={disabled}
          className={`w-full rounded-lg bg-white text-slate-900 transition-colors text-sm min-h-[44px] md:min-h-[40px] pl-3.5 pr-10 py-2 appearance-none cursor-pointer ${
            error
              ? 'border-2 border-red-500 focus:border-red-600 focus:outline-none focus:ring-2 focus:ring-red-100'
              : 'border border-slate-300 focus:border-2 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100'
          } disabled:bg-slate-100 disabled:border-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed ${className}`}
          {...props}
        >
          {placeholder && (
            <option value="" disabled>
              {placeholder}
            </option>
          )}
          {options.map((opt) => (
            <option key={opt.value} value={opt.value} disabled={opt.disabled}>
              {opt.label}
            </option>
          ))}
        </select>
        <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3 text-slate-400">
          <ChevronDown className="w-4 h-4" aria-hidden="true" />
        </div>
      </div>
    )
  }
)
WorkspaceSelect.displayName = 'WorkspaceSelect'

// ============================================================================
// 4. WorkspaceTextarea
// ============================================================================

export const WorkspaceTextarea = forwardRef<
  HTMLTextAreaElement,
  WorkspaceTextareaProps
>(
  (
    { error, maxChars, currentChars, className = '', disabled, id, ...props },
    ref
  ) => {
    return (
      <div className="w-full space-y-1">
        <textarea
          ref={ref}
          id={id}
          disabled={disabled}
          rows={3}
          className={`w-full rounded-lg bg-white text-slate-900 placeholder:text-slate-400 transition-colors text-sm min-h-[96px] p-3 ${
            error
              ? 'border-2 border-red-500 focus:border-red-600 focus:outline-none focus:ring-2 focus:ring-red-100'
              : 'border border-slate-300 focus:border-2 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100'
          } disabled:bg-slate-100 disabled:border-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed ${className}`}
          {...props}
        />
        {maxChars !== undefined && (
          <div className="text-right text-[11px] text-slate-400">
            {currentChars ?? 0} / {maxChars} ký tự
          </div>
        )}
      </div>
    )
  }
)
WorkspaceTextarea.displayName = 'WorkspaceTextarea'

// ============================================================================
// 5. WorkspaceButton
// ============================================================================

const buttonVariantStyles = {
  primary:
    'bg-emerald-700 text-white hover:bg-emerald-800 active:bg-emerald-900 focus-visible:outline-emerald-600 border border-transparent shadow-xs',
  secondary:
    'bg-white text-slate-700 border border-slate-300 hover:bg-slate-50 hover:text-slate-900 active:bg-slate-100 focus-visible:outline-emerald-600 shadow-xs',
  outline:
    'bg-transparent text-emerald-700 border border-emerald-600 hover:bg-emerald-50 active:bg-emerald-100 focus-visible:outline-emerald-600',
  ghost:
    'bg-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-100 active:bg-slate-200 border border-transparent focus-visible:outline-emerald-600',
  destructive:
    'bg-red-50 text-red-700 border border-red-200 hover:bg-red-100 active:bg-red-200 focus-visible:outline-red-600',
}

const buttonSizeStyles = {
  sm: 'h-8 px-3 text-xs gap-1.5 rounded-md min-h-[36px]',
  md: 'h-10 px-4 text-xs sm:text-sm gap-2 rounded-lg min-h-[44px] md:min-h-[40px]',
  lg: 'h-12 px-6 text-sm sm:text-base gap-2.5 rounded-lg min-h-[48px]',
}

export const WorkspaceButton = forwardRef<HTMLButtonElement, WorkspaceButtonProps>(
  (
    {
      variant = 'primary',
      size = 'md',
      loading = false,
      loadingText,
      icon,
      iconPosition = 'left',
      disabled,
      className = '',
      children,
      type = 'button',
      ...props
    },
    ref
  ) => {
    const isDisabled = disabled || loading

    return (
      <button
        ref={ref}
        type={type}
        disabled={isDisabled}
        aria-busy={loading}
        className={`inline-flex items-center justify-center font-medium transition-all cursor-pointer select-none focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-50 ${buttonVariantStyles[variant]} ${buttonSizeStyles[size]} ${className}`}
        {...props}
      >
        {loading && <Loader2 className="w-4 h-4 shrink-0 animate-spin" aria-hidden="true" />}
        {!loading && icon && iconPosition === 'left' && <span className="shrink-0">{icon}</span>}
        <span>{loading && loadingText ? loadingText : children}</span>
        {!loading && icon && iconPosition === 'right' && <span className="shrink-0">{icon}</span>}
      </button>
    )
  }
)
WorkspaceButton.displayName = 'WorkspaceButton'

// ============================================================================
// 6. FormSection
// ============================================================================

export interface FormSectionProps {
  title: ReactNode
  description?: ReactNode
  children: ReactNode
  className?: string
}

export function FormSection({
  title,
  description,
  children,
  className = '',
}: FormSectionProps) {
  return (
    <div className={`p-4 sm:p-5 border border-slate-200/90 rounded-xl bg-white space-y-4 ${className}`}>
      <div className="border-b border-slate-100 pb-3">
        <h3 className="font-heading font-semibold text-slate-900 text-base">
          {title}
        </h3>
        {description && (
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            {description}
          </p>
        )}
      </div>
      <div className="space-y-4">{children}</div>
    </div>
  )
}

// ============================================================================
// 7. FormActions
// ============================================================================

export interface FormActionsProps {
  onCancel?: () => void
  onSubmit?: () => void
  submitLabel?: string
  cancelLabel?: string
  isSubmitting?: boolean
  className?: string
}

export function FormActions({
  onCancel,
  onSubmit,
  submitLabel = 'Lưu thông tin',
  cancelLabel = 'Hủy bỏ',
  isSubmitting = false,
  className = '',
}: FormActionsProps) {
  return (
    <div className={`flex items-center justify-end gap-3 pt-4 border-t border-slate-200 ${className}`}>
      {onCancel && (
        <WorkspaceButton
          variant="secondary"
          size="md"
          onClick={onCancel}
          disabled={isSubmitting}
        >
          {cancelLabel}
        </WorkspaceButton>
      )}
      <WorkspaceButton
        type={onSubmit ? 'button' : 'submit'}
        variant="primary"
        size="md"
        onClick={onSubmit}
        loading={isSubmitting}
        loadingText="Đang lưu..."
      >
        {submitLabel}
      </WorkspaceButton>
    </div>
  )
}


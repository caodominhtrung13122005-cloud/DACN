import { RefreshCw } from 'lucide-react'

export interface PortalRefreshButtonProps {
  onClick: () => void
  loading?: boolean
  label?: string
  className?: string
}

export function PortalRefreshButton({
  onClick,
  loading = false,
  label = 'Làm mới',
  className = '',
}: PortalRefreshButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={loading}
      className={`h-10 px-3.5 rounded-xl border border-[#DFE7E2] bg-white hover:bg-[#F5F7F6] text-[13.5px] font-semibold text-[#172B24] inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${className}`}
    >
      <RefreshCw
        className={`w-4 h-4 text-[#087F5B] shrink-0 ${loading ? 'animate-spin' : ''}`}
        aria-hidden="true"
      />
      <span>{label}</span>
    </button>
  )
}

export default PortalRefreshButton

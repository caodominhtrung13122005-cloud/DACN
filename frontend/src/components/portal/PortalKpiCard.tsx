import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { Skeleton } from '../ui/Skeleton'

export interface PortalKpiCardProps {
  label: string
  value: ReactNode
  sublabel?: ReactNode
  icon?: ReactNode
  tone?: 'default' | 'warning'
  active?: boolean
  loading?: boolean
  to?: string
  onClick?: () => void
  showArrow?: boolean
  className?: string
}

export function PortalKpiCard({
  label,
  value,
  sublabel,
  icon,
  tone = 'default',
  active = false,
  loading = false,
  to,
  onClick,
  showArrow = false,
  className = '',
}: PortalKpiCardProps) {
  const isWarning = tone === 'warning'
  const isInteractive = Boolean(to || onClick)

  const containerClasses = [
    'w-full text-left rounded-xl border p-5 transition-colors flex flex-col justify-between min-h-[126px]',
    isWarning
      ? 'bg-[#FFFDF5] border-[#F6D365]'
      : active
        ? 'bg-white border-[#087F5B] ring-1 ring-[#087F5B]/15'
        : 'bg-white border-[#DFE7E2]',
    isInteractive
      ? isWarning
        ? 'hover:border-[#E2B93B] cursor-pointer'
        : 'hover:border-[#087F5B]/60 cursor-pointer'
      : '',
    className,
  ]
    .filter(Boolean)
    .join(' ')

  const iconBoxClasses = isWarning
    ? 'w-10 h-10 rounded-xl bg-[#FEF3C7] text-[#B45309] inline-flex items-center justify-center shrink-0'
    : 'w-10 h-10 rounded-xl bg-[#E6F3EB] text-[#087F5B] inline-flex items-center justify-center shrink-0'

  const content = (
    <>
      <div className="flex items-start justify-between gap-3">
        <span className="text-[13.5px] font-medium text-[#52645C] leading-snug">{label}</span>
        {icon ? (
          <span className={iconBoxClasses} aria-hidden="true">
            {icon}
          </span>
        ) : showArrow ? (
          <ArrowRight className="w-4 h-4 text-[#52645C]/70 shrink-0 mt-0.5" aria-hidden="true" />
        ) : null}
      </div>

      <div className="mt-2.5">
        {loading ? (
          <Skeleton className="h-8 w-20 rounded-md" />
        ) : (
          <div
            className={`text-[28px] sm:text-[30px] font-bold font-heading leading-none tabular-nums ${
              isWarning ? 'text-[#B45309]' : 'text-[#063D2C]'
            }`}
          >
            {value}
          </div>
        )}
      </div>

      {sublabel !== undefined && (
        <div className="mt-2 text-[12.5px] text-[#52645C] leading-snug">
          {loading ? <Skeleton className="h-4 w-32 rounded" /> : sublabel}
        </div>
      )}
    </>
  )

  if (to) {
    return (
      <Link to={to} className={containerClasses}>
        {content}
      </Link>
    )
  }

  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={containerClasses}>
        {content}
      </button>
    )
  }

  return <div className={containerClasses}>{content}</div>
}

export default PortalKpiCard

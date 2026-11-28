import type { WorkspaceSectionHeaderProps } from './types'

export function WorkspaceSectionHeader({
  icon,
  title,
  description,
  badge,
  count,
  actions,
  divider = false,
  className = '',
}: WorkspaceSectionHeaderProps) {
  return (
    <div className={`space-y-2 ${className}`}>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-start gap-3">
          {icon && (
            <div className="p-2 sm:p-2.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200/60 shrink-0 mt-0.5">
              {icon}
            </div>
          )}
          <div className="space-y-0.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg sm:text-xl font-heading font-semibold text-slate-900 tracking-tight leading-snug">
                {title}
              </h2>
              {count !== undefined && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                  {count}
                </span>
              )}
              {badge}
            </div>
            {description && (
              <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
                {description}
              </p>
            )}
          </div>
        </div>

        {actions && <div className="flex items-center gap-2 shrink-0 self-start sm:self-center">{actions}</div>}
      </div>

      {divider && <div className="pt-2 border-b border-stone-200/70" />}
    </div>
  )
}

export default WorkspaceSectionHeader


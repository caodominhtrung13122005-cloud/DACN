import type { ReactNode } from 'react'

/**
 * MEKAGREEN - Farming Design System Types (TASK UI-R02)
 * High-quality, reusable UI component foundation for Farming Workspace.
 * Regional Invariant: SOUTHERN_VIETNAM_ONLY.
 */

// ============================================================================
// A. Workspace Page Header Types
// ============================================================================

export interface BreadcrumbItem {
  label: string
  href?: string
  current?: boolean
}

export interface WorkspacePageHeaderProps {
  breadcrumbs?: BreadcrumbItem[]
  title: ReactNode
  description?: ReactNode
  regionBadge?: string
  statusBadge?: ReactNode
  primaryAction?: ReactNode
  secondaryActions?: ReactNode
  metadata?: ReactNode
  className?: string
}

// ============================================================================
// B. Workspace Section Header Types
// ============================================================================

export interface WorkspaceSectionHeaderProps {
  icon?: ReactNode
  title: ReactNode
  description?: ReactNode
  badge?: ReactNode
  count?: number | string
  actions?: ReactNode
  divider?: boolean
  className?: string
}

// ============================================================================
// C. Data Toolbar Types
// ============================================================================

export interface SortOption {
  label: string
  value: string
}

export interface FilterChip {
  key: string
  label: string
  onRemove: () => void
}

export interface DataToolbarProps {
  searchQuery?: string
  onSearchChange?: (query: string) => void
  searchPlaceholder?: string
  sortOptions?: SortOption[]
  activeSort?: string
  onSortChange?: (value: string) => void
  activeFilters?: FilterChip[]
  onClearAllFilters?: () => void
  resultCount?: number
  resultLabel?: string
  filterControls?: ReactNode
  actions?: ReactNode
  className?: string
}

// ============================================================================
// D. Responsive Data Table & List Types
// ============================================================================

export interface TableColumn<T> {
  key: string
  header: ReactNode
  render: (item: T, index: number) => ReactNode
  sortable?: boolean
  align?: 'left' | 'center' | 'right'
  width?: string
  hideOnMobile?: boolean
}

export interface ResponsiveDataTableProps<T> {
  data: T[]
  columns: TableColumn<T>[]
  keyExtractor: (item: T) => string
  sortColumn?: string
  sortDirection?: 'asc' | 'desc'
  onSort?: (columnKey: string) => void
  onRowClick?: (item: T) => void
  isLoading?: boolean
  loadingRows?: number
  emptyState?: ReactNode
  mobileCardRender?: (item: T, index: number) => ReactNode
  className?: string
  tableClassName?: string
}

// ============================================================================
// E. Workspace Tabs Types
// ============================================================================

export interface WorkspaceTabItem {
  id: string
  label: string
  icon?: ReactNode
  badge?: string | number
  disabled?: boolean
}

export interface WorkspaceTabsProps {
  tabs: WorkspaceTabItem[]
  activeTab: string
  onTabChange: (tabId: string) => void
  variant?: 'pills' | 'underline' | 'segmented'
  size?: 'sm' | 'md'
  className?: string
}

// ============================================================================
// F. Form Controls Types
// ============================================================================

export interface FormFieldProps {
  id: string
  label?: ReactNode
  required?: boolean
  helperText?: ReactNode
  error?: string
  className?: string
  children: ReactNode
}

export interface WorkspaceInputProps
  extends React.InputHTMLAttributes<HTMLInputElement> {
  icon?: ReactNode
  suffix?: ReactNode
  error?: boolean
}

export interface WorkspaceSelectOption {
  label: string
  value: string
  disabled?: boolean
}

export interface WorkspaceSelectProps
  extends React.SelectHTMLAttributes<HTMLSelectElement> {
  options: WorkspaceSelectOption[]
  error?: boolean
  placeholder?: string
}

export interface WorkspaceTextareaProps
  extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  error?: boolean
  maxChars?: number
  currentChars?: number
}

export interface WorkspaceButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'destructive'
  size?: 'sm' | 'md' | 'lg'
  loading?: boolean
  loadingText?: string
  icon?: ReactNode
  iconPosition?: 'left' | 'right'
}

// ============================================================================
// G. Detail Drawer Types
// ============================================================================

export interface DetailDrawerProps {
  isOpen: boolean
  onClose: () => void
  title: ReactNode
  subtitle?: ReactNode
  badge?: ReactNode
  children: ReactNode
  footer?: ReactNode
  size?: 'sm' | 'md' | 'lg' | 'xl'
  className?: string
}

// ============================================================================
// H. Confirm Dialog Types
// ============================================================================

export interface ConfirmDialogProps {
  isOpen: boolean
  onClose: () => void
  onConfirm: () => void | Promise<void>
  title: ReactNode
  message: ReactNode
  confirmLabel?: string
  cancelLabel?: string
  variant?: 'primary' | 'destructive' | 'warning'
  isLoading?: boolean
  className?: string
}

// ============================================================================
// I. Feedback States Types
// ============================================================================

export interface WorkspaceEmptyStateProps {
  title: ReactNode
  description?: ReactNode
  icon?: ReactNode
  action?: ReactNode
  className?: string
}

export interface WorkspaceLoadingSkeletonProps {
  variant?: 'card' | 'table-rows' | 'detail-panel' | 'kpi'
  count?: number
  className?: string
}

export interface WorkspaceErrorStateProps {
  title?: ReactNode
  message: ReactNode
  onRetry?: () => void
  retryLabel?: string
  technicalError?: string
  className?: string
}

export type StatusType =
  | 'active'
  | 'draft'
  | 'pending'
  | 'warning'
  | 'error'
  | 'info'
  | 'planned'

export interface WorkspaceStatusIndicatorProps {
  status: StatusType
  label: string
  size?: 'sm' | 'md'
  showDot?: boolean
  className?: string
}

export interface WorkspaceInlineNotificationProps {
  variant?: 'info' | 'success' | 'warning' | 'error'
  title?: ReactNode
  message: ReactNode
  onDismiss?: () => void
  action?: ReactNode
  className?: string
}


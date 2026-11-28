import { useState } from 'react'
import {
  BookOpen,
  Calendar,
  CheckCircle2,
  Droplets,
  Eye,
  Layers,
  Leaf,
  MapPin,
  Plus,
  Sparkles,
  Sprout,
  Trash2,
  TrendingUp,
} from 'lucide-react'

import {
  ConfirmDialog,
  DataToolbar,
  DetailDrawer,
  FormActions,
  FormField,
  FormSection,
  ResponsiveDataTable,
  type TableColumn,
  WorkspaceButton,
  WorkspaceEmptyState,
  WorkspaceErrorState,
  WorkspaceInlineNotification,
  WorkspaceInput,
  WorkspaceLoadingSkeleton,
  WorkspacePageHeader,
  WorkspaceSectionHeader,
  WorkspaceSelect,
  WorkspaceStatusIndicator,
  WorkspaceTabs,
  WorkspaceTextarea,
} from '../index'

import {
  CropKnowledgeExplorer,
  CropDetailWorkspace,
  type DetailedCropItem,
} from '../../library'

import {
  SHOWCASE_ACTIVITIES,
  SHOWCASE_DETAILED_CROPS,
  SHOWCASE_GARDENS,
  type ShowcaseGarden,
} from './fixtures'

export function FarmingWorkspaceShowcase() {
  // Top Showcase Screen Switcher: 1 = Knowledge, 2 = Gardens, 3 = Dashboard
  // Supports URL query param (?screen=knowledge|gardens|dashboard) for automated QA and screenshots
  const initialScreen = (() => {
    if (typeof window !== 'undefined') {
      const param = new URLSearchParams(window.location.search).get('screen')
      if (param === 'gardens' || param === 'dashboard') return param
    }
    return 'knowledge'
  })()

  const [activeScreen, setActiveScreen] = useState<'knowledge' | 'gardens' | 'dashboard'>(initialScreen)

  // ==========================================================================
  // SCREEN 1: KNOWLEDGE BROWSER & DETAIL STATE (UI-R03 ADVANCED MODULE)
  // ==========================================================================
  const initialCropSlug = (() => {
    if (typeof window !== 'undefined') {
      return new URLSearchParams(window.location.search).get('crop')
    }
    return null
  })()

  const initialCropMode = (() => {
    if (typeof window !== 'undefined') {
      const p = new URLSearchParams(window.location.search).get('mode')
      if (p === 'empty') return 'empty'
    }
    return 'demo'
  })()

  const [cropsDataMode, setCropsDataMode] = useState<'demo' | 'empty'>(initialCropMode)
  const [cropsLoading, setCropsLoading] = useState(false)
  const [cropsError, setCropsError] = useState<string | null>(null)
  const [activeDetailedCrop, setActiveDetailedCrop] = useState<DetailedCropItem | null>(() => {
    if (initialCropSlug) {
      return SHOWCASE_DETAILED_CROPS.find((c) => c.slug === initialCropSlug) || null
    }
    return null
  })

  // ==========================================================================
  // SCREEN 2: GARDEN MANAGEMENT STATE
  // ==========================================================================
  const initialGardenDrawer = (() => {
    if (typeof window !== 'undefined') {
      const p = new URLSearchParams(window.location.search).get('drawer')
      if (p === 'garden') return SHOWCASE_GARDENS[0]
    }
    return null
  })()

  const initialConfirmDialog = (() => {
    if (typeof window !== 'undefined') {
      const p = new URLSearchParams(window.location.search).get('dialog')
      if (p === 'confirm') return true
    }
    return false
  })()

  const [gardens, setGardens] = useState<ShowcaseGarden[]>(SHOWCASE_GARDENS)
  const [gardenSearch, setGardenSearch] = useState('')
  const [gardenProvince, setGardenProvince] = useState('all')
  const [gardenSort, setGardenSort] = useState('name-asc')
  const [selectedGarden, setSelectedGarden] = useState<ShowcaseGarden | null>(initialGardenDrawer)
  const [isAddGardenOpen, setIsAddGardenOpen] = useState(false)
  const [isConfirmArchiveOpen, setIsConfirmArchiveOpen] = useState(initialConfirmDialog)
  const [gardenToArchive, setGardenToArchive] = useState<ShowcaseGarden | null>(initialConfirmDialog ? SHOWCASE_GARDENS[1] : null)
  const [isArchiving, setIsArchiving] = useState(false)

  // New Garden Form State
  const [newGardenName, setNewGardenName] = useState('')
  const [newGardenProvince, setNewGardenProvince] = useState('Đồng Tháp')
  const [newGardenArea, setNewGardenArea] = useState('')
  const [newGardenCrop, setNewGardenCrop] = useState('Xoài Cát Chu')
  const [newGardenStandard, setNewGardenStandard] = useState<'VietGAP' | 'GlobalGAP' | 'Hữu cơ' | 'Thường'>('VietGAP')
  const [newGardenNotes, setNewGardenNotes] = useState('')
  const [formError, setFormError] = useState('')

  // ==========================================================================
  // SCREEN 3: DASHBOARD STATE
  // ==========================================================================
  const [showSkeleton, setShowSkeleton] = useState(false)
  const [showErrorState, setShowErrorState] = useState(false)
  const [showSalinityAlert, setShowSalinityAlert] = useState(true)

  // ==========================================================================
  // SCREEN 2 FILTER & ACTION LOGIC
  // ==========================================================================
  const filteredGardens = gardens.filter((g) => {
    const matchesProvince = gardenProvince === 'all' || g.province === gardenProvince
    const matchesSearch =
      gardenSearch.trim() === '' ||
      g.name.toLowerCase().includes(gardenSearch.toLowerCase()) ||
      g.code.toLowerCase().includes(gardenSearch.toLowerCase()) ||
      g.mainCrop.toLowerCase().includes(gardenSearch.toLowerCase())
    return matchesProvince && matchesSearch
  }).sort((a, b) => {
    if (gardenSort === 'name-asc') return a.name.localeCompare(b.name, 'vi')
    if (gardenSort === 'area-desc') return b.areaM2 - a.areaM2
    return 0
  })

  const handleCreateGarden = () => {
    if (!newGardenName.trim()) {
      setFormError('Vui lòng nhập tên định danh thửa vườn.')
      return
    }
    const areaNum = parseFloat(newGardenArea)
    if (!newGardenArea || isNaN(areaNum) || areaNum <= 0) {
      setFormError('Vui lòng nhập diện tích hợp lệ (m²).')
      return
    }

    const created: ShowcaseGarden = {
      id: `garden-${Date.now()}`,
      code: `VN-${newGardenProvince.slice(0, 2).toUpperCase()}-NEW`,
      name: `${newGardenName.trim()} [Dữ liệu minh họa]`,
      province: newGardenProvince,
      district: 'Huyện/Thị xã Nam Bộ',
      areaM2: areaNum,
      mainCrop: newGardenCrop,
      standard: newGardenStandard,
      status: 'active',
      statusText: 'Mới thiết lập',
      waterSource: 'Nước ngọt sông rạch tự nhiên',
      soilType: 'Đất phù sa màu mỡ',
      currentStage: 'Chuẩn bị đất & xuống giống',
      createdAt: new Date().toLocaleDateString('vi-VN'),
    }

    setGardens([created, ...gardens])
    setIsAddGardenOpen(false)
    setNewGardenName('')
    setNewGardenArea('')
    setNewGardenNotes('')
    setFormError('')
  }

  const handleArchiveConfirm = () => {
    if (!gardenToArchive) return
    setIsArchiving(true)
    setTimeout(() => {
      setGardens(gardens.filter((g) => g.id !== gardenToArchive.id))
      setIsArchiving(false)
      setIsConfirmArchiveOpen(false)
      setGardenToArchive(null)
    }, 600)
  }

  // ==========================================================================
  // GARDEN TABLE COLUMNS DEFINITION
  // ==========================================================================
  const gardenColumns: TableColumn<ShowcaseGarden>[] = [
    {
      key: 'code',
      header: 'Mã số',
      width: '130px',
      render: (g) => (
        <span className="font-mono text-xs font-semibold text-slate-700 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
          {g.code}
        </span>
      ),
    },
    {
      key: 'name',
      header: 'Tên thửa vườn',
      render: (g) => (
        <div className="space-y-0.5">
          <div className="font-semibold text-slate-900 hover:text-emerald-800 transition-colors">
            {g.name}
          </div>
          <div className="text-xs text-slate-500 flex items-center gap-1">
            <MapPin className="w-3 h-3 text-slate-400" aria-hidden="true" />
            <span>
              {g.district}, {g.province}
            </span>
          </div>
        </div>
      ),
    },
    {
      key: 'area',
      header: 'Diện tích',
      render: (g) => (
        <div className="text-xs">
          <span className="font-semibold text-slate-800">
            {(g.areaM2 / 10000).toFixed(2)} ha
          </span>
          <span className="text-slate-500 ml-1">
            ({(g.areaM2 / 1000).toFixed(1)} công)
          </span>
        </div>
      ),
    },
    {
      key: 'crop',
      header: 'Cây chủ lực',
      render: (g) => (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
          <Leaf className="w-3 h-3 text-emerald-600" aria-hidden="true" />
          <span>{g.mainCrop}</span>
        </span>
      ),
    },
    {
      key: 'standard',
      header: 'Tiêu chuẩn',
      render: (g) => (
        <span className="text-xs font-medium text-slate-700 bg-slate-100 px-2 py-0.5 rounded">
          {g.standard}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Trạng thái',
      render: (g) => (
        <WorkspaceStatusIndicator
          status={g.status === 'warning' ? 'warning' : 'active'}
          label={g.statusText}
          size="sm"
        />
      ),
    },
    {
      key: 'actions',
      header: 'Thao tác',
      align: 'right',
      render: (g) => (
        <div className="flex items-center justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={() => setSelectedGarden(g)}
            aria-label={`Xem hồ sơ ${g.name}`}
            className="p-1.5 text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 rounded-lg transition-colors cursor-pointer"
          >
            <Eye className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => {
              setGardenToArchive(g)
              setIsConfirmArchiveOpen(true)
            }}
            aria-label={`Lưu trữ thửa vườn ${g.name}`}
            className="p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
          >
            <Trash2 className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      ),
    },
  ]

  return (
    <div className="space-y-8 pb-12">
      {/* ==================================================================== */}
      {/* SHOWCASE NOTICE & SCREEN SELECTOR TABS                                */}
      {/* ==================================================================== */}
      <div className="border border-emerald-300 bg-gradient-to-r from-emerald-50 via-teal-50 to-stone-50 rounded-2xl p-4 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-emerald-600 text-white shadow-xs shrink-0 mt-0.5">
              <Sparkles className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-heading font-bold text-emerald-950">
                FARMING WORKSPACE DESIGN SYSTEM SHOWCASE
              </h2>
              <p className="text-xs sm:text-sm text-emerald-800 leading-relaxed mt-0.5">
                Kiểm thử giao diện React + TypeScript cho 5 phân hệ canh tác Nam Bộ (TASK UI-R02). Dữ liệu minh họa hiển thị có gắn nhãn rõ ràng.
              </p>
            </div>
          </div>
          <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-900 border border-emerald-300 self-start sm:self-center shrink-0">
            UI Foundation Preview
          </span>
        </div>

        {/* 3 PREVIEW SCREENS SELECTOR */}
        <div className="pt-2">
          <WorkspaceTabs
            variant="segmented"
            size="md"
            activeTab={activeScreen}
            onTabChange={(tab) => setActiveScreen(tab as typeof activeScreen)}
            tabs={[
              {
                id: 'knowledge',
                label: 'Màn hình 1: Tra cứu kiến thức (Knowledge Browser)',
                icon: <BookOpen className="w-4 h-4" aria-hidden="true" />,
                badge: SHOWCASE_DETAILED_CROPS.length,
              },
              {
                id: 'gardens',
                label: 'Màn hình 2: Quản lý thửa vườn (Garden Management)',
                icon: <Layers className="w-4 h-4" aria-hidden="true" />,
                badge: gardens.length,
              },
              {
                id: 'dashboard',
                label: 'Màn hình 3: Thống kê & Giám sát (Dashboard UI)',
                icon: <TrendingUp className="w-4 h-4" aria-hidden="true" />,
              },
            ]}
          />
        </div>
      </div>

      {/* ==================================================================== */}
      {/* SCREEN 1: KNOWLEDGE BROWSER PREVIEW (UI-R03 ADVANCED MODULE)         */}
      {/* ==================================================================== */}
      {activeScreen === 'knowledge' && (
        <div className="space-y-6">
          {activeDetailedCrop ? (
            <CropDetailWorkspace
              crop={activeDetailedCrop}
              onBack={() => setActiveDetailedCrop(null)}
              isDemoMode={true}
            />
          ) : (
            <div className="space-y-4">
              {/* QA & Reviewer Control Strip */}
              <div className="p-3.5 bg-stone-100/90 rounded-2xl border border-stone-200 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-slate-700">Chế độ kiểm thử QA (UI-R03):</span>
                  <button
                    type="button"
                    onClick={() => {
                      setCropsDataMode('demo')
                      setCropsLoading(false)
                      setCropsError(null)
                    }}
                    className={`px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer ${
                      cropsDataMode === 'demo' && !cropsLoading && !cropsError
                        ? 'bg-emerald-700 text-white shadow-xs'
                        : 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    Dữ liệu minh họa (6 hồ sơ)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCropsDataMode('empty')
                      setCropsLoading(false)
                      setCropsError(null)
                    }}
                    className={`px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer ${
                      cropsDataMode === 'empty' && !cropsLoading && !cropsError
                        ? 'bg-emerald-700 text-white shadow-xs'
                        : 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    Dữ liệu rỗng (Empty State)
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setCropsLoading(!cropsLoading)
                      setCropsError(null)
                    }}
                    className={`px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer ${
                      cropsLoading
                        ? 'bg-emerald-700 text-white'
                        : 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {cropsLoading ? 'Tắt Skeleton' : 'Xem Skeleton Loading'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCropsError(
                        cropsError
                          ? null
                          : 'Mất kết nối cổng dữ liệu Thư viện cây trồng Nam Bộ. Lỗi kết nối dịch vụ (ERR_NETWORK_TIMEOUT).'
                      )
                      setCropsLoading(false)
                    }}
                    className={`px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer ${
                      cropsError
                        ? 'bg-red-700 text-white'
                        : 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {cropsError ? 'Tắt Error State' : 'Xem Error State'}
                  </button>
                </div>
              </div>

              {/* Advanced Crop Knowledge Explorer */}
              <CropKnowledgeExplorer
                crops={cropsDataMode === 'demo' ? SHOWCASE_DETAILED_CROPS : []}
                isLoading={cropsLoading}
                error={cropsError}
                onRetry={() => setCropsError(null)}
                onSelectCrop={(crop) => setActiveDetailedCrop(crop)}
                isDemoMode={true}
              />
            </div>
          )}
        </div>
      )}

      {/* ==================================================================== */}
      {/* SCREEN 2: GARDEN MANAGEMENT PREVIEW                                  */}
      {/* ==================================================================== */}
      {activeScreen === 'gardens' && (
        <div className="space-y-6">
          <WorkspacePageHeader
            breadcrumbs={[
              { label: 'Farming Workspace', href: '#' },
              { label: 'Vườn của tôi', current: true },
            ]}
            title="Quản lý thửa vườn & vùng canh tác"
            description="Định danh tọa độ, diện tích thực tế, cây trồng chủ lực và theo dõi tiêu chuẩn sản xuất (VietGAP/GlobalGAP) cho từng mảnh vườn."
            regionBadge="ĐBSCL & Đông Nam Bộ"
            statusBadge={
              <WorkspaceStatusIndicator
                status="active"
                label="Đang quản trị 4 vườn"
                size="sm"
              />
            }
            primaryAction={
              <WorkspaceButton
                variant="primary"
                size="md"
                icon={<Plus className="w-4 h-4" />}
                onClick={() => setIsAddGardenOpen(true)}
              >
                + Thêm thửa vườn
              </WorkspaceButton>
            }
          />

          {/* Metric Summary Strip */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="p-4 rounded-xl border border-stone-200/90 bg-white shadow-xs">
              <div className="text-xs text-slate-500">Tổng diện tích</div>
              <div className="text-xl sm:text-2xl font-heading font-bold text-slate-900 mt-1">
                {(gardens.reduce((sum, g) => sum + g.areaM2, 0) / 10000).toFixed(2)} ha
              </div>
              <div className="text-[11px] text-emerald-700 mt-0.5">
                {(gardens.reduce((sum, g) => sum + g.areaM2, 0) / 1000).toFixed(1)} công đất Nam Bộ
              </div>
            </div>

            <div className="p-4 rounded-xl border border-stone-200/90 bg-white shadow-xs">
              <div className="text-xs text-slate-500">Số thửa vườn</div>
              <div className="text-xl sm:text-2xl font-heading font-bold text-slate-900 mt-1">
                {gardens.length} thửa
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">4 tỉnh trọng điểm</div>
            </div>

            <div className="p-4 rounded-xl border border-stone-200/90 bg-white shadow-xs">
              <div className="text-xs text-slate-500">Tiêu chuẩn VietGAP</div>
              <div className="text-xl sm:text-2xl font-heading font-bold text-emerald-700 mt-1">
                {gardens.filter((g) => g.standard === 'VietGAP' || g.standard === 'GlobalGAP').length} / {gardens.length}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">Đạt chuẩn thương mại</div>
            </div>

            <div className="p-4 rounded-xl border border-stone-200/90 bg-white shadow-xs">
              <div className="text-xs text-slate-500">Cảnh báo độ mặn</div>
              <div className="text-xl sm:text-2xl font-heading font-bold text-amber-700 mt-1">
                {gardens.filter((g) => g.status === 'warning').length} thửa
              </div>
              <div className="text-[11px] text-amber-700 mt-0.5">Cần đóng cống trữ ngọt</div>
            </div>
          </div>

          {/* Data Toolbar */}
          <DataToolbar
            searchQuery={gardenSearch}
            onSearchChange={setGardenSearch}
            searchPlaceholder="Tìm theo tên vườn, mã số, giống cây..."
            filterControls={
              <div className="relative">
                <select
                  value={gardenProvince}
                  onChange={(e) => setGardenProvince(e.target.value)}
                  aria-label="Lọc theo tỉnh thành"
                  className="rounded-lg bg-white text-slate-700 border border-slate-300 pl-3 pr-8 py-2 text-xs sm:text-sm font-medium focus:border-2 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100 min-h-[42px] cursor-pointer appearance-none"
                >
                  <option value="all">Tất cả tỉnh thành</option>
                  <option value="Đồng Tháp">Đồng Tháp</option>
                  <option value="Bến Tre">Bến Tre</option>
                  <option value="An Giang">An Giang</option>
                  <option value="Tiền Giang">Tiền Giang</option>
                </select>
              </div>
            }
            sortOptions={[
              { label: 'Tên thửa vườn (A - Z)', value: 'name-asc' },
              { label: 'Diện tích giảm dần', value: 'area-desc' },
            ]}
            activeSort={gardenSort}
            onSortChange={setGardenSort}
            activeFilters={
              gardenProvince !== 'all'
                ? [
                    {
                      key: 'prov',
                      label: `Tỉnh: ${gardenProvince}`,
                      onRemove: () => setGardenProvince('all'),
                    },
                  ]
                : []
            }
            onClearAllFilters={() => {
              setGardenSearch('')
              setGardenProvince('all')
            }}
            resultCount={filteredGardens.length}
            resultLabel="thửa vườn"
          />

          {/* Responsive Data Table & Mobile Stack */}
          <ResponsiveDataTable<ShowcaseGarden>
            data={filteredGardens}
            columns={gardenColumns}
            keyExtractor={(g) => g.id}
            onRowClick={(g) => setSelectedGarden(g)}
            mobileCardRender={(g) => (
              <div className="p-4 rounded-xl border border-stone-200/90 bg-white shadow-xs space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-slate-700 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                    {g.code}
                  </span>
                  <WorkspaceStatusIndicator
                    status={g.status === 'warning' ? 'warning' : 'active'}
                    label={g.statusText}
                    size="sm"
                  />
                </div>

                <div className="space-y-0.5">
                  <h4 className="font-heading font-semibold text-slate-900 text-sm leading-snug">
                    {g.name}
                  </h4>
                  <div className="text-xs text-slate-500 flex items-center gap-1">
                    <MapPin className="w-3 h-3 text-slate-400 shrink-0" aria-hidden="true" />
                    <span>
                      {g.district}, {g.province}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 text-xs">
                  <div>
                    <span className="text-slate-400 block text-[11px]">Diện tích:</span>
                    <span className="font-semibold text-slate-800">
                      {(g.areaM2 / 10000).toFixed(2)} ha ({(g.areaM2 / 1000).toFixed(1)} công)
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[11px]">Tiêu chuẩn:</span>
                    <span className="font-medium text-slate-800">{g.standard}</span>
                  </div>
                </div>

                <div className="pt-2 flex items-center justify-between gap-2 border-t border-slate-100">
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                    <Leaf className="w-3 h-3 text-emerald-600" aria-hidden="true" />
                    <span>{g.mainCrop}</span>
                  </span>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        setSelectedGarden(g)
                      }}
                      className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100 transition-colors cursor-pointer"
                    >
                      Chi tiết
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        setGardenToArchive(g)
                        setIsConfirmArchiveOpen(true)
                      }}
                      className="p-1 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                      aria-label={`Lưu trữ ${g.name}`}
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>
            )}
            emptyState={
              <WorkspaceEmptyState
                title="Không có thửa vườn nào"
                description="Bà con chưa có thửa vườn nào thuộc bộ lọc này hoặc chưa thiết lập vườn canh tác."
                action={
                  <WorkspaceButton
                    variant="primary"
                    size="md"
                    onClick={() => {
                      setGardenProvince('all')
                      setGardenSearch('')
                    }}
                  >
                    Xem tất cả vườn
                  </WorkspaceButton>
                }
              />
            }
          />

          {/* Interactive Form Drawer: Add New Garden */}
          <DetailDrawer
            isOpen={isAddGardenOpen}
            onClose={() => {
              setIsAddGardenOpen(false)
              setFormError('')
            }}
            title="Thiết lập thửa vườn mới"
            subtitle="Điền thông tin thửa đất và cây trồng theo thực tế Nam Bộ"
            size="md"
          >
            <form
              onSubmit={(e) => {
                e.preventDefault()
                handleCreateGarden()
              }}
              className="space-y-4"
            >
              <FormSection
                title="Thông tin định danh"
                description="Tên và địa chỉ hành chính của mảnh vườn"
              >
                <FormField
                  id="garden-name"
                  label="Tên định danh thửa vườn"
                  required
                  helperText="Ví dụ: Vườn xoài Cát Chu Lô B, Vườn sầu riêng Ba Tri"
                  error={formError}
                >
                  <WorkspaceInput
                    id="garden-name"
                    value={newGardenName}
                    onChange={(e) => {
                      setNewGardenName(e.target.value)
                      if (formError) setFormError('')
                    }}
                    placeholder="Nhập tên thửa vườn..."
                    error={Boolean(formError)}
                  />
                </FormField>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <FormField id="garden-province" label="Tỉnh / Thành phố" required>
                    <WorkspaceSelect
                      id="garden-province"
                      value={newGardenProvince}
                      onChange={(e) => setNewGardenProvince(e.target.value)}
                      options={[
                        { label: 'Đồng Tháp', value: 'Đồng Tháp' },
                        { label: 'Bến Tre', value: 'Bến Tre' },
                        { label: 'An Giang', value: 'An Giang' },
                        { label: 'Tiền Giang', value: 'Tiền Giang' },
                        { label: 'Vĩnh Long', value: 'Vĩnh Long' },
                      ]}
                    />
                  </FormField>

                  <FormField
                    id="garden-area"
                    label="Diện tích canh tác (m²)"
                    required
                    helperText="1 công Nam Bộ = 1.000 m²"
                  >
                    <WorkspaceInput
                      id="garden-area"
                      type="number"
                      value={newGardenArea}
                      onChange={(e) => setNewGardenArea(e.target.value)}
                      placeholder="vd: 12000"
                    />
                  </FormField>
                </div>
              </FormSection>

              <FormSection
                title="Cây trồng & Tiêu chuẩn"
                description="Chọn loại cây chủ lực và chứng nhận áp dụng"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <FormField id="garden-crop" label="Cây trồng chủ lực" required>
                    <WorkspaceSelect
                      id="garden-crop"
                      value={newGardenCrop}
                      onChange={(e) => setNewGardenCrop(e.target.value)}
                      options={[
                        { label: 'Xoài Cát Chu', value: 'Xoài Cát Chu' },
                        { label: 'Sầu riêng Ri6', value: 'Sầu riêng Ri6' },
                        { label: 'Lúa Đài Thơm 8', value: 'Lúa Đài Thơm 8' },
                        { label: 'Bưởi da xanh', value: 'Bưởi da xanh' },
                        { label: 'Rau màu các loại', value: 'Rau màu' },
                      ]}
                    />
                  </FormField>

                  <FormField id="garden-standard" label="Tiêu chuẩn canh tác">
                    <WorkspaceSelect
                      id="garden-standard"
                      value={newGardenStandard}
                      onChange={(e) => setNewGardenStandard(e.target.value as typeof newGardenStandard)}
                      options={[
                        { label: 'VietGAP', value: 'VietGAP' },
                        { label: 'GlobalGAP', value: 'GlobalGAP' },
                        { label: 'Hữu cơ sinh học', value: 'Hữu cơ' },
                        { label: 'Thông thường', value: 'Thường' },
                      ]}
                    />
                  </FormField>
                </div>

                <FormField
                  id="garden-notes"
                  label="Ghi chú nguồn nước & thổ nhưỡng"
                  helperText="Tùy chọn: ghi chép về mương rạch, đê bao ngăn mặn"
                >
                  <WorkspaceTextarea
                    id="garden-notes"
                    value={newGardenNotes}
                    onChange={(e) => setNewGardenNotes(e.target.value)}
                    placeholder="Mô tả nguồn nước tưới và tình trạng liếp vườn..."
                    maxChars={200}
                    currentChars={newGardenNotes.length}
                  />
                </FormField>
              </FormSection>

              <FormActions
                submitLabel="Tạo thửa vườn"
                cancelLabel="Hủy bỏ"
                onCancel={() => {
                  setIsAddGardenOpen(false)
                  setFormError('')
                }}
              />
            </form>
          </DetailDrawer>

          {/* Interactive Garden Detail Drawer */}
          <DetailDrawer
            isOpen={Boolean(selectedGarden)}
            onClose={() => setSelectedGarden(null)}
            title={selectedGarden?.name}
            subtitle={`Mã định danh: ${selectedGarden?.code}`}
            badge={
              <WorkspaceStatusIndicator
                status={selectedGarden?.status === 'warning' ? 'warning' : 'active'}
                label={selectedGarden?.statusText || ''}
                size="sm"
              />
            }
            footer={
              <div className="flex items-center justify-between w-full">
                <WorkspaceButton
                  variant="destructive"
                  size="sm"
                  onClick={() => {
                    if (selectedGarden) {
                      setGardenToArchive(selectedGarden)
                      setSelectedGarden(null)
                      setIsConfirmArchiveOpen(true)
                    }
                  }}
                >
                  Lưu trữ vườn
                </WorkspaceButton>
                <WorkspaceButton
                  variant="primary"
                  size="sm"
                  onClick={() => setSelectedGarden(null)}
                >
                  Đóng
                </WorkspaceButton>
              </div>
            }
          >
            {selectedGarden && (
              <div className="space-y-5 text-sm text-slate-700">
                <div className="grid grid-cols-2 gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                  <div>
                    <span className="text-slate-400 block">Địa chỉ:</span>
                    <span className="font-semibold text-slate-800">
                      {selectedGarden.district}, {selectedGarden.province}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Diện tích:</span>
                    <span className="font-semibold text-slate-800">
                      {selectedGarden.areaM2.toLocaleString('vi-VN')} m² ({(selectedGarden.areaM2 / 1000).toFixed(1)} công)
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Giống cây:</span>
                    <span className="font-semibold text-emerald-800">
                      {selectedGarden.mainCrop}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Tiêu chuẩn:</span>
                    <span className="font-semibold text-slate-800">
                      {selectedGarden.standard}
                    </span>
                  </div>
                </div>

                <div className="space-y-3">
                  <h4 className="font-heading font-semibold text-slate-900 text-sm">
                    Thông số nông học thực địa
                  </h4>
                  <div className="space-y-2 text-xs">
                    <div className="p-3 rounded-lg border border-slate-200 flex items-start gap-2.5">
                      <Droplets className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" aria-hidden="true" />
                      <div>
                        <div className="font-semibold text-slate-900">Nguồn nước tưới:</div>
                        <div className="text-slate-600 mt-0.5">{selectedGarden.waterSource}</div>
                      </div>
                    </div>
                    <div className="p-3 rounded-lg border border-slate-200 flex items-start gap-2.5">
                      <Layers className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
                      <div>
                        <div className="font-semibold text-slate-900">Đặc điểm thổ nhưỡng:</div>
                        <div className="text-slate-600 mt-0.5">{selectedGarden.soilType}</div>
                      </div>
                    </div>
                    <div className="p-3 rounded-lg border border-slate-200 flex items-start gap-2.5">
                      <Sprout className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                      <div>
                        <div className="font-semibold text-slate-900">Tiến độ mùa vụ hiện tại:</div>
                        <div className="text-slate-600 mt-0.5">{selectedGarden.currentStage}</div>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="text-[11px] text-slate-400">
                  Ngày tạo hồ sơ: {selectedGarden.createdAt} • Dữ liệu lưu trữ theo chuẩn Quản trị Canh tác MEKAGREEN
                </div>
              </div>
            )}
          </DetailDrawer>

          {/* Interactive Confirm Dialog */}
          <ConfirmDialog
            isOpen={isConfirmArchiveOpen}
            onClose={() => {
              setIsConfirmArchiveOpen(false)
              setGardenToArchive(null)
            }}
            onConfirm={handleArchiveConfirm}
            title="Xác nhận lưu trữ thửa vườn"
            message={
              <span>
                Bà con có chắc chắn muốn chuyển thửa vườn{' '}
                <strong>{gardenToArchive?.name}</strong> vào mục lưu trữ không?
                Các lịch mùa vụ và nhật ký canh tác liên quan sẽ được đóng băng.
              </span>
            }
            confirmLabel="Lưu trữ ngay"
            cancelLabel="Giữ lại"
            variant="destructive"
            isLoading={isArchiving}
          />
        </div>
      )}

      {/* ==================================================================== */}
      {/* SCREEN 3: DASHBOARD UI PREVIEW                                       */}
      {/* ==================================================================== */}
      {activeScreen === 'dashboard' && (
        <div className="space-y-6">
          <WorkspacePageHeader
            breadcrumbs={[
              { label: 'Farming Workspace', href: '#' },
              { label: 'Thống kê & Giám sát', current: true },
            ]}
            title="Bảng điều khiển canh tác Nam Bộ"
            description="Tổng hợp chỉ số mùa vụ, tiến độ canh tác theo thời gian thực và giám sát rủi ro xâm nhập mặn toàn vườn."
            regionBadge="ĐBSCL & Đông Nam Bộ"
            statusBadge={
              <WorkspaceStatusIndicator
                status="active"
                label="Mùa vụ 2026 đang diễn ra"
                size="sm"
              />
            }
            secondaryActions={
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowSkeleton(!showSkeleton)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
                >
                  {showSkeleton ? 'Tắt Skeleton' : 'Xem Skeleton Loading'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowErrorState(!showErrorState)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
                >
                  {showErrorState ? 'Tắt Error State' : 'Xem Error State'}
                </button>
              </div>
            }
          />

          {/* Salinity Warning Inline Notification */}
          {showSalinityAlert && (
            <WorkspaceInlineNotification
              variant="warning"
              title="Cảnh báo độ mặn tăng cao tại Bến Tre (0.6‰)"
              message="Độ mặn tại khu vực rạch Vàm Nước Trong đã vượt ngưỡng an toàn cho cây sầu riêng Ri6 (< 0.5‰). Khuyến cáo bà con đóng cống bọng, vận hành hồ trữ ngọt nội bộ."
              onDismiss={() => setShowSalinityAlert(false)}
              action={
                <button
                  type="button"
                  onClick={() => setActiveScreen('gardens')}
                  className="text-xs font-semibold text-amber-950 underline hover:text-amber-900"
                >
                  Xem thửa vườn bị ảnh hưởng &rarr;
                </button>
              }
            />
          )}

          {/* Error State Preview Toggle */}
          {showErrorState && (
            <WorkspaceErrorState
              title="Không thể đồng bộ dữ liệu cảm biến thời tiết"
              message="Đường truyền dữ liệu khí tượng thủy văn trạm Đồng bằng sông Cửu Long tạm thời gián đoạn. Vui lòng kiểm tra kết nối mạng và thử lại."
              onRetry={() => setShowErrorState(false)}
              technicalError="METEO_SYNC_ERR_TIMEOUT: Gateway at 10.244.12.8:8080 did not respond within 5000ms. Code: ERR_CONNECTION_TIMED_OUT."
            />
          )}

          {/* KPI Summary Cards (or Skeleton Loading) */}
          {showSkeleton ? (
            <WorkspaceLoadingSkeleton variant="kpi" count={4} />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-5 rounded-2xl border border-stone-200/90 bg-white shadow-xs space-y-3">
                <div className="flex items-center justify-between text-slate-500">
                  <span className="text-xs font-medium">Tổng diện tích canh tác</span>
                  <div className="p-2 rounded-lg bg-emerald-50 text-emerald-700">
                    <Sprout className="w-4 h-4" aria-hidden="true" />
                  </div>
                </div>
                <div className="text-2xl sm:text-3xl font-heading font-bold text-slate-900">
                  8.55 ha
                </div>
                <div className="flex items-center gap-1.5 text-xs text-emerald-700 font-medium">
                  <TrendingUp className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>+1.5 ha so với vụ trước</span>
                </div>
              </div>

              <div className="p-5 rounded-2xl border border-stone-200/90 bg-white shadow-xs space-y-3">
                <div className="flex items-center justify-between text-slate-500">
                  <span className="text-xs font-medium">Tiến độ mùa vụ chung</span>
                  <div className="p-2 rounded-lg bg-sky-50 text-sky-700">
                    <Calendar className="w-4 h-4" aria-hidden="true" />
                  </div>
                </div>
                <div className="text-2xl sm:text-3xl font-heading font-bold text-slate-900">
                  68%
                </div>
                <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                  <div className="bg-emerald-600 h-1.5 rounded-full w-[68%]" />
                </div>
              </div>

              <div className="p-5 rounded-2xl border border-stone-200/90 bg-white shadow-xs space-y-3">
                <div className="flex items-center justify-between text-slate-500">
                  <span className="text-xs font-medium">Tỷ lệ tuân thủ lịch vụ</span>
                  <div className="p-2 rounded-lg bg-teal-50 text-teal-700">
                    <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                  </div>
                </div>
                <div className="text-2xl sm:text-3xl font-heading font-bold text-teal-800">
                  94.2%
                </div>
                <div className="text-xs text-slate-500">Đạt chuẩn giám sát VietGAP</div>
              </div>

              <div className="p-5 rounded-2xl border border-stone-200/90 bg-white shadow-xs space-y-3">
                <div className="flex items-center justify-between text-slate-500">
                  <span className="text-xs font-medium">Sản lượng dự kiến</span>
                  <div className="p-2 rounded-lg bg-amber-50 text-amber-700">
                    <Sparkles className="w-4 h-4" aria-hidden="true" />
                  </div>
                </div>
                <div className="text-2xl sm:text-3xl font-heading font-bold text-amber-900">
                  38.5 tấn
                </div>
                <div className="text-xs text-slate-500">Dự kiến thu hoạch tháng 12/2026</div>
              </div>
            </div>
          )}

          {/* Section: Recent Field Activities & Timeline */}
          <div className="space-y-4">
            <WorkspaceSectionHeader
              icon={<Calendar className="w-5 h-5 text-emerald-700" />}
              title="Nhật ký hoạt động thực địa gần nhất"
              description="Các công việc chăm sóc, bao trái và tưới tiêu được ghi chép ngoài vườn"
              count={`${SHOWCASE_ACTIVITIES.length} hoạt động`}
              actions={
                <button
                  type="button"
                  className="text-xs font-medium text-emerald-700 hover:text-emerald-900 transition-colors"
                >
                  Xem toàn bộ nhật ký &rarr;
                </button>
              }
            />

            <div className="border border-stone-200/90 rounded-2xl bg-white overflow-hidden shadow-xs divide-y divide-slate-100">
              {SHOWCASE_ACTIVITIES.map((act) => (
                <div key={act.id} className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors">
                  <div className="flex items-start gap-3.5">
                    <div className="p-2.5 rounded-xl bg-slate-100 text-slate-700 shrink-0 mt-0.5">
                      <Sprout className="w-4 h-4 text-emerald-700" aria-hidden="true" />
                    </div>
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-slate-900 text-sm">
                          {act.activityType}
                        </span>
                        <span className="text-xs text-slate-500">• {act.gardenName}</span>
                      </div>
                      <p className="text-xs sm:text-sm text-slate-600 leading-relaxed max-w-2xl">
                        {act.description}
                      </p>
                      <div className="text-[11px] text-slate-400">
                        Người thực hiện: <span className="font-medium text-slate-600">{act.operator}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-center gap-1 shrink-0 text-xs">
                    <span className="text-slate-500 font-mono text-[11px]">{act.date}</span>
                    <WorkspaceStatusIndicator
                      status="active"
                      label="Đã hoàn tất"
                      size="sm"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default FarmingWorkspaceShowcase

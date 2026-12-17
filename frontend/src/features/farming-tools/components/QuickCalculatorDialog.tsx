import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  AlertCircle,
  ArrowLeftRight,
  Calculator,
  Check,
  Copy,
  Droplets,
  RotateCcw,
  Scale,
  Sprout,
  Wallet,
  X,
} from 'lucide-react'
import { formatViNumber, type SouthernAreaUnit } from '../calculators'
import {
  calculateEconomicEfficiency,
  calculateFertilizerAmount,
  calculateHarvestYield,
  calculateIrrigationWater,
  convertAgriculturalArea,
  convertAgriculturalWeight,
  type AgriculturalAreaInputUnit,
  type AgriculturalWeightUnit,
  type CongConventionSqm,
} from '../publicCalculators'

export type PublicQuickToolId =
  | 'irrigation'
  | 'fertilizer'
  | 'harvest'
  | 'economics'
  | 'units'

interface QuickCalculatorDialogProps {
  activeTool: PublicQuickToolId | null
  cropName: string
  hasVerifiedProfile: boolean
  onClose: () => void
}

const TOOL_META: Record<
  PublicQuickToolId,
  { title: string; subtitle: string; note: string }
> = {
  irrigation: {
    title: 'Tính lượng nước tưới',
    subtitle: 'Ước tính tổng lượng nước (lít, m³) và thời gian chạy bơm theo số cây thực tế.',
    note: 'Định mức lít/cây do bạn tự nhập theo độ tuổi cây và điều kiện vườn (MEKAGREEN không tự đặt định mức).',
  },
  fertilizer: {
    title: 'Tính lượng phân bón',
    subtitle: 'Quy đổi định mức gram/cây sang tổng số kg và số bao phân cần chuẩn bị.',
    note: 'Số bao luôn được làm tròn lên để đủ lượng bón. Định mức gram/cây do bạn tự nhập theo khuyến cáo thực tế.',
  },
  harvest: {
    title: 'Dự tính sản lượng thu hoạch',
    subtitle: 'Ước tính tổng sản lượng theo diện tích canh tác và năng suất dự kiến (kg/ha).',
    note: 'Kết quả mang tính ước tính theo diện tích và năng suất bạn nhập.',
  },
  economics: {
    title: 'Tính hiệu quả kinh tế mùa vụ',
    subtitle: 'Ước tính doanh thu, lợi nhuận, giá bán hòa vốn và tỷ suất lợi nhuận trên chi phí.',
    note: 'Công cụ tính nháp trên trình duyệt, không tự động ghi vào sổ thu chi Cổng Nông dân.',
  },
  units: {
    title: 'Chuyển đổi đơn vị nông nghiệp',
    subtitle: 'Quy đổi nhanh diện tích (ha, m², công đất) và khối lượng nông sản (g, kg, tạ, tấn).',
    note: 'Với công đất Nam Bộ, bạn chọn rõ quy ước 1.000 m² (công tầm nhỏ) hoặc 1.296 m² (công tầm lớn ĐBSCL).',
  },
}

export function QuickCalculatorDialog({
  activeTool,
  cropName,
  hasVerifiedProfile,
  onClose,
}: QuickCalculatorDialogProps) {
  const closeBtnRef = useRef<HTMLButtonElement | null>(null)
  const [copiedTool, setCopiedTool] = useState<PublicQuickToolId | null>(null)
  const copied = activeTool !== null && copiedTool === activeTool

  // Irrigation inputs
  const [irrPlants, setIrrPlants] = useState('120')
  const [irrLiters, setIrrLiters] = useState('15')
  const [irrFlow, setIrrFlow] = useState('600')

  // Fertilizer inputs
  const [fertPlants, setFertPlants] = useState('120')
  const [fertGrams, setFertGrams] = useState('250')
  const [fertBagKg, setFertBagKg] = useState('10')

  // Harvest inputs
  const [harvArea, setHarvArea] = useState('6000')
  const [harvUnit, setHarvUnit] = useState<SouthernAreaUnit>('m2')
  const [harvYield, setHarvYield] = useState('2000')

  // Economics inputs
  const [econYield, setEconYield] = useState('1200')
  const [econPrice, setEconPrice] = useState('28000')
  const [econCost, setEconCost] = useState('8500000')

  // Units converter inputs
  const [unitTab, setUnitTab] = useState<'area' | 'weight'>('area')
  const [areaVal, setAreaVal] = useState('1')
  const [areaInputUnit, setAreaInputUnit] = useState<AgriculturalAreaInputUnit>('ha')
  const [congSqm, setCongSqm] = useState<CongConventionSqm>(1296)
  const [weightVal, setWeightVal] = useState('1000')
  const [weightUnit, setWeightUnit] = useState<AgriculturalWeightUnit>('kg')

  // Focus, body scroll lock & Escape key accessibility
  useEffect(() => {
    if (!activeTool) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const timer = window.setTimeout(() => {
      closeBtnRef.current?.focus()
    }, 30)
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = prevOverflow
      window.clearTimeout(timer)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [activeTool, onClose])

  if (!activeTool || typeof document === 'undefined') return null

  const meta = TOOL_META[activeTool]

  const irrRes =
    activeTool === 'irrigation'
      ? calculateIrrigationWater({
          plantCountRaw: irrPlants,
          litersPerPlantRaw: irrLiters,
          flowRateLitersPerHourRaw: irrFlow,
        })
      : null

  const fertRes =
    activeTool === 'fertilizer'
      ? calculateFertilizerAmount({
          plantCountRaw: fertPlants,
          gramsPerPlantRaw: fertGrams,
          bagWeightKgRaw: fertBagKg,
        })
      : null

  const harvRes =
    activeTool === 'harvest'
      ? calculateHarvestYield({
          areaValueRaw: harvArea,
          areaUnit: harvUnit,
          yieldKgPerHaRaw: harvYield,
        })
      : null

  const econRes =
    activeTool === 'economics'
      ? calculateEconomicEfficiency({
          yieldKgRaw: econYield,
          pricePerKgVndRaw: econPrice,
          totalCostVndRaw: econCost,
        })
      : null

  const areaUnitRes =
    activeTool === 'units' && unitTab === 'area'
      ? convertAgriculturalArea({
          rawValue: areaVal,
          inputUnit: areaInputUnit,
          congConventionSqm: congSqm,
        })
      : null

  const weightUnitRes =
    activeTool === 'units' && unitTab === 'weight'
      ? convertAgriculturalWeight({
          rawValue: weightVal,
          inputUnit: weightUnit,
        })
      : null

  const activeCopyText =
    irrRes?.data?.copyText ??
    fertRes?.data?.copyText ??
    harvRes?.data?.copyText ??
    econRes?.data?.copyText ??
    areaUnitRes?.data?.copyText ??
    weightUnitRes?.data?.copyText ??
    null

  const activeErrorMessage =
    irrRes?.errorMessage ??
    fertRes?.errorMessage ??
    harvRes?.errorMessage ??
    econRes?.errorMessage ??
    areaUnitRes?.errorMessage ??
    weightUnitRes?.errorMessage ??
    null

  const handleReset = () => {
    setCopiedTool(null)
    if (activeTool === 'irrigation') {
      setIrrPlants('')
      setIrrLiters('')
      setIrrFlow('')
    } else if (activeTool === 'fertilizer') {
      setFertPlants('')
      setFertGrams('')
      setFertBagKg('')
    } else if (activeTool === 'harvest') {
      setHarvArea('')
      setHarvYield('')
    } else if (activeTool === 'economics') {
      setEconYield('')
      setEconPrice('')
      setEconCost('')
    } else if (activeTool === 'units') {
      if (unitTab === 'area') setAreaVal('')
      else setWeightVal('')
    }
  }

  const handleCopy = async () => {
    if (!activeCopyText || !activeTool) return
    try {
      await navigator.clipboard.writeText(activeCopyText)
      setCopiedTool(activeTool)
      window.setTimeout(() => setCopiedTool((prev) => (prev === activeTool ? null : prev)), 2200)
    } catch {
      // Fallback ignored gracefully if clipboard unavailable
    }
  }

  const renderIcon = () => {
    switch (activeTool) {
      case 'irrigation':
        return <Droplets className="w-5 h-5 text-[#0E7490]" aria-hidden="true" />
      case 'fertilizer':
        return <Sprout className="w-5 h-5 text-[#6D28D9]" aria-hidden="true" />
      case 'harvest':
        return <Scale className="w-5 h-5 text-[#166534]" aria-hidden="true" />
      case 'economics':
        return <Wallet className="w-5 h-5 text-[#B45309]" aria-hidden="true" />
      case 'units':
        return <ArrowLeftRight className="w-5 h-5 text-[#075985]" aria-hidden="true" />
    }
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-slate-900/55 backdrop-blur-[2px] sm:p-5"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="quick-calc-dialog-title"
        data-testid={`quick-calc-dialog-${activeTool}`}
        className="w-full sm:max-w-[760px] max-h-[90dvh] sm:max-h-[86vh] bg-white rounded-t-[24px] sm:rounded-[20px] border border-[#E1EBE4] shadow-[0_20px_50px_rgba(16,42,33,0.22)] flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-4 sm:px-6 sm:py-5 bg-[#FAFAF7] border-b border-[#DCEAE1] flex items-start justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="w-9 h-9 rounded-xl bg-white border border-[#DCEAE1] flex items-center justify-center shrink-0">
                {renderIcon()}
              </span>
              <h2
                id="quick-calc-dialog-title"
                className="font-heading font-extrabold text-[20px] sm:text-[22px] text-[#063D2C] leading-snug"
              >
                {meta.title}
              </h2>
            </div>
            <p className="text-[15px] text-[#475569] leading-relaxed">{meta.subtitle}</p>
            <div className="pt-0.5 flex flex-wrap items-center gap-2 text-[14px]">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#ECF8F0] border border-[#CFE7D7] text-[#166534] font-semibold">
                Cây đang xem: {cropName}
              </span>
              <span className="text-[#64748B]">
                {hasVerifiedProfile ? 'Cây có dữ liệu xác minh' : 'Cây tham chiếu'}
              </span>
            </div>
          </div>

          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại tính toán"
            className="min-w-[44px] min-h-[44px] rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F1F5F9] text-[#334155] flex items-center justify-center shrink-0 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#166534]"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Body (single scrollable area) */}
        <div className="p-5 sm:p-6 space-y-5 flex-1 min-h-0 overflow-y-auto">
          {/* IRRIGATION FORM */}
          {activeTool === 'irrigation' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="calc-irr-plants"
                  className="block text-[15px] font-bold text-[#063D2C]"
                >
                  Số cây (cây)
                </label>
                <input
                  id="calc-irr-plants"
                  type="text"
                  inputMode="decimal"
                  value={irrPlants}
                  onChange={(e) => setIrrPlants(e.target.value)}
                  placeholder="Ví dụ: 120"
                  className="w-full min-h-[46px] px-3.5 py-2 rounded-xl border border-[#CBD5E1] bg-white text-[16px] text-[#0F172A] focus:outline-none focus:border-[#166534] focus:ring-2 focus:ring-[#166534]/20"
                />
              </div>
              <div className="space-y-1.5">
                <label
                  htmlFor="calc-irr-liters"
                  className="block text-[15px] font-bold text-[#063D2C]"
                >
                  Lượng nước (lít/cây)
                </label>
                <input
                  id="calc-irr-liters"
                  type="text"
                  inputMode="decimal"
                  value={irrLiters}
                  onChange={(e) => setIrrLiters(e.target.value)}
                  placeholder="Ví dụ: 15"
                  className="w-full min-h-[46px] px-3.5 py-2 rounded-xl border border-[#CBD5E1] bg-white text-[16px] text-[#0F172A] focus:outline-none focus:border-[#166534] focus:ring-2 focus:ring-[#166534]/20"
                />
              </div>
              <div className="space-y-1.5">
                <label
                  htmlFor="calc-irr-flow"
                  className="block text-[15px] font-bold text-[#063D2C]"
                >
                  Lưu lượng bơm (lít/giờ)
                </label>
                <input
                  id="calc-irr-flow"
                  type="text"
                  inputMode="decimal"
                  value={irrFlow}
                  onChange={(e) => setIrrFlow(e.target.value)}
                  placeholder="Tùy chọn, vd: 600"
                  className="w-full min-h-[46px] px-3.5 py-2 rounded-xl border border-[#CBD5E1] bg-white text-[16px] text-[#0F172A] focus:outline-none focus:border-[#166534] focus:ring-2 focus:ring-[#166534]/20"
                />
              </div>
            </div>
          )}

          {/* FERTILIZER FORM */}
          {activeTool === 'fertilizer' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="calc-fert-plants"
                  className="block text-[15px] font-bold text-[#063D2C]"
                >
                  Số cây (cây)
                </label>
                <input
                  id="calc-fert-plants"
                  type="text"
                  inputMode="decimal"
                  value={fertPlants}
                  onChange={(e) => setFertPlants(e.target.value)}
                  placeholder="Ví dụ: 120"
                  className="w-full min-h-[46px] px-3.5 py-2 rounded-xl border border-[#CBD5E1] bg-white text-[16px] text-[#0F172A] focus:outline-none focus:border-[#166534] focus:ring-2 focus:ring-[#166534]/20"
                />
              </div>
              <div className="space-y-1.5">
                <label
                  htmlFor="calc-fert-grams"
                  className="block text-[15px] font-bold text-[#063D2C]"
                >
                  Định mức (gram/cây)
                </label>
                <input
                  id="calc-fert-grams"
                  type="text"
                  inputMode="decimal"
                  value={fertGrams}
                  onChange={(e) => setFertGrams(e.target.value)}
                  placeholder="Ví dụ: 250"
                  className="w-full min-h-[46px] px-3.5 py-2 rounded-xl border border-[#CBD5E1] bg-white text-[16px] text-[#0F172A] focus:outline-none focus:border-[#166534] focus:ring-2 focus:ring-[#166534]/20"
                />
              </div>
              <div className="space-y-1.5">
                <label
                  htmlFor="calc-fert-bag"
                  className="block text-[15px] font-bold text-[#063D2C]"
                >
                  Khối lượng bao (kg/bao)
                </label>
                <input
                  id="calc-fert-bag"
                  type="text"
                  inputMode="decimal"
                  value={fertBagKg}
                  onChange={(e) => setFertBagKg(e.target.value)}
                  placeholder="Ví dụ: 10 hoặc 50"
                  className="w-full min-h-[46px] px-3.5 py-2 rounded-xl border border-[#CBD5E1] bg-white text-[16px] text-[#0F172A] focus:outline-none focus:border-[#166534] focus:ring-2 focus:ring-[#166534]/20"
                />
              </div>
            </div>
          )}

          {/* HARVEST YIELD FORM */}
          {activeTool === 'harvest' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="calc-harv-area"
                  className="block text-[15px] font-bold text-[#063D2C]"
                >
                  Diện tích canh tác
                </label>
                <input
                  id="calc-harv-area"
                  type="text"
                  inputMode="decimal"
                  value={harvArea}
                  onChange={(e) => setHarvArea(e.target.value)}
                  placeholder="Ví dụ: 6000"
                  className="w-full min-h-[46px] px-3.5 py-2 rounded-xl border border-[#CBD5E1] bg-white text-[16px] text-[#0F172A] focus:outline-none focus:border-[#166534] focus:ring-2 focus:ring-[#166534]/20"
                />
              </div>
              <div className="space-y-1.5">
                <label
                  htmlFor="calc-harv-unit"
                  className="block text-[15px] font-bold text-[#063D2C]"
                >
                  Đơn vị diện tích
                </label>
                <select
                  id="calc-harv-unit"
                  value={harvUnit}
                  onChange={(e) => setHarvUnit(e.target.value as SouthernAreaUnit)}
                  className="w-full min-h-[46px] px-3.5 py-2 rounded-xl border border-[#CBD5E1] bg-white text-[15.5px] font-semibold text-[#0F172A] focus:outline-none focus:border-[#166534]"
                >
                  <option value="m2">Mét vuông (m²)</option>
                  <option value="ha">Hecta (ha · 10.000 m²)</option>
                  <option value="cong_lon">Công tầm lớn (1.296 m²)</option>
                  <option value="cong_nho">Công tầm nhỏ (1.000 m²)</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <label
                  htmlFor="calc-harv-yield"
                  className="block text-[15px] font-bold text-[#063D2C]"
                >
                  Năng suất dự kiến (kg/ha)
                </label>
                <input
                  id="calc-harv-yield"
                  type="text"
                  inputMode="decimal"
                  value={harvYield}
                  onChange={(e) => setHarvYield(e.target.value)}
                  placeholder="Ví dụ: 2000"
                  className="w-full min-h-[46px] px-3.5 py-2 rounded-xl border border-[#CBD5E1] bg-white text-[16px] text-[#0F172A] focus:outline-none focus:border-[#166534] focus:ring-2 focus:ring-[#166534]/20"
                />
              </div>
            </div>
          )}

          {/* ECONOMICS FORM */}
          {activeTool === 'economics' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="calc-econ-yield"
                  className="block text-[15px] font-bold text-[#063D2C]"
                >
                  Sản lượng bán (kg)
                </label>
                <input
                  id="calc-econ-yield"
                  type="text"
                  inputMode="decimal"
                  value={econYield}
                  onChange={(e) => setEconYield(e.target.value)}
                  placeholder="Ví dụ: 1200"
                  className="w-full min-h-[46px] px-3.5 py-2 rounded-xl border border-[#CBD5E1] bg-white text-[16px] text-[#0F172A] focus:outline-none focus:border-[#166534] focus:ring-2 focus:ring-[#166534]/20"
                />
              </div>
              <div className="space-y-1.5">
                <label
                  htmlFor="calc-econ-price"
                  className="block text-[15px] font-bold text-[#063D2C]"
                >
                  Giá bán dự kiến (đ/kg)
                </label>
                <input
                  id="calc-econ-price"
                  type="text"
                  inputMode="decimal"
                  value={econPrice}
                  onChange={(e) => setEconPrice(e.target.value)}
                  placeholder="Ví dụ: 28000"
                  className="w-full min-h-[46px] px-3.5 py-2 rounded-xl border border-[#CBD5E1] bg-white text-[16px] text-[#0F172A] focus:outline-none focus:border-[#166534] focus:ring-2 focus:ring-[#166534]/20"
                />
              </div>
              <div className="space-y-1.5">
                <label
                  htmlFor="calc-econ-cost"
                  className="block text-[15px] font-bold text-[#063D2C]"
                >
                  Tổng chi phí (đồng)
                </label>
                <input
                  id="calc-econ-cost"
                  type="text"
                  inputMode="decimal"
                  value={econCost}
                  onChange={(e) => setEconCost(e.target.value)}
                  placeholder="Ví dụ: 8500000"
                  className="w-full min-h-[46px] px-3.5 py-2 rounded-xl border border-[#CBD5E1] bg-white text-[16px] text-[#0F172A] focus:outline-none focus:border-[#166534] focus:ring-2 focus:ring-[#166534]/20"
                />
              </div>
            </div>
          )}

          {/* UNITS CONVERTER FORM */}
          {activeTool === 'units' && (
            <div className="space-y-4">
              <div className="inline-flex rounded-xl border border-[#DCEAE1] bg-[#FAFAF7] p-1 gap-1">
                <button
                  type="button"
                  onClick={() => setUnitTab('area')}
                  className={`min-h-[42px] px-4 py-1.5 rounded-lg text-[15px] font-bold transition-colors cursor-pointer ${
                    unitTab === 'area'
                      ? 'bg-[#166534] text-white'
                      : 'text-[#334155] hover:bg-white'
                  }`}
                >
                  Diện tích (ha · m² · công)
                </button>
                <button
                  type="button"
                  onClick={() => setUnitTab('weight')}
                  className={`min-h-[42px] px-4 py-1.5 rounded-lg text-[15px] font-bold transition-colors cursor-pointer ${
                    unitTab === 'weight'
                      ? 'bg-[#166534] text-white'
                      : 'text-[#334155] hover:bg-white'
                  }`}
                >
                  Khối lượng (g · kg · tạ · tấn)
                </button>
              </div>

              {unitTab === 'area' ? (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="calc-unit-area-val"
                      className="block text-[15px] font-bold text-[#063D2C]"
                    >
                      Giá trị cần đổi
                    </label>
                    <input
                      id="calc-unit-area-val"
                      type="text"
                      inputMode="decimal"
                      value={areaVal}
                      onChange={(e) => setAreaVal(e.target.value)}
                      placeholder="Ví dụ: 1"
                      className="w-full min-h-[46px] px-3.5 py-2 rounded-xl border border-[#CBD5E1] bg-white text-[16px] text-[#0F172A] focus:outline-none focus:border-[#166534]"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="calc-unit-area-from"
                      className="block text-[15px] font-bold text-[#063D2C]"
                    >
                      Đơn vị gốc
                    </label>
                    <select
                      id="calc-unit-area-from"
                      value={areaInputUnit}
                      onChange={(e) =>
                        setAreaInputUnit(e.target.value as AgriculturalAreaInputUnit)
                      }
                      className="w-full min-h-[46px] px-3.5 py-2 rounded-xl border border-[#CBD5E1] bg-white text-[15.5px] font-semibold text-[#0F172A] focus:outline-none focus:border-[#166534]"
                    >
                      <option value="ha">Hecta (ha)</option>
                      <option value="m2">Mét vuông (m²)</option>
                      <option value="cong">Công đất</option>
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="calc-unit-cong-conv"
                      className="block text-[15px] font-bold text-[#063D2C]"
                    >
                      Quy ước công đất
                    </label>
                    <select
                      id="calc-unit-cong-conv"
                      value={String(congSqm)}
                      onChange={(e) =>
                        setCongSqm(Number(e.target.value) === 1000 ? 1000 : 1296)
                      }
                      className="w-full min-h-[46px] px-3.5 py-2 rounded-xl border border-[#CBD5E1] bg-white text-[15.5px] font-semibold text-[#0F172A] focus:outline-none focus:border-[#166534]"
                    >
                      <option value="1296">Công tầm lớn (1.296 m²)</option>
                      <option value="1000">Công tầm nhỏ (1.000 m²)</option>
                    </select>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="calc-unit-weight-val"
                      className="block text-[15px] font-bold text-[#063D2C]"
                    >
                      Khối lượng cần đổi
                    </label>
                    <input
                      id="calc-unit-weight-val"
                      type="text"
                      inputMode="decimal"
                      value={weightVal}
                      onChange={(e) => setWeightVal(e.target.value)}
                      placeholder="Ví dụ: 1000"
                      className="w-full min-h-[46px] px-3.5 py-2 rounded-xl border border-[#CBD5E1] bg-white text-[16px] text-[#0F172A] focus:outline-none focus:border-[#166534]"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="calc-unit-weight-from"
                      className="block text-[15px] font-bold text-[#063D2C]"
                    >
                      Đơn vị gốc
                    </label>
                    <select
                      id="calc-unit-weight-from"
                      value={weightUnit}
                      onChange={(e) => setWeightUnit(e.target.value as AgriculturalWeightUnit)}
                      className="w-full min-h-[46px] px-3.5 py-2 rounded-xl border border-[#CBD5E1] bg-white text-[15.5px] font-semibold text-[#0F172A] focus:outline-none focus:border-[#166534]"
                    >
                      <option value="gram">Gram (g)</option>
                      <option value="kg">Kilogram (kg)</option>
                      <option value="ta">Tạ (100 kg)</option>
                      <option value="tan">Tấn (1.000 kg)</option>
                    </select>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ERROR BANNER (Inputs preserved!) */}
          {activeErrorMessage && (
            <div
              role="alert"
              className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-4 py-3 text-[15px] text-[#991B1B] flex items-start gap-2.5"
            >
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{activeErrorMessage}</span>
            </div>
          )}

          {/* RESULTS AREA */}
          {activeTool === 'irrigation' && irrRes?.data && (
            <div
              data-testid="quick-calc-result"
              className="rounded-2xl bg-[#F0F9FF] border border-[#BAE6FD] p-5 space-y-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <div className="text-[14px] font-semibold text-[#075985]">Tổng lượng nước cần</div>
                  <div className="font-heading font-extrabold text-[28px] text-[#063D2C] tabular-nums leading-tight mt-0.5">
                    {formatViNumber(
                      irrRes.data.totalLiters,
                      Number.isInteger(irrRes.data.totalLiters) ? 0 : 1
                    )}{' '}
                    lít
                  </div>
                  <div className="text-[15px] text-[#334155] tabular-nums">
                    Tương đương <strong>{formatViNumber(irrRes.data.totalCubicMeters, 2)} m³</strong>
                  </div>
                </div>
                {irrRes.data.durationHours !== null && (
                  <div>
                    <div className="text-[14px] font-semibold text-[#075985]">
                      Thời gian tưới dự kiến
                    </div>
                    <div className="font-heading font-extrabold text-[28px] text-[#0E7490] tabular-nums leading-tight mt-0.5">
                      {formatViNumber(
                        irrRes.data.durationHours,
                        Number.isInteger(irrRes.data.durationHours) ? 0 : 2
                      )}{' '}
                      giờ
                    </div>
                    <div className="text-[15px] text-[#334155] tabular-nums">
                      ({irrRes.data.durationHoursWhole} giờ {irrRes.data.durationRemainingMinutes} phút)
                    </div>
                  </div>
                )}
              </div>
              <div className="pt-2.5 border-t border-[#BAE6FD] text-[14.5px] text-[#334155]">
                <strong>Cách tính:</strong> {irrRes.data.formulaSummary}
              </div>
            </div>
          )}

          {activeTool === 'fertilizer' && fertRes?.data && (
            <div
              data-testid="quick-calc-result"
              className="rounded-2xl bg-[#ECF8F0] border border-[#BBF7D0] p-5 space-y-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <div className="text-[14px] font-semibold text-[#166534]">Tổng lượng phân bón</div>
                  <div className="font-heading font-extrabold text-[28px] text-[#063D2C] tabular-nums leading-tight mt-0.5">
                    {formatViNumber(
                      fertRes.data.totalKg,
                      Number.isInteger(fertRes.data.totalKg) ? 0 : 2
                    )}{' '}
                    kg
                  </div>
                  <div className="text-[15px] text-[#334155] tabular-nums">
                    ({formatViNumber(fertRes.data.totalGrams, 0)} gram)
                  </div>
                </div>
                {fertRes.data.bagsNeeded !== null && (
                  <div>
                    <div className="text-[14px] font-semibold text-[#166534]">
                      Số bao cần chuẩn bị (làm tròn lên)
                    </div>
                    <div className="font-heading font-extrabold text-[28px] text-[#166534] tabular-nums leading-tight mt-0.5">
                      {formatViNumber(fertRes.data.bagsNeeded, 0)} bao
                    </div>
                    <div className="text-[15px] text-[#334155] tabular-nums">
                      Loại {formatViNumber(fertRes.data.bagWeightKg ?? 0, 1)} kg/bao
                    </div>
                  </div>
                )}
              </div>
              <div className="pt-2.5 border-t border-[#BBF7D0] text-[14.5px] text-[#334155]">
                <strong>Cách tính:</strong> {fertRes.data.formulaSummary}
              </div>
            </div>
          )}

          {activeTool === 'harvest' && harvRes?.data && (
            <div
              data-testid="quick-calc-result"
              className="rounded-2xl bg-[#ECF8F0] border border-[#BBF7D0] p-5 space-y-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <div className="text-[14px] font-semibold text-[#166534]">Sản lượng (kg)</div>
                  <div className="font-heading font-extrabold text-[26px] text-[#063D2C] tabular-nums mt-0.5">
                    {formatViNumber(
                      harvRes.data.totalKg,
                      Number.isInteger(harvRes.data.totalKg) ? 0 : 1
                    )}{' '}
                    kg
                  </div>
                </div>
                <div>
                  <div className="text-[14px] font-semibold text-[#166534]">Quy đổi sang tạ</div>
                  <div className="font-heading font-extrabold text-[26px] text-[#063D2C] tabular-nums mt-0.5">
                    {formatViNumber(harvRes.data.totalTa, 2)} tạ
                  </div>
                </div>
                <div>
                  <div className="text-[14px] font-semibold text-[#166534]">Quy đổi sang tấn</div>
                  <div className="font-heading font-extrabold text-[26px] text-[#166534] tabular-nums mt-0.5">
                    {formatViNumber(harvRes.data.totalTons, 2)} tấn
                  </div>
                </div>
              </div>
              <div className="pt-2.5 border-t border-[#BBF7D0] text-[14.5px] text-[#334155]">
                <strong>Cách tính:</strong> {harvRes.data.formulaSummary}
              </div>
            </div>
          )}

          {activeTool === 'economics' && econRes?.data && (
            <div
              data-testid="quick-calc-result"
              className={`rounded-2xl border p-5 space-y-3 ${
                econRes.data.isProfitable
                  ? 'bg-[#ECF8F0] border-[#BBF7D0]'
                  : 'bg-[#FFF7ED] border-[#FDBA74]'
              }`}
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <div className="text-[14px] font-semibold text-[#475569]">Doanh thu dự kiến</div>
                  <div className="font-heading font-extrabold text-[24px] text-[#063D2C] tabular-nums mt-0.5">
                    {formatViNumber(econRes.data.revenueVnd, 0)} đ
                  </div>
                </div>
                <div>
                  <div className="text-[14px] font-semibold text-[#475569]">
                    {econRes.data.isProfitable ? 'Lợi nhuận dự kiến' : 'Chênh lệch dự kiến (lỗ)'}
                  </div>
                  <div
                    className={`font-heading font-extrabold text-[26px] tabular-nums mt-0.5 ${
                      econRes.data.isProfitable ? 'text-[#166534]' : 'text-[#C2410C]'
                    }`}
                  >
                    {formatViNumber(econRes.data.profitVnd, 0)} đ
                  </div>
                </div>
                <div>
                  <div className="text-[14px] font-semibold text-[#475569]">Giá bán hòa vốn</div>
                  <div className="font-heading font-bold text-[20px] text-[#0F172A] tabular-nums mt-0.5">
                    {formatViNumber(econRes.data.breakEvenPriceVnd, 0)} đ/kg
                  </div>
                </div>
                {econRes.data.roiPercent !== null && (
                  <div>
                    <div className="text-[14px] font-semibold text-[#475569]">
                      Tỷ suất lợi nhuận / chi phí
                    </div>
                    <div className="font-heading font-bold text-[20px] text-[#0F172A] tabular-nums mt-0.5">
                      {formatViNumber(econRes.data.roiPercent, 1)}%
                    </div>
                  </div>
                )}
              </div>
              <div className="pt-2.5 border-t border-black/10 text-[14.5px] text-[#334155]">
                <strong>Cách tính:</strong> {econRes.data.formulaSummary}
              </div>
            </div>
          )}

          {activeTool === 'units' && unitTab === 'area' && areaUnitRes?.data && (
            <div
              data-testid="quick-calc-result"
              className="rounded-2xl bg-[#F0F9FF] border border-[#BAE6FD] p-5 space-y-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <div className="text-[14px] font-semibold text-[#075985]">Mét vuông</div>
                  <div className="font-heading font-extrabold text-[24px] text-[#063D2C] tabular-nums mt-0.5">
                    {formatViNumber(
                      areaUnitRes.data.sqm,
                      Number.isInteger(areaUnitRes.data.sqm) ? 0 : 2
                    )}{' '}
                    m²
                  </div>
                </div>
                <div>
                  <div className="text-[14px] font-semibold text-[#075985]">Hecta</div>
                  <div className="font-heading font-extrabold text-[24px] text-[#063D2C] tabular-nums mt-0.5">
                    {formatViNumber(areaUnitRes.data.ha, 4)} ha
                  </div>
                </div>
                <div>
                  <div className="text-[14px] font-semibold text-[#075985]">
                    Công ({formatViNumber(areaUnitRes.data.congConventionSqm, 0)} m²)
                  </div>
                  <div className="font-heading font-extrabold text-[24px] text-[#0E7490] tabular-nums mt-0.5">
                    {formatViNumber(areaUnitRes.data.congSelected, 2)} công
                  </div>
                </div>
              </div>
              <div className="pt-2.5 border-t border-[#BAE6FD] text-[14.5px] text-[#334155]">
                <strong>Hệ số áp dụng:</strong> {areaUnitRes.data.factorNote}
              </div>
            </div>
          )}

          {activeTool === 'units' && unitTab === 'weight' && weightUnitRes?.data && (
            <div
              data-testid="quick-calc-result"
              className="rounded-2xl bg-[#F0F9FF] border border-[#BAE6FD] p-5 space-y-3"
            >
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
                <div>
                  <div className="text-[14px] font-semibold text-[#075985]">Gram</div>
                  <div className="font-heading font-extrabold text-[20px] text-[#063D2C] tabular-nums mt-0.5">
                    {formatViNumber(
                      weightUnitRes.data.gram,
                      Number.isInteger(weightUnitRes.data.gram) ? 0 : 1
                    )}{' '}
                    g
                  </div>
                </div>
                <div>
                  <div className="text-[14px] font-semibold text-[#075985]">Kilogram</div>
                  <div className="font-heading font-extrabold text-[20px] text-[#063D2C] tabular-nums mt-0.5">
                    {formatViNumber(
                      weightUnitRes.data.kg,
                      Number.isInteger(weightUnitRes.data.kg) ? 0 : 3
                    )}{' '}
                    kg
                  </div>
                </div>
                <div>
                  <div className="text-[14px] font-semibold text-[#075985]">Tạ</div>
                  <div className="font-heading font-extrabold text-[20px] text-[#063D2C] tabular-nums mt-0.5">
                    {formatViNumber(
                      weightUnitRes.data.ta,
                      Number.isInteger(weightUnitRes.data.ta) ? 0 : 3
                    )}{' '}
                    tạ
                  </div>
                </div>
                <div>
                  <div className="text-[14px] font-semibold text-[#075985]">Tấn</div>
                  <div className="font-heading font-extrabold text-[20px] text-[#0E7490] tabular-nums mt-0.5">
                    {formatViNumber(
                      weightUnitRes.data.tan,
                      Number.isInteger(weightUnitRes.data.tan) ? 0 : 4
                    )}{' '}
                    tấn
                  </div>
                </div>
              </div>
              <div className="pt-2.5 border-t border-[#BAE6FD] text-[14.5px] text-[#334155]">
                <strong>Hệ số áp dụng:</strong> {weightUnitRes.data.factorNote}
              </div>
            </div>
          )}

          {/* Empty state guidance */}
          {!activeErrorMessage && !activeCopyText && (
            <div className="rounded-xl bg-[#FAFAF7] border border-[#DCEAE1] px-4 py-3.5 text-[15px] text-[#475569] flex items-center gap-2.5">
              <Calculator className="w-5 h-5 text-[#166534] shrink-0" aria-hidden="true" />
              <span>Nhập các thông số phía trên (hỗ trợ cả dấu phẩy thập phân, ví dụ 12,5) để xem kết quả ngay.</span>
            </div>
          )}

          <p className="text-[14px] text-[#64748B] leading-relaxed">{meta.note}</p>
        </div>

        {/* Footer actions */}
        <div className="px-5 py-4 sm:px-6 bg-[#FAFAF7] border-t border-[#DCEAE1] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleReset}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-[#CBD5E1] bg-white hover:border-[#063D2C] text-[#334155] text-[15px] font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              <span>Đặt lại</span>
            </button>
            <button
              type="button"
              disabled={!activeCopyText}
              onClick={handleCopy}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-[#166534] bg-[#ECF8F0] hover:bg-[#DCFCE7] disabled:opacity-45 disabled:cursor-not-allowed text-[#063D2C] text-[15px] font-bold inline-flex items-center gap-2 cursor-pointer transition-colors"
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4 text-[#166534]" aria-hidden="true" />
                  <span>Đã sao chép</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4 text-[#166534]" aria-hidden="true" />
                  <span>Sao chép kết quả</span>
                </>
              )}
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-5 py-2 rounded-xl bg-[#166534] hover:bg-[#14532D] text-white text-[15px] font-bold inline-flex items-center justify-center cursor-pointer transition-colors"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}

export default QuickCalculatorDialog

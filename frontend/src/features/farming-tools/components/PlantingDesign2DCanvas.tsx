import { useEffect, useState } from 'react'
import { AlertTriangle, Info, Maximize2, RotateCcw, X, ZoomIn, ZoomOut } from 'lucide-react'
import { formatViNumber, type Planting2DSvgModel } from '../calculators'
import type { GardenSvgPreviewData } from '../gardenLayoutEngine'

interface PlantingDesign2DCanvasProps {
  mode: 'orchard' | 'rice'
  orchardSvg: GardenSvgPreviewData | null
  riceModel: Planting2DSvgModel | null
  riceCanalLossPercent: number
}

const MIN_ZOOM = 0.75
const MAX_ZOOM = 2.25
const ZOOM_STEP = 0.25

/**
 * Interactive 2D Garden Layout SVG (GĐ7.3c):
 * - Draws BOTH real tree-to-tree spacing AND real center-to-center row spacing directly on the diagram.
 * - Never prints desired row spacing (e.g. 5 m) when real geometry across canal is 8 m (6 m bed + 2 m canal).
 * - Displays concise 1-sentence guidance when geometry differs from desired row spacing.
 * - Includes Zoom (+/-/100%) AND Fullscreen Modal viewer with larger text & legend for farmers 40–65.
 */
export function PlantingDesign2DCanvas({
  mode,
  orchardSvg,
  riceModel,
  riceCanalLossPercent,
}: PlantingDesign2DCanvasProps) {
  const [zoom, setZoom] = useState<number>(1)
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false)

  useEffect(() => {
    if (!isFullscreen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsFullscreen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isFullscreen])

  const handleZoomIn = () => setZoom((z) => Math.min(MAX_ZOOM, Number((z + ZOOM_STEP).toFixed(2))))
  const handleZoomOut = () => setZoom((z) => Math.max(MIN_ZOOM, Number((z - ZOOM_STEP).toFixed(2))))
  const handleZoomReset = () => setZoom(1)

  const isOrchardReady = mode === 'orchard' && orchardSvg?.status === 'ready'
  const isRiceReady = mode === 'rice' && riceModel?.status === 'ready'
  const isZero =
    (mode === 'orchard' && orchardSvg?.status === 'zero_trees') ||
    (mode === 'rice' && riceModel?.status === 'zero_plants')
  const isInvalid =
    (mode === 'orchard' && orchardSvg?.status === 'invalid') ||
    (mode === 'rice' && riceModel?.status === 'invalid')
  const isEmpty =
    (mode === 'orchard' && (!orchardSvg || orchardSvg.status === 'empty')) ||
    (mode === 'rice' && (!riceModel || riceModel.status === 'empty'))

  const statusMessage =
    mode === 'orchard'
      ? orchardSvg?.statusMessage ?? 'Nhập thông số khu đất để xem sơ đồ 2D.'
      : riceModel?.statusMessage ?? 'Nhập thông số ruộng lúa để xem sơ đồ 2D.'

  const vbW = 700
  const vbH = 400
  const marginLeft = 62
  const marginTop = 48
  const marginRight = 92
  const marginBottom = 34
  const plotMaxW = vbW - marginLeft - marginRight
  const plotMaxH = vbH - marginTop - marginBottom

  const renderOrchardSvg = (customZoom: number, idSuffix: string) => {
    if (!orchardSvg || orchardSvg.status !== 'ready') return null

    const dispL = Math.max(1, orchardSvg.displayLengthM)
    const dispW = Math.max(1, orchardSvg.displayWidthM)
    const scale = Math.min(plotMaxW / dispL, plotMaxH / dispW)
    const drawW = dispL * scale
    const drawH = dispW * scale
    const originX = marginLeft + (plotMaxW - drawW) / 2
    const originY = marginTop + (plotMaxH - drawH) / 2

    const pathDrawW = orchardSvg.pathWidthM * scale
    const bedsOriginX = originX + pathDrawW
    const bedsDrawW = Math.max(0, drawW - pathDrawW)

    const spacingPx = Math.min(
      orchardSvg.plantSpacingM * scale,
      Math.max(1, orchardSvg.actualRowSpacingM) * scale
    )
    const treeRadius = Math.max(5, Math.min(14, spacingPx * 0.32))

    // Pair 1 (horizontal): 2 adjacent trees in the same row -> shows plantSpacingM
    let horizontalPair: [typeof orchardSvg.trees[0], typeof orchardSvg.trees[0]] | null = null
    for (let i = 0; i < orchardSvg.trees.length - 1; i += 1) {
      const a = orchardSvg.trees[i]
      const b = orchardSvg.trees[i + 1]
      if (a.bedIndex === b.bedIndex && a.rowIndex === b.rowIndex && b.xM > a.xM) {
        horizontalPair = [a, b]
        break
      }
    }

    // Pair 2 & Pair 3 (vertical):
    // - withinBedRowPair: 2 adjacent rows inside the SAME bed (when >= 2 rows/bed)
    // - acrossCanalRowPair: last row of Bed 0 and first row of Bed 1 across a canal (when canal > 0 & >= 2 beds)
    const rowsByBed = new Map<number, number[]>()
    for (const pt of orchardSvg.trees) {
      const list = rowsByBed.get(pt.bedIndex) ?? []
      if (!list.some((y) => Math.abs(y - pt.yM) < 0.05)) {
        list.push(pt.yM)
        rowsByBed.set(pt.bedIndex, list)
      }
    }
    const sortedBedKeys = [...rowsByBed.keys()].sort((a, b) => a - b)
    for (const key of sortedBedKeys) {
      rowsByBed.get(key)?.sort((a, b) => a - b)
    }

    let withinBedRowPair: [number, number] | null = null
    if (sortedBedKeys.length >= 1) {
      const firstBedRows = rowsByBed.get(sortedBedKeys[0]) ?? []
      if (firstBedRows.length >= 2) {
        withinBedRowPair = [firstBedRows[0], firstBedRows[1]]
      }
    }

    let acrossCanalRowPair: [number, number] | null = null
    if (orchardSvg.canalWidthM > 0 && sortedBedKeys.length >= 2) {
      const b0Rows = rowsByBed.get(sortedBedKeys[0]) ?? []
      const b1Rows = rowsByBed.get(sortedBedKeys[1]) ?? []
      if (b0Rows.length >= 1 && b1Rows.length >= 1) {
        acrossCanalRowPair = [b0Rows[b0Rows.length - 1], b1Rows[0]]
      }
    }

    const hasDualRowCallouts = Boolean(withinBedRowPair && acrossCanalRowPair)

    return (
      <svg
        viewBox={`0 0 ${vbW} ${vbH}`}
        role="img"
        aria-label={`Sơ đồ vườn 2D ${orchardSvg.lengthM}m × ${orchardSvg.widthM}m, bố trí ${orchardSvg.actualPlantedTrees} cây, khoảng cách hàng thực tế ${orchardSvg.actualRowSpacingM}m, khoảng cách cây ${orchardSvg.plantSpacingM}m`}
        style={{ width: `${Math.round(customZoom * 100)}%`, minWidth: '100%' }}
        className="h-auto block select-none transition-[width] duration-150"
      >
        <defs>
          <pattern
            id={`canal-wave-${idSuffix}`}
            width="24"
            height="10"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M0 5 Q6 2 12 5 T24 5"
              fill="none"
              stroke="#7CC4FA"
              strokeWidth="1.2"
              opacity="0.7"
            />
          </pattern>
        </defs>

        {/* Top Plot Length Dimension */}
        <g>
          <line x1={originX} y1={originY - 18} x2={originX + drawW} y2={originY - 18} stroke="#14532D" strokeWidth={1.4} />
          <line x1={originX} y1={originY - 23} x2={originX} y2={originY - 13} stroke="#14532D" strokeWidth={1.4} />
          <line x1={originX + drawW} y1={originY - 23} x2={originX + drawW} y2={originY - 13} stroke="#14532D" strokeWidth={1.4} />
          <rect
            x={originX + drawW / 2 - 86}
            y={originY - 30}
            width={172}
            height={22}
            rx={6}
            fill="#ECF8F0"
            stroke="#9FD9B6"
            strokeWidth={1}
          />
          <text
            x={originX + drawW / 2}
            y={originY - 15}
            textAnchor="middle"
            fontSize={12.5}
            fontWeight={700}
            fill="#063D2C"
          >
            {orchardSvg.isRepresentativeSample
              ? `Mẫu ${formatViNumber(dispL, 1)} m / ${formatViNumber(orchardSvg.lengthM, 1)} m`
              : `Dài ${formatViNumber(orchardSvg.lengthM, 1)} m`}
          </text>
        </g>

        {/* Left Plot Width Dimension */}
        <g>
          <line x1={originX - 20} y1={originY} x2={originX - 20} y2={originY + drawH} stroke="#14532D" strokeWidth={1.4} />
          <line x1={originX - 25} y1={originY} x2={originX - 15} y2={originY} stroke="#14532D" strokeWidth={1.4} />
          <line x1={originX - 25} y1={originY + drawH} x2={originX - 15} y2={originY + drawH} stroke="#14532D" strokeWidth={1.4} />
          <text
            x={originX - 30}
            y={originY + drawH / 2}
            textAnchor="middle"
            fontSize={12.5}
            fontWeight={700}
            fill="#063D2C"
            transform={`rotate(-90 ${originX - 30} ${originY + drawH / 2})`}
          >
            {orchardSvg.isRepresentativeSample
              ? `Mẫu ${formatViNumber(dispW, 1)} m / ${formatViNumber(orchardSvg.widthM, 1)} m`
              : `Rộng ${formatViNumber(orchardSvg.widthM, 1)} m`}
          </text>
        </g>

        {/* Outer Plot Boundary */}
        <rect
          x={originX}
          y={originY}
          width={drawW}
          height={drawH}
          rx={8}
          fill="#FFFFFF"
          stroke="#4F9D69"
          strokeWidth={1.8}
        />

        {/* Internal Path Strip */}
        {pathDrawW > 0.5 && (
          <g>
            <rect
              x={originX + 1}
              y={originY + 1}
              width={Math.max(5, pathDrawW - 1)}
              height={drawH - 2}
              rx={6}
              fill="#F5EFE3"
              stroke="#DCC8A6"
              strokeWidth={1}
            />
            {pathDrawW >= 16 && (
              <text
                x={originX + pathDrawW / 2}
                y={originY + drawH / 2}
                textAnchor="middle"
                fontSize={10.5}
                fontWeight={700}
                fill="#7C582B"
                transform={`rotate(-90 ${originX + pathDrawW / 2} ${originY + drawH / 2})`}
              >
                Lối đi {formatViNumber(orchardSvg.pathWidthM, 1)} m
              </text>
            )}
          </g>
        )}

        {/* Raised Beds & Irrigation Canals */}
        {orchardSvg.bands.map((band) => {
          const y = originY + band.yStartM * scale
          const h = Math.max(2, band.widthM * scale)
          if (band.kind === 'canal') {
            return (
              <g key={`band-${band.index}`}>
                <rect
                  x={bedsOriginX + 1}
                  y={y}
                  width={Math.max(2, bedsDrawW - 2)}
                  height={h}
                  fill="#D9EEFE"
                  stroke="#93C5FD"
                  strokeWidth={0.9}
                />
                <rect
                  x={bedsOriginX + 1}
                  y={y}
                  width={Math.max(2, bedsDrawW - 2)}
                  height={h}
                  fill={`url(#canal-wave-${idSuffix})`}
                />
                {h >= 15 && bedsDrawW >= 100 && (
                  <text
                    x={bedsOriginX + bedsDrawW / 2}
                    y={y + h / 2 + 4}
                    textAnchor="middle"
                    fontSize={11}
                    fontWeight={700}
                    fill="#1D4ED8"
                  >
                    Mương {formatViNumber(band.widthM, 1)} m
                  </text>
                )}
              </g>
            )
          }

          return (
            <g key={`band-${band.index}`}>
              <rect
                x={bedsOriginX + 1}
                y={y + 0.5}
                width={Math.max(2, bedsDrawW - 2)}
                height={Math.max(2, h - 1)}
                rx={4}
                fill="#E8F6EC"
                stroke="#A5D8B7"
                strokeWidth={1}
              />
            </g>
          )
        })}

        {/* Tree Canopies */}
        <g>
          {orchardSvg.trees.map((pt) => {
            const cx = originX + pt.xM * scale
            const cy = originY + pt.yM * scale
            return (
              <g key={pt.id}>
                <circle cx={cx + 1} cy={cy + 1.5} r={treeRadius} fill="#063D2C" opacity={0.14} />
                <circle cx={cx} cy={cy} r={treeRadius} fill="#2B8A56" stroke="#166534" strokeWidth={0.9} />
                <circle
                  cx={cx - treeRadius * 0.24}
                  cy={cy - treeRadius * 0.24}
                  r={treeRadius * 0.45}
                  fill="#74D99F"
                  opacity={0.55}
                />
                <circle cx={cx} cy={cy} r={Math.max(1.8, treeRadius * 0.22)} fill="#14532D" />
              </g>
            )
          })}
        </g>

        {/* Direct Tree-to-Tree Horizontal Spacing Callout */}
        {horizontalPair && (
          <g>
            {(() => {
              const x1 = originX + horizontalPair[0].xM * scale
              const x2 = originX + horizontalPair[1].xM * scale
              const y = originY + horizontalPair[0].yM * scale + treeRadius + 10
              const midX = (x1 + x2) / 2
              return (
                <>
                  <line x1={x1} y1={y} x2={x2} y2={y} stroke="#063D2C" strokeWidth={1.4} />
                  <line x1={x1} y1={y - 4} x2={x1} y2={y + 4} stroke="#063D2C" strokeWidth={1.3} />
                  <line x1={x2} y1={y - 4} x2={x2} y2={y + 4} stroke="#063D2C" strokeWidth={1.3} />
                  <rect
                    x={midX - 28}
                    y={y - 9}
                    width={56}
                    height={18}
                    rx={5}
                    fill="#FFFFFF"
                    stroke="#166534"
                    strokeWidth={1}
                  />
                  <text
                    x={midX}
                    y={y + 3.5}
                    textAnchor="middle"
                    fontSize={10.5}
                    fontWeight={700}
                    fill="#063D2C"
                  >
                    Cây {formatViNumber(orchardSvg.plantSpacingM, 1)}m
                  </text>
                </>
              )
            })()}
          </g>
        )}

        {/* Direct Row-to-Row Vertical Spacing Callouts on Right Edge (Within-Bed + Across-Canal REAL distances) */}
        {withinBedRowPair && orchardSvg.withinBedRowSpacingM !== null && (
          <g>
            {(() => {
              const y1 = originY + withinBedRowPair[0] * scale
              const y2 = originY + withinBedRowPair[1] * scale
              const xLine = originX + drawW + 12
              const midY = (y1 + y2) / 2
              const isStaggeredDiff = orchardSvg.hasRowSpacingMismatch
              const labelColor = isStaggeredDiff ? '#B45309' : '#14532D'
              const boxBg = isStaggeredDiff ? '#FFFBEB' : '#ECF8F0'
              const boxStroke = isStaggeredDiff ? '#F59E0B' : '#86C9A2'
              const text = hasDualRowCallouts
                ? `Liếp ${formatViNumber(orchardSvg.withinBedRowSpacingM, 1)}m`
                : `${formatViNumber(orchardSvg.withinBedRowSpacingM, 1)} m`
              return (
                <>
                  <line x1={originX + drawW} y1={y1} x2={xLine + 4} y2={y1} stroke={labelColor} strokeWidth={1} strokeDasharray="3 3" />
                  <line x1={originX + drawW} y1={y2} x2={xLine + 4} y2={y2} stroke={labelColor} strokeWidth={1} strokeDasharray="3 3" />
                  <line x1={xLine} y1={y1} x2={xLine} y2={y2} stroke={labelColor} strokeWidth={1.5} />
                  <rect x={xLine + 4} y={midY - 11} width={72} height={22} rx={6} fill={boxBg} stroke={boxStroke} strokeWidth={1} />
                  <text x={xLine + 40} y={midY + 3.5} textAnchor="middle" fontSize={10} fontWeight={700} fill={labelColor}>
                    {text}
                  </text>
                </>
              )
            })()}
          </g>
        )}

        {acrossCanalRowPair && orchardSvg.acrossCanalRowSpacingM !== null && (
          <g>
            {(() => {
              const y1 = originY + acrossCanalRowPair[0] * scale
              const y2 = originY + acrossCanalRowPair[1] * scale
              const xLine = originX + drawW + 12
              const midY = (y1 + y2) / 2
              const isPrimaryMismatch = !withinBedRowPair && orchardSvg.hasRowSpacingMismatch
              const labelColor = isPrimaryMismatch ? '#B45309' : '#1D4ED8'
              const boxBg = isPrimaryMismatch ? '#FFFBEB' : '#EFF6FF'
              const boxStroke = isPrimaryMismatch ? '#F59E0B' : '#93C5FD'
              const text = hasDualRowCallouts
                ? `Mương ${formatViNumber(orchardSvg.acrossCanalRowSpacingM, 1)}m`
                : `${formatViNumber(orchardSvg.acrossCanalRowSpacingM, 1)} m`
              return (
                <>
                  <line x1={originX + drawW} y1={y1} x2={xLine + 4} y2={y1} stroke={labelColor} strokeWidth={1} strokeDasharray="3 3" />
                  <line x1={originX + drawW} y1={y2} x2={xLine + 4} y2={y2} stroke={labelColor} strokeWidth={1} strokeDasharray="3 3" />
                  <line x1={xLine} y1={y1} x2={xLine} y2={y2} stroke={labelColor} strokeWidth={1.5} />
                  <rect x={xLine + 4} y={midY - 11} width={72} height={22} rx={6} fill={boxBg} stroke={boxStroke} strokeWidth={1} />
                  <text x={xLine + 40} y={midY + 3.5} textAnchor="middle" fontSize={10} fontWeight={700} fill={labelColor}>
                    {text}
                  </text>
                </>
              )
            })()}
          </g>
        )}

        {/* Bottom Caption showing REAL within-bed & across-canal spacing */}
        <text x={originX} y={vbH - 10} fontSize={11.5} fontWeight={600} fill="#1E293B">
          {orchardSvg.withinBedRowSpacingM !== null && orchardSvg.acrossCanalRowSpacingM !== null
            ? `Thực tế: Trong liếp ${formatViNumber(orchardSvg.withinBedRowSpacingM, 1)} m · Qua mương ${formatViNumber(orchardSvg.acrossCanalRowSpacingM, 1)} m · Cây ${formatViNumber(orchardSvg.plantSpacingM, 1)} m · Liếp ${formatViNumber(orchardSvg.bedWidthM, 1)} m / Mương ${formatViNumber(orchardSvg.canalWidthM, 1)} m`
            : `Thực tế trên sơ đồ: Hàng cách hàng ${formatViNumber(orchardSvg.actualRowSpacingM, 1)} m${
                orchardSvg.rowSpacingRelation === 'across_canal' ? ' (qua mương)' : ''
              } · Cây cách cây ${formatViNumber(orchardSvg.plantSpacingM, 1)} m${
                orchardSvg.canalWidthM > 0
                  ? ` · Liếp ${formatViNumber(orchardSvg.bedWidthM, 1)} m / Mương ${formatViNumber(orchardSvg.canalWidthM, 1)} m`
                  : ''
              }`}
        </text>
      </svg>
    )
  }

  const renderRiceSvg = (customZoom: number) => {
    if (!riceModel || riceModel.status !== 'ready') return null
    const safeCanalPct = Number.isFinite(riceCanalLossPercent)
      ? Math.max(0, Math.min(99, riceCanalLossPercent))
      : 0
    const hasCanal = riceModel.canalBandRatio > 0
    const padX = 28
    const padTop = 36
    const innerW = 584
    const innerH = 224
    const canalH = hasCanal
      ? Math.round(innerH * Math.min(0.4, Math.max(0.12, riceModel.canalBandRatio)))
      : 0
    const fieldH = innerH - canalH

    return (
      <svg
        viewBox="0 0 640 290"
        role="img"
        aria-label={`Sơ đồ mặt ruộng lúa sạ hàng với ${safeCanalPct}% bờ mương`}
        style={{ width: `${Math.round(customZoom * 100)}%`, minWidth: '100%' }}
        className="h-auto block select-none transition-[width] duration-150"
      >
        <text x={padX} y={22} fontSize={13} fontWeight={700} fill="#063D2C">
          Mặt ruộng gieo sạ ({formatViNumber(100 - safeCanalPct, 1)}%) · Định mức{' '}
          {formatViNumber(riceModel.seedRateKgPerHa ?? 0, 1)} kg/ha
        </text>
        <rect
          x={padX}
          y={padTop}
          width={innerW}
          height={innerH}
          rx={10}
          fill="#FFFFFF"
          stroke="#4F9D69"
          strokeWidth={1.6}
        />
        <rect
          x={padX + 1}
          y={padTop + 1}
          width={innerW - 2}
          height={Math.max(12, fieldH - 2)}
          rx={8}
          fill="#ECFDF3"
        />
        {Array.from({ length: riceModel.riceStripCount }).map((_, idx) => {
          const gap = fieldH / (riceModel.riceStripCount + 1)
          const y = padTop + gap * (idx + 1)
          const barH = Math.max(5, Math.min(10, gap * 0.44))
          return (
            <rect
              key={`rice-row-${idx}`}
              x={padX + 16}
              y={y - barH / 2}
              width={innerW - 32}
              height={barH}
              rx={barH / 2}
              fill={idx % 2 === 0 ? '#4CAF50' : '#66BB6A'}
              fillOpacity={0.82}
            />
          )
        })}
        {hasCanal && canalH > 0 && (
          <g>
            <rect
              x={padX + 1}
              y={padTop + fieldH}
              width={innerW - 2}
              height={canalH - 1}
              rx={6}
              fill="#D9EEFE"
              stroke="#93C5FD"
              strokeWidth={1}
            />
            <text
              x={padX + innerW / 2}
              y={padTop + fieldH + canalH / 2 + 4}
              textAnchor="middle"
              fontSize={12}
              fontWeight={700}
              fill="#1D4ED8"
            >
              Bờ &amp; mương thoát nước ({formatViNumber(safeCanalPct, 1)}%)
            </text>
          </g>
        )}
      </svg>
    )
  }

  const renderLegend = () => (
    <div className="pt-3 border-t border-[#DCEAE1] flex flex-wrap items-center gap-x-5 gap-y-2 text-sm sm:text-[15px] text-[#1E293B]">
      {mode === 'orchard' ? (
        <>
          <span className="inline-flex items-center gap-2">
            <span className="w-4 h-4 rounded-full bg-[#2B8A56] border border-[#166534] inline-block" aria-hidden="true" />
            <span>Cây trồng chính</span>
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="w-4 h-4 rounded-sm bg-[#E8F6EC] border border-[#A5D8B7] inline-block" aria-hidden="true" />
            <span>
              Liếp trồng
              {orchardSvg && orchardSvg.canalWidthM > 0
                ? ` (${formatViNumber(orchardSvg.bedWidthM, 1)} m)`
                : ''}
            </span>
          </span>
          {orchardSvg && orchardSvg.canalWidthM > 0 && (
            <span className="inline-flex items-center gap-2">
              <span className="w-4 h-4 rounded-sm bg-[#D9EEFE] border border-[#93C5FD] inline-block" aria-hidden="true" />
              <span>Mương tưới ({formatViNumber(orchardSvg.canalWidthM, 1)} m)</span>
            </span>
          )}
          {orchardSvg && orchardSvg.pathWidthM > 0 && (
            <span className="inline-flex items-center gap-2">
              <span className="w-4 h-4 rounded-sm bg-[#F5EFE3] border border-[#DCC8A6] inline-block" aria-hidden="true" />
              <span>Lối đi ({formatViNumber(orchardSvg.pathWidthM, 1)} m)</span>
            </span>
          )}
        </>
      ) : (
        <>
          <span className="inline-flex items-center gap-2">
            <span className="w-4 h-2.5 rounded-full bg-[#4CAF50] inline-block" aria-hidden="true" />
            <span>Luống sạ lúa</span>
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="w-4 h-4 rounded-sm bg-[#ECFDF3] border border-[#4F9D69] inline-block" aria-hidden="true" />
            <span>Mặt ruộng gieo sạ</span>
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="w-4 h-4 rounded-sm bg-[#D9EEFE] border border-[#93C5FD] inline-block" aria-hidden="true" />
            <span>Bờ &amp; mương</span>
          </span>
        </>
      )}
    </div>
  )

  return (
    <div className="space-y-3">
      {/* Header + Zoom + Fullscreen Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="space-y-0.5">
          <h3 className="font-heading font-bold text-lg sm:text-xl text-[#063D2C]">
            Sơ đồ bố trí khu vườn 2D
          </h3>
          {isOrchardReady && orchardSvg && (
            <p className="text-sm text-[#475569]">{orchardSvg.statusMessage}</p>
          )}
        </div>

        {(isOrchardReady || isRiceReady) && (
          <div className="farming-tools-no-print flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1 rounded-xl border border-[#DCEAE1] bg-[#F8FBF9] p-1">
              <button
                type="button"
                onClick={handleZoomOut}
                disabled={zoom <= MIN_ZOOM}
                aria-label="Thu nhỏ sơ đồ"
                className="w-10 h-10 rounded-lg text-[#1E293B] hover:bg-white disabled:opacity-40 inline-flex items-center justify-center cursor-pointer"
              >
                <ZoomOut className="w-4 h-4" aria-hidden="true" />
              </button>
              <span className="px-1.5 text-sm font-bold text-[#063D2C] tabular-nums min-w-[48px] text-center">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={handleZoomIn}
                disabled={zoom >= MAX_ZOOM}
                aria-label="Phóng to sơ đồ"
                className="w-10 h-10 rounded-lg text-[#1E293B] hover:bg-white disabled:opacity-40 inline-flex items-center justify-center cursor-pointer"
              >
                <ZoomIn className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={handleZoomReset}
                aria-label="Khôi phục góc nhìn mặc định"
                title="Khôi phục góc nhìn 100%"
                className="w-10 h-10 rounded-lg text-[#1E293B] hover:bg-white inline-flex items-center justify-center cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <button
              type="button"
              id="open-svg-fullscreen-btn"
              onClick={() => setIsFullscreen(true)}
              className="min-h-[46px] px-4 py-2 rounded-xl border border-[#166534] bg-[#ECF8F0] hover:bg-[#DCFCE7] text-[#063D2C] text-[14.5px] font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Maximize2 className="w-4 h-4 text-[#166534] shrink-0" aria-hidden="true" />
              <span>Xem toàn màn hình</span>
            </button>
          </div>
        )}
      </div>

      {/* Real Row Spacing Explanation (covers both primary mismatch & across-canal vs within-bed difference) */}
      {isOrchardReady && orchardSvg?.rowSpacingMismatchNote && (
        <div
          role="status"
          className={`px-4 py-3 rounded-xl border flex items-start gap-2.5 text-sm sm:text-[15px] leading-relaxed ${
            orchardSvg.hasRowSpacingMismatch
              ? 'bg-[#FFFBEB] border-[#FCD34D] text-[#92400E]'
              : 'bg-[#EFF6FF] border-[#BFDBFE] text-[#1E3A8A]'
          }`}
        >
          {orchardSvg.hasRowSpacingMismatch ? (
            <AlertTriangle className="w-5 h-5 text-[#D97706] shrink-0 mt-0.5" aria-hidden="true" />
          ) : (
            <Info className="w-5 h-5 text-[#2563EB] shrink-0 mt-0.5" aria-hidden="true" />
          )}
          <span>{orchardSvg.rowSpacingMismatchNote}</span>
        </div>
      )}

      {/* Representative Sample Notice for Huge Plots */}
      {isOrchardReady && orchardSvg?.isRepresentativeSample && (
        <div className="px-4 py-2.5 rounded-xl bg-[#ECF8F0] border border-[#B7DFC5] text-sm text-[#14532D] font-medium">
          <strong>Minh họa đại diện:</strong> Khu đất có{' '}
          {formatViNumber(orchardSvg.actualPlantedTrees, 0)} cây. Sơ đồ hiển thị lát cắt góc vườn (
          {orchardSvg.renderedTrees} cây) đúng tỷ lệ để hiển thị mượt trên mọi máy.
        </div>
      )}

      {/* Diagram Body */}
      {isZero ? (
        <div
          role="status"
          className="rounded-xl border border-[#FCD34D] bg-[#FFFBEB] px-5 py-7 text-center space-y-2.5"
        >
          <div className="mx-auto w-10 h-10 rounded-full bg-[#FEF3C7] text-[#B45309] flex items-center justify-center">
            <AlertTriangle className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="font-heading font-bold text-lg text-[#92400E]">
            Không bố trí được cây (0 cây)
          </div>
          <p className="text-[15px] text-[#78350F] max-w-md mx-auto leading-relaxed">
            {statusMessage}
          </p>
        </div>
      ) : isInvalid || isEmpty ? (
        <div
          role="status"
          className={`rounded-xl border px-5 py-7 text-center space-y-2 ${
            isInvalid
              ? 'border-[#FCA5A5] bg-[#FEF2F2] text-[#991B1B]'
              : 'border-[#DCEAE1] bg-[#F8FBF9] text-[#475569]'
          }`}
        >
          <div className="font-heading font-bold text-base sm:text-lg">
            {isInvalid ? 'Thông số chưa hợp lệ' : 'Chưa đủ thông số để vẽ sơ đồ'}
          </div>
          <p className="text-[15px] max-w-md mx-auto leading-relaxed">{statusMessage}</p>
        </div>
      ) : (
        <div className="rounded-2xl border border-[#CFE7D7] bg-[#F8FBF9] p-3 sm:p-4 space-y-3">
          <div className="farming-tools-print-svg-wrap overflow-auto max-h-[460px] rounded-xl bg-white p-2">
            {mode === 'orchard' ? renderOrchardSvg(zoom, 'inline') : renderRiceSvg(zoom)}
          </div>
          {renderLegend()}
        </div>
      )}

      <p className="flex items-start gap-2 text-sm text-[#475569] leading-relaxed">
        <Info className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" aria-hidden="true" />
        <span>
          Sơ đồ minh họa tỷ lệ giúp dễ hình dung bố cục vườn, không thay thế đo đạc ngoài thực địa.
        </span>
      </p>

      {/* Fullscreen Viewer Modal */}
      {isFullscreen && (isOrchardReady || isRiceReady) && (
        <div
          className="fixed inset-0 z-50 bg-[#062419]/65 backdrop-blur-[2px] flex items-center justify-center p-2 sm:p-5"
          role="dialog"
          aria-modal="true"
          aria-labelledby="svg-fullscreen-modal-title"
          onClick={() => setIsFullscreen(false)}
        >
          <div
            className="w-full max-w-6xl max-h-[94vh] bg-white rounded-2xl border border-[#CFE7D7] shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-[#E6EFE9] bg-[#F6FBF8] flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2
                  id="svg-fullscreen-modal-title"
                  className="font-heading font-extrabold text-xl text-[#063D2C]"
                >
                  Sơ đồ bố trí khu vườn 2D — Toàn màn hình
                </h2>
                {isOrchardReady && orchardSvg && (
                  <p className="text-sm text-[#475569]">{orchardSvg.statusMessage}</p>
                )}
              </div>

              <div className="flex items-center gap-2">
                <div className="inline-flex items-center gap-1 rounded-xl border border-[#DCEAE1] bg-white p-1">
                  <button
                    type="button"
                    onClick={handleZoomOut}
                    disabled={zoom <= MIN_ZOOM}
                    aria-label="Thu nhỏ sơ đồ toàn màn hình"
                    className="w-10 h-10 rounded-lg text-[#1E293B] hover:bg-[#ECF8F0] disabled:opacity-40 inline-flex items-center justify-center cursor-pointer"
                  >
                    <ZoomOut className="w-5 h-5" aria-hidden="true" />
                  </button>
                  <span className="px-2 text-sm font-bold text-[#063D2C] tabular-nums min-w-[52px] text-center">
                    {Math.round(zoom * 100)}%
                  </span>
                  <button
                    type="button"
                    onClick={handleZoomIn}
                    disabled={zoom >= MAX_ZOOM}
                    aria-label="Phóng to sơ đồ toàn màn hình"
                    className="w-10 h-10 rounded-lg text-[#1E293B] hover:bg-[#ECF8F0] disabled:opacity-40 inline-flex items-center justify-center cursor-pointer"
                  >
                    <ZoomIn className="w-5 h-5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={handleZoomReset}
                    aria-label="Khôi phục 100%"
                    className="w-10 h-10 rounded-lg text-[#1E293B] hover:bg-[#ECF8F0] inline-flex items-center justify-center cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setIsFullscreen(false)}
                  aria-label="Đóng chế độ toàn màn hình"
                  className="w-11 h-11 rounded-xl border border-[#DCEAE1] bg-white text-[#334155] hover:bg-[#ECF8F0] inline-flex items-center justify-center cursor-pointer"
                >
                  <X className="w-6 h-6" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto p-4 sm:p-6 bg-[#F8FBF9] space-y-4">
              {isOrchardReady && orchardSvg?.rowSpacingMismatchNote && (
                <div
                  className={`px-4 py-3 rounded-xl border text-sm sm:text-[15px] ${
                    orchardSvg.hasRowSpacingMismatch
                      ? 'bg-[#FFFBEB] border-[#FCD34D] text-[#92400E]'
                      : 'bg-[#EFF6FF] border-[#BFDBFE] text-[#1E3A8A]'
                  }`}
                >
                  {orchardSvg.rowSpacingMismatchNote}
                </div>
              )}
              <div className="overflow-auto rounded-xl bg-white border border-[#DCEAE1] p-3">
                {mode === 'orchard' ? renderOrchardSvg(zoom, 'full') : renderRiceSvg(zoom)}
              </div>
              {renderLegend()}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default PlantingDesign2DCanvas

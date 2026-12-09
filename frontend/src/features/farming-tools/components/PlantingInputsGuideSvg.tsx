interface PlantingInputsGuideSvgProps {
  variant: 'quick' | 'layout'
}

/**
 * Compact inline SVG right inside the input column (Owner Review GĐ7.3c #3):
 * Visually explains tree spacing, row spacing, raised bed (liếp), canal (mương), and path (lối đi)
 * using the exact same color coding as the 2D garden canvas.
 */
export function PlantingInputsGuideSvg({ variant }: PlantingInputsGuideSvgProps) {
  if (variant === 'quick') {
    return (
      <figure
        aria-label="Hình minh họa khoảng cách giữa hai hàng và khoảng cách giữa hai cây"
        className="rounded-xl border border-[#DCEAE1] bg-[#F8FBF9] p-3"
      >
        <figcaption className="text-[13px] font-bold text-[#14532D] mb-1.5">
          Minh họa cách đo khoảng cách trồng
        </figcaption>
        <svg viewBox="0 0 420 116" className="w-full h-auto block select-none" role="img">
          <rect x="2" y="2" width="416" height="112" rx="10" fill="#FFFFFF" stroke="#DCEAE1" />

          {/* Two rows of 3 trees */}
          {[32, 84].map((cy, rIdx) =>
            [64, 168, 272].map((cx, cIdx) => (
              <g key={`q-${rIdx}-${cIdx}`}>
                <circle cx={cx} cy={cy} r="13" fill="#2B8A56" stroke="#166534" strokeWidth="1" />
                <circle cx={cx - 3} cy={cy - 3} r="5" fill="#74D99F" opacity="0.55" />
                <circle cx={cx} cy={cy} r="2.4" fill="#14532D" />
              </g>
            ))
          )}

          {/* Horizontal: Hai cây cách nhau */}
          <line x1="64" y1="54" x2="168" y2="54" stroke="#063D2C" strokeWidth="1.5" />
          <line x1="64" y1="48" x2="64" y2="60" stroke="#063D2C" strokeWidth="1.4" />
          <line x1="168" y1="48" x2="168" y2="60" stroke="#063D2C" strokeWidth="1.4" />
          <rect x="74" y="45" width="84" height="18" rx="5" fill="#ECF8F0" stroke="#86C9A2" />
          <text x="116" y="57.5" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#063D2C">
            Cách cây (m)
          </text>

          {/* Vertical: Hai hàng cách nhau */}
          <line x1="272" y1="32" x2="312" y2="32" stroke="#15803D" strokeWidth="1" strokeDasharray="3 3" />
          <line x1="272" y1="84" x2="312" y2="84" stroke="#15803D" strokeWidth="1" strokeDasharray="3 3" />
          <line x1="304" y1="32" x2="304" y2="84" stroke="#15803D" strokeWidth="1.6" />
          <line x1="299" y1="32" x2="309" y2="32" stroke="#15803D" strokeWidth="1.5" />
          <line x1="299" y1="84" x2="309" y2="84" stroke="#15803D" strokeWidth="1.5" />
          <rect x="314" y="47" width="94" height="22" rx="6" fill="#ECF8F0" stroke="#86C9A2" />
          <text x="361" y="61.5" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#063D2C">
            Cách hàng (m)
          </text>
        </svg>
      </figure>
    )
  }

  return (
    <figure
      aria-label="Hình minh họa lối đi, liếp trồng, mương tưới, khoảng cách cây và khoảng cách hàng"
      className="rounded-xl border border-[#DCEAE1] bg-[#F8FBF9] p-3"
    >
      <figcaption className="text-[13px] font-bold text-[#14532D] mb-1.5">
        Minh họa liếp, mương, lối đi &amp; khoảng cách
      </figcaption>
      <svg viewBox="0 0 420 162" className="w-full h-auto block select-none" role="img">
        <rect x="2" y="2" width="416" height="158" rx="10" fill="#FFFFFF" stroke="#DCEAE1" />

        {/* Left Service Path */}
        <rect x="14" y="14" width="32" height="134" rx="6" fill="#F5EFE3" stroke="#DCC8A6" strokeWidth="1.2" />
        <text
          x="30"
          y="81"
          textAnchor="middle"
          fontSize="10.5"
          fontWeight="700"
          fill="#7C582B"
          transform="rotate(-90 30 81)"
        >
          Lối đi
        </text>

        {/* Top Raised Bed */}
        <rect x="52" y="14" width="248" height="46" rx="6" fill="#E8F6EC" stroke="#A5D8B7" strokeWidth="1.2" />
        {/* Irrigation Canal */}
        <rect x="52" y="66" width="248" height="28" rx="4" fill="#D9EEFE" stroke="#93C5FD" strokeWidth="1.2" />
        <text x="176" y="84" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#1D4ED8">
          Mương tưới
        </text>
        {/* Bottom Raised Bed */}
        <rect x="52" y="100" width="248" height="48" rx="6" fill="#E8F6EC" stroke="#A5D8B7" strokeWidth="1.2" />

        {/* Trees on Top & Bottom Beds */}
        {[92, 176, 260].map((cx) => (
          <g key={`l-top-${cx}`}>
            <circle cx={cx} cy="35" r="11" fill="#2B8A56" stroke="#166534" strokeWidth="1" />
            <circle cx={cx - 2.5} cy="32.5" r="4.2" fill="#74D99F" opacity="0.55" />
            <circle cx={cx} cy="35" r="2" fill="#14532D" />
          </g>
        ))}
        {[92, 176, 260].map((cx) => (
          <g key={`l-bot-${cx}`}>
            <circle cx={cx} cy="124" r="11" fill="#2B8A56" stroke="#166534" strokeWidth="1" />
            <circle cx={cx - 2.5} cy="121.5" r="4.2" fill="#74D99F" opacity="0.55" />
            <circle cx={cx} cy="124" r="2" fill="#14532D" />
          </g>
        ))}

        {/* Horizontal Callout: Cách cây */}
        <line x1="92" y1="53" x2="176" y2="53" stroke="#063D2C" strokeWidth="1.3" />
        <line x1="92" y1="49" x2="92" y2="57" stroke="#063D2C" strokeWidth="1.2" />
        <line x1="176" y1="49" x2="176" y2="57" stroke="#063D2C" strokeWidth="1.2" />
        <rect x="106" y="45" width="56" height="15" rx="4" fill="#FFFFFF" stroke="#166534" strokeWidth="0.9" />
        <text x="134" y="55.5" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#063D2C">
          Cách cây
        </text>

        {/* Vertical Callout inside plot: Cách hàng */}
        <line x1="260" y1="35" x2="260" y2="124" stroke="#B45309" strokeWidth="1.4" strokeDasharray="3 2" />
        <rect x="224" y="96" width="72" height="17" rx="4" fill="#FFFBEB" stroke="#F59E0B" strokeWidth="0.9" />
        <text x="260" y="107.5" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#92400E">
          Cách hàng
        </text>

        {/* Right Brackets: Rộng liếp & Rộng mương */}
        {/* Rộng liếp */}
        <line x1="306" y1="14" x2="314" y2="14" stroke="#15803D" strokeWidth="1.3" />
        <line x1="306" y1="60" x2="314" y2="60" stroke="#15803D" strokeWidth="1.3" />
        <line x1="310" y1="14" x2="310" y2="60" stroke="#15803D" strokeWidth="1.5" />
        <rect x="318" y="26" width="90" height="22" rx="6" fill="#ECF8F0" stroke="#86C9A2" />
        <text x="363" y="40.5" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#14532D">
          Rộng liếp (m)
        </text>

        {/* Rộng mương */}
        <line x1="306" y1="66" x2="314" y2="66" stroke="#1D4ED8" strokeWidth="1.3" />
        <line x1="306" y1="94" x2="314" y2="94" stroke="#1D4ED8" strokeWidth="1.3" />
        <line x1="310" y1="66" x2="310" y2="94" stroke="#1D4ED8" strokeWidth="1.5" />
        <rect x="318" y="69" width="90" height="22" rx="6" fill="#EFF6FF" stroke="#93C5FD" />
        <text x="363" y="83.5" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#1D4ED8">
          Rộng mương
        </text>

        {/* Liếp trồng dưới */}
        <text x="363" y="128" textAnchor="middle" fontSize="10" fontWeight="600" fill="#475569">
          Liếp tiếp theo
        </text>
      </svg>
    </figure>
  )
}

export default PlantingInputsGuideSvg

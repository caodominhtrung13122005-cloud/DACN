import type { SVGProps } from 'react'

/**
 * Botanical & Horticultural SVG Illustrations for MEKAGREEN Farming Hub
 * Designed specifically for high-fidelity rendering, responsive scalability, and zero HTTP latency.
 */

// 1. Cây ăn trái: Xoài Cát Vàng Nam Bộ
export function MangoIllustration(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 120 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="w-20 h-16 sm:w-24 sm:h-20 drop-shadow-sm transition-transform duration-300 group-hover:scale-105"
      aria-hidden="true"
      {...props}
    >
      <defs>
        <linearGradient id="mangoBody1" x1="20" y1="20" x2="65" y2="90" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FDE047" />
          <stop offset="45%" stopColor="#F59E0B" />
          <stop offset="85%" stopColor="#EA580C" />
          <stop offset="100%" stopColor="#C2410C" />
        </linearGradient>
        <linearGradient id="mangoBody2" x1="45" y1="25" x2="95" y2="85" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="50%" stopColor="#FBBF24" />
          <stop offset="90%" stopColor="#F97316" />
        </linearGradient>
        <linearGradient id="leafGrad" x1="50" y1="5" x2="80" y2="45" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#10B981" />
          <stop offset="70%" stopColor="#047857" />
          <stop offset="100%" stopColor="#064E3B" />
        </linearGradient>
        <linearGradient id="leafGrad2" x1="20" y1="10" x2="50" y2="35" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#34D399" />
          <stop offset="100%" stopColor="#059669" />
        </linearGradient>
        <filter id="mangoShadow" x="0" y="0" width="120" height="100" filterUnits="userSpaceOnUse">
          <feDropShadow dx="0" dy="3" stdDeviation="3" floodColor="#000000" floodOpacity="0.12" />
        </filter>
      </defs>

      {/* Main Back Leaf */}
      <path
        d="M58 20 C70 5 95 8 102 22 C108 35 90 44 75 42 C65 40 58 30 58 20 Z"
        fill="url(#leafGrad)"
      />
      <path d="M60 22 Q78 26 95 24" stroke="#A7F3D0" strokeWidth="1.2" strokeLinecap="round" opacity="0.6" />

      {/* Front Leaf */}
      <path
        d="M48 24 C32 12 18 18 15 28 C12 38 28 44 42 38 C48 35 50 28 48 24 Z"
        fill="url(#leafGrad2)"
      />

      {/* Twig / Stem */}
      <path d="M52 14 Q54 22 56 30" stroke="#78350F" strokeWidth="3" strokeLinecap="round" />

      {/* Back Mango */}
      <g filter="url(#mangoShadow)">
        <path
          d="M72 32 C88 34 102 48 98 68 C95 85 78 94 65 90 C50 86 52 68 58 50 C62 38 68 31 72 32 Z"
          fill="url(#mangoBody2)"
        />
        {/* Soft Highlight */}
        <ellipse cx="80" cy="52" rx="8" ry="16" transform="rotate(-20 80 52)" fill="#FEF9C3" opacity="0.35" />
      </g>

      {/* Front Mango */}
      <g filter="url(#mangoShadow)">
        <path
          d="M50 30 C66 30 80 44 76 66 C72 84 52 92 38 88 C24 84 25 64 32 46 C38 34 44 30 50 30 Z"
          fill="url(#mangoBody1)"
        />
        {/* Sun Highlight Curve */}
        <path
          d="M42 38 C52 38 62 48 60 62"
          stroke="#FEF08A"
          strokeWidth="3.5"
          strokeLinecap="round"
          opacity="0.45"
        />
        <circle cx="56" cy="46" r="3" fill="#FFFFFF" opacity="0.6" />
      </g>
    </svg>
  )
}

// 2. Cây lương thực: Bông Lúa Vàng Trĩu Hạt
export function RiceIllustration(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 120 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="w-20 h-16 sm:w-24 sm:h-20 drop-shadow-sm transition-transform duration-300 group-hover:scale-105"
      aria-hidden="true"
      {...props}
    >
      <defs>
        <linearGradient id="riceStem" x1="20" y1="90" x2="90" y2="20" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#10B981" />
          <stop offset="50%" stopColor="#EAB308" />
          <stop offset="100%" stopColor="#CA8A04" />
        </linearGradient>
        <linearGradient id="grainGold1" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="50%" stopColor="#FACC15" />
          <stop offset="100%" stopColor="#CA8A04" />
        </linearGradient>
        <linearGradient id="grainGold2" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FDE047" />
          <stop offset="70%" stopColor="#EAB308" />
          <stop offset="100%" stopColor="#A16207" />
        </linearGradient>
      </defs>

      {/* Main Arching Stem */}
      <path
        d="M22 92 Q38 68 55 45 Q72 24 100 20"
        stroke="url(#riceStem)"
        strokeWidth="3"
        strokeLinecap="round"
      />

      {/* Flag Leaf */}
      <path
        d="M28 80 Q10 50 35 32 Q30 52 42 66"
        fill="#10B981"
        opacity="0.8"
      />

      {/* Rice Grains along the stem */}
      {[
        { cx: 48, cy: 56, rot: 35 },
        { cx: 58, cy: 50, rot: 45 },
        { cx: 62, cy: 40, rot: 55 },
        { cx: 72, cy: 36, rot: 50 },
        { cx: 76, cy: 28, rot: 65 },
        { cx: 86, cy: 26, rot: 60 },
        { cx: 92, cy: 21, rot: 75 },
        { cx: 99, cy: 20, rot: 80 },
        // Lower side grains
        { cx: 52, cy: 62, rot: 20 },
        { cx: 64, cy: 54, rot: 30 },
        { cx: 74, cy: 45, rot: 35 },
        { cx: 83, cy: 38, rot: 40 },
        { cx: 91, cy: 30, rot: 45 },
      ].map((g, idx) => (
        <g key={idx} transform={`translate(${g.cx}, ${g.cy}) rotate(${g.rot})`}>
          <ellipse cx="0" cy="0" rx="4.5" ry="8" fill={idx % 2 === 0 ? 'url(#grainGold1)' : 'url(#grainGold2)'} />
          {/* Awn / Râu lúa */}
          <path d="M0 -8 Q2 -14 6 -17" stroke="#CA8A04" strokeWidth="0.9" strokeLinecap="round" />
        </g>
      ))}
    </svg>
  )
}

// 3. Rau màu: Cải Bắp Tươi Mát Nam Bộ
export function CabbageIllustration(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 120 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="w-20 h-16 sm:w-24 sm:h-20 drop-shadow-sm transition-transform duration-300 group-hover:scale-105"
      aria-hidden="true"
      {...props}
    >
      <defs>
        <linearGradient id="cabbageLeafOuter" x1="15" y1="15" x2="105" y2="85" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#34D399" />
          <stop offset="60%" stopColor="#059669" />
          <stop offset="100%" stopColor="#064E3B" />
        </linearGradient>
        <linearGradient id="cabbageLeafInner" x1="30" y1="25" x2="85" y2="75" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#A7F3D0" />
          <stop offset="50%" stopColor="#34D399" />
          <stop offset="100%" stopColor="#059669" />
        </linearGradient>
        <linearGradient id="cabbageHeart" x1="45" y1="35" x2="75" y2="65" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#D1FAE5" />
          <stop offset="100%" stopColor="#6EE7B7" />
        </linearGradient>
      </defs>

      {/* Outer Ruffled Leaves */}
      <path
        d="M20 55 C15 35 32 20 52 24 C55 12 75 14 85 25 C102 24 110 42 104 60 C108 78 88 92 68 88 C45 92 22 82 20 55 Z"
        fill="url(#cabbageLeafOuter)"
        opacity="0.9"
      />

      {/* Mid Leaves Layer with Ruffles */}
      <path
        d="M28 52 C26 38 40 28 56 32 C62 24 76 25 84 34 C94 42 94 58 88 70 C80 82 58 84 44 76 C32 74 28 62 28 52 Z"
        fill="url(#cabbageLeafInner)"
      />

      {/* Leaf Ribs / Veins */}
      <path d="M60 82 Q58 55 54 38" stroke="#D1FAE5" strokeWidth="2.5" strokeLinecap="round" opacity="0.75" />
      <path d="M56 60 Q42 56 34 50" stroke="#D1FAE5" strokeWidth="1.8" strokeLinecap="round" opacity="0.6" />
      <path d="M58 52 Q72 46 80 40" stroke="#D1FAE5" strokeWidth="1.8" strokeLinecap="round" opacity="0.6" />

      {/* Tender Center Heart */}
      <circle cx="62" cy="52" r="15" fill="url(#cabbageHeart)" />
      <path d="M54 48 C58 42 68 44 70 52 C71 58 64 62 58 58" fill="#A7F3D0" opacity="0.6" />

      {/* Fresh Dew Drops */}
      <circle cx="75" cy="42" r="2" fill="#FFFFFF" opacity="0.8" />
      <circle cx="45" cy="62" r="1.5" fill="#FFFFFF" opacity="0.7" />
    </svg>
  )
}

// 4. Cây công nghiệp: Chùm Trái Cà Phê / Tiêu Đỏ Mọng
export function CoffeeIllustration(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 120 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="w-20 h-16 sm:w-24 sm:h-20 drop-shadow-sm transition-transform duration-300 group-hover:scale-105"
      aria-hidden="true"
      {...props}
    >
      <defs>
        <linearGradient id="coffeeBerryRed1" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#EF4444" />
          <stop offset="60%" stopColor="#DC2626" />
          <stop offset="100%" stopColor="#7F1D1D" />
        </linearGradient>
        <linearGradient id="coffeeBerryRed2" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#F87171" />
          <stop offset="70%" stopColor="#B91C1C" />
          <stop offset="100%" stopColor="#450A0A" />
        </linearGradient>
        <linearGradient id="glossyLeaf" x1="10" y1="20" x2="70" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#10B981" />
          <stop offset="60%" stopColor="#047857" />
          <stop offset="100%" stopColor="#064E3B" />
        </linearGradient>
      </defs>

      {/* Woody Branch */}
      <path d="M15 65 Q50 50 105 35" stroke="#78350F" strokeWidth="4" strokeLinecap="round" />

      {/* Leaves */}
      <path
        d="M35 55 C20 40 22 20 45 15 C60 22 62 42 42 54 Z"
        fill="url(#glossyLeaf)"
      />
      <path d="M30 32 Q45 30 55 22" stroke="#6EE7B7" strokeWidth="1.2" strokeLinecap="round" opacity="0.6" />

      <path
        d="M75 42 C92 30 110 32 112 48 C102 60 82 58 72 45 Z"
        fill="url(#glossyLeaf)"
      />

      {/* Cluster of Coffee Cherries */}
      {[
        { cx: 52, cy: 50, r: 8, g: 'coffeeBerryRed1' },
        { cx: 64, cy: 45, r: 8.5, g: 'coffeeBerryRed2' },
        { cx: 58, cy: 60, r: 8.5, g: 'coffeeBerryRed1' },
        { cx: 70, cy: 56, r: 8, g: 'coffeeBerryRed2' },
        { cx: 46, cy: 60, r: 7.5, g: 'coffeeBerryRed2' },
        { cx: 62, cy: 37, r: 7, g: 'coffeeBerryRed1' },
      ].map((b, idx) => (
        <g key={idx}>
          <circle cx={b.cx} cy={b.cy} r={b.r} fill={`url(#${b.g})`} />
          {/* Calyx dot */}
          <circle cx={b.cx - 2} cy={b.cy - 1} r="1.5" fill="#450A0A" />
          {/* Glossy light reflection */}
          <ellipse cx={b.cx + 2.5} cy={b.cy - 2.5} rx={b.r * 0.28} ry={b.r * 0.16} fill="#FFFFFF" opacity="0.55" />
        </g>
      ))}
    </svg>
  )
}

// 5. Cây họ đậu: Quả Đậu Xanh / Đậu Nành Trĩu Hạt
export function SoybeanIllustration(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 120 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="w-20 h-16 sm:w-24 sm:h-20 drop-shadow-sm transition-transform duration-300 group-hover:scale-105"
      aria-hidden="true"
      {...props}
    >
      <defs>
        <linearGradient id="podGrad1" x1="20" y1="20" x2="95" y2="80" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#A3E635" />
          <stop offset="50%" stopColor="#65A30D" />
          <stop offset="100%" stopColor="#3F6212" />
        </linearGradient>
        <linearGradient id="podGrad2" x1="30" y1="30" x2="105" y2="70" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#BEF264" />
          <stop offset="60%" stopColor="#84CC16" />
          <stop offset="100%" stopColor="#4D7C0F" />
        </linearGradient>
      </defs>

      {/* Stem with trifoliate leaf fragment */}
      <path d="M22 25 Q35 32 44 42" stroke="#4D7C0F" strokeWidth="3" strokeLinecap="round" />
      <path d="M16 18 C28 14 36 22 34 32 C26 34 18 28 16 18 Z" fill="#65A30D" opacity="0.75" />

      {/* Lower Pod */}
      <path
        d="M38 48 C48 38 64 42 74 54 C82 62 96 64 104 60 C98 72 82 78 70 70 C60 62 48 64 40 56 Z"
        fill="url(#podGrad1)"
        opacity="0.85"
      />

      {/* Front Soybean Pod with 3 Bulges */}
      <path
        d="M32 38 C42 26 56 30 68 40 C78 48 90 48 102 44 C106 48 104 54 96 58 C84 66 72 64 60 54 C50 46 38 48 32 38 Z"
        fill="url(#podGrad2)"
      />

      {/* Bean Contours / Highlights */}
      <ellipse cx="48" cy="38" rx="6" ry="4" transform="rotate(25 48 38)" fill="#D9F99D" opacity="0.45" />
      <ellipse cx="68" cy="46" rx="7" ry="4.5" transform="rotate(25 68 46)" fill="#D9F99D" opacity="0.45" />
      <ellipse cx="88" cy="50" rx="6" ry="4" transform="rotate(15 88 50)" fill="#D9F99D" opacity="0.45" />

      {/* Pod curved tip */}
      <path d="M102 44 Q108 45 106 50" stroke="#4D7C0F" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  )
}

// 6. Hoa & cây cảnh: Cành Hoa Lan / Mai Vàng Nam Bộ
export function OrchidIllustration(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 120 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="w-20 h-16 sm:w-24 sm:h-20 drop-shadow-sm transition-transform duration-300 group-hover:scale-105"
      aria-hidden="true"
      {...props}
    >
      <defs>
        <linearGradient id="orchidPetalPink" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FBCFE8" />
          <stop offset="40%" stopColor="#F472B6" />
          <stop offset="100%" stopColor="#DB2777" />
        </linearGradient>
        <linearGradient id="orchidPetalSoft" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FDF2F8" />
          <stop offset="60%" stopColor="#F9A8D4" />
          <stop offset="100%" stopColor="#EC4899" />
        </linearGradient>
        <linearGradient id="orchidCenter" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="60%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#B91C1C" />
        </linearGradient>
      </defs>

      {/* Slender Green Stem */}
      <path d="M25 85 Q50 65 95 35" stroke="#059669" strokeWidth="2.5" strokeLinecap="round" />

      {/* Flower 1: Side Bud */}
      <circle cx="85" cy="40" r="5" fill="#F472B6" />
      <path d="M85 45 Q88 52 92 50" stroke="#059669" strokeWidth="1.5" />

      {/* Flower 2: Open Bloom */}
      <g transform="translate(56, 52)">
        {/* Dorsal Sepal (Top) */}
        <path d="M0 0 C-8 -18 8 -24 0 -30 C-4 -20 -10 -10 0 0 Z" fill="url(#orchidPetalPink)" />
        <ellipse cx="0" cy="-18" rx="8" ry="12" fill="url(#orchidPetalSoft)" />

        {/* Lateral Sepals (Bottom Left & Right) */}
        <ellipse cx="-14" cy="12" rx="7" ry="14" transform="rotate(-35 -14 12)" fill="url(#orchidPetalSoft)" />
        <ellipse cx="14" cy="12" rx="7" ry="14" transform="rotate(35 14 12)" fill="url(#orchidPetalSoft)" />

        {/* Petals (Left & Right Wings) */}
        <ellipse cx="-18" cy="-5" rx="14" ry="11" transform="rotate(-15 -18 -5)" fill="url(#orchidPetalPink)" />
        <ellipse cx="18" cy="-5" rx="14" ry="11" transform="rotate(15 18 -5)" fill="url(#orchidPetalPink)" />

        {/* Lip / Labellum Center */}
        <path
          d="M-5 2 C-9 8 -6 18 0 20 C6 18 9 8 5 2 Z"
          fill="url(#orchidCenter)"
        />
        <circle cx="0" cy="4" r="2.5" fill="#FEF08A" />
      </g>
    </svg>
  )
}

// 7. Seedling Sprout Illustration: Chồi Non Tươi Mát Cho Trạng Thái Rỗng
export function SeedlingEmptyStateIllustration(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 140 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="w-24 h-20 sm:w-28 sm:h-24 mx-auto drop-shadow-sm"
      aria-hidden="true"
      {...props}
    >
      <defs>
        <radialGradient id="sunGlow" cx="50%" cy="30%" r="50%">
          <stop offset="0%" stopColor="#D1FAE5" stopOpacity="0.8" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="soilMound" x1="20" y1="80" x2="120" y2="85" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#92400E" />
          <stop offset="50%" stopColor="#78350F" />
          <stop offset="100%" stopColor="#451A03" />
        </linearGradient>
        <linearGradient id="sproutStem" x1="70" y1="80" x2="70" y2="40" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#65A30D" />
          <stop offset="100%" stopColor="#10B981" />
        </linearGradient>
        <linearGradient id="leafLeft" x1="70" y1="45" x2="40" y2="25" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#059669" />
          <stop offset="100%" stopColor="#34D399" />
        </linearGradient>
        <linearGradient id="leafRight" x1="70" y1="45" x2="100" y2="25" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#047857" />
          <stop offset="100%" stopColor="#10B981" />
        </linearGradient>
      </defs>

      {/* Warm Ambient Glow */}
      <circle cx="70" cy="45" r="45" fill="url(#sunGlow)" />

      {/* Fertile Soil Mound */}
      <path
        d="M25 84 C40 76 100 76 115 84 C120 87 115 92 100 93 C70 95 40 94 25 84 Z"
        fill="url(#soilMound)"
      />
      <circle cx="55" cy="85" r="2" fill="#B45309" opacity="0.6" />
      <circle cx="85" cy="83" r="1.8" fill="#B45309" opacity="0.6" />

      {/* Sprout Stem */}
      <path
        d="M70 82 Q69 60 70 42"
        stroke="url(#sproutStem)"
        strokeWidth="3.5"
        strokeLinecap="round"
      />

      {/* Left Leaf Cotyledon */}
      <path
        d="M69 44 C55 35 44 40 42 50 C44 60 58 56 69 46 Z"
        fill="url(#leafLeft)"
      />
      <path d="M68 45 Q55 46 48 50" stroke="#A7F3D0" strokeWidth="1" strokeLinecap="round" opacity="0.6" />

      {/* Right Leaf Cotyledon */}
      <path
        d="M71 42 C85 30 98 34 100 44 C98 55 84 52 71 44 Z"
        fill="url(#leafRight)"
      />
      <path d="M72 43 Q84 42 92 44" stroke="#A7F3D0" strokeWidth="1" strokeLinecap="round" opacity="0.6" />

      {/* Delicate Dew Drop */}
      <circle cx="92" cy="38" r="2" fill="#FFFFFF" opacity="0.8" />
    </svg>
  )
}


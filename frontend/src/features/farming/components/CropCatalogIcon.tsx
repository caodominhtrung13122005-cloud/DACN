import type { SVGProps } from 'react'

export interface CropCatalogIconProps extends SVGProps<SVGSVGElement> {
  slug: string
}

/**
 * Custom 52 Flat Botanical Vector Icons for SOUTHERN_CROP_CATALOG
 * Each of the 52 Southern Vietnam crops has a distinct shape and color palette.
 */
export function CropCatalogIcon({
  slug,
  className = 'w-8 h-8 shrink-0',
  ...props
}: CropCatalogIconProps) {
  switch (slug) {
    // =========================================================================
    // 1. CÂY ĂN TRÁI (12 CÂY)
    // =========================================================================
    case 'xoai':
      return (
        <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true" {...props}>
          <path d="M21 8C25 5 31 6 32 10C30 13 25 13 21 10Z" fill="#16A34A" />
          <path d="M20 7V11" stroke="#78350F" strokeWidth="2" strokeLinecap="round" />
          <path d="M19 10C26 10 31 16 29 25C27 32 19 35 13 33C8 31 8 23 12 16C14 12 16 10 19 10Z" fill="#F59E0B" />
          <path d="M16 14C20 14 24 18 23 24" stroke="#FEF08A" strokeWidth="2" strokeLinecap="round" opacity="0.7" />
        </svg>
      )

    case 'sau-rieng':
      return (
        <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true" {...props}>
          <path d="M20 5V10" stroke="#713F12" strokeWidth="2.5" strokeLinecap="round" />
          <polygon
            points="20,8 24,11 28,10 29,15 33,17 31,22 33,26 29,29 28,33 23,32 20,35 17,32 12,33 11,29 7,26 9,22 7,17 11,15 12,10 16,11"
            fill="#65A30D"
            stroke="#3F6212"
            strokeWidth="1.2"
          />
          <ellipse cx="17" cy="22" rx="3.5" ry="5.5" fill="#FACC15" />
          <ellipse cx="23.5" cy="22" rx="3.5" ry="5.5" fill="#FDE047" />
        </svg>
      )

    case 'buoi':
    case 'buoi-da-xanh':
      return (
        <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true" {...props}>
          <path d="M20 6C24 4 29 5 30 9C27 11 23 10 20 8Z" fill="#15803D" />
          <path d="M20 9C25 9 31 15 31 23C31 30 26 34 20 34C14 34 9 30 9 23C9 15 15 9 20 9Z" fill="#22C55E" />
          <circle cx="16" cy="18" r="1.2" fill="#86EFAC" />
          <circle cx="24" cy="21" r="1.2" fill="#86EFAC" />
          <circle cx="18" cy="26" r="1.2" fill="#86EFAC" />
        </svg>
      )

    case 'chom-chom':
      return (
        <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true" {...props}>
          <g stroke="#65A30D" strokeWidth="1.6" strokeLinecap="round">
            <path d="M20 6V34M6 20H34M10 10L30 30M30 10L10 30M13 7L27 33M27 7L13 33" />
          </g>
          <ellipse cx="20" cy="20" rx="10" ry="11" fill="#EF4444" />
          <ellipse cx="17" cy="16" rx="3" ry="4" fill="#FCA5A5" opacity="0.5" />
        </svg>
      )

    case 'nhan':
      return (
        <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true" {...props}>
          <path d="M10 11Q20 8 30 13" stroke="#78350F" strokeWidth="2" strokeLinecap="round" />
          <path d="M12 10C7 7 6 13 11 14Z" fill="#16A34A" />
          <circle cx="15" cy="20" r="6" fill="#D97706" />
          <circle cx="25" cy="19" r="6" fill="#B45309" />
          <circle cx="20" cy="27" r="6.5" fill="#F59E0B" />
          <circle cx="18.5" cy="25.5" r="2" fill="#FEF3C7" opacity="0.6" />
        </svg>
      )

    case 'mang-cut':
      return (
        <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true" {...props}>
          <circle cx="20" cy="23" r="11" fill="#581C87" />
          <path d="M14 13C14 10 18 10 20 12C22 10 26 10 26 13C24 15 16 15 14 13Z" fill="#22C55E" />
          <path d="M20 7V11" stroke="#15803D" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="19" cy="25" r="5.5" fill="#FAF5FF" />
          <path d="M19 19.5V30.5M13.5 25H24.5" stroke="#581C87" strokeWidth="1" />
        </svg>
      )

    case 'cam-sanh':
      return (
        <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true" {...props}>
          <circle cx="19" cy="21" r="11" fill="#16A34A" />
          <path d="M19 6C23 4 27 6 27 9C24 11 21 10 19 8Z" fill="#15803D" />
          <path d="M20 22L32 22A10 10 0 0 1 22 32Z" fill="#F97316" stroke="#FEF3C7" strokeWidth="1.5" />
        </svg>
      )

    case 'thanh-long':
      return (
        <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true" {...props}>
          <ellipse cx="20" cy="22" rx="10" ry="12" fill="#E11D48" />
          <path d="M16 9C17 5 23 5 24 9" stroke="#22C55E" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M10 18C7 15 8 12 11 14" stroke="#22C55E" strokeWidth="2" strokeLinecap="round" />
          <path d="M30 18C33 15 32 12 29 14" stroke="#22C55E" strokeWidth="2" strokeLinecap="round" />
          <path d="M11 26C8 24 9 21 12 23" stroke="#22C55E" strokeWidth="2" strokeLinecap="round" />
          <path d="M29 26C32 24 31 21 28 23" stroke="#22C55E" strokeWidth="2" strokeLinecap="round" />
        </svg>
      )

    case 'mit-thai':
      return (
        <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true" {...props}>
          <path d="M20 5V9" stroke="#78350F" strokeWidth="2.5" strokeLinecap="round" />
          <ellipse cx="20" cy="22" rx="10.5" ry="13" fill="#84CC16" stroke="#4D7C0F" strokeWidth="1.2" />
          <circle cx="16" cy="16" r="1.3" fill="#4D7C0F" />
          <circle cx="22" cy="15" r="1.3" fill="#4D7C0F" />
          <circle cx="15" cy="22" r="1.3" fill="#4D7C0F" />
          <circle cx="24" cy="21" r="1.3" fill="#4D7C0F" />
          <ellipse cx="21" cy="26" rx="5" ry="4" fill="#FACC15" />
        </svg>
      )

    case 'vu-sua':
      return (
        <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true" {...props}>
          <path d="M20 7C24 5 28 6 29 9C26 11 22 10 20 8Z" fill="#15803D" />
          <circle cx="20" cy="21" r="11" fill="#A3E635" />
          <path d="M9 22C9 28 14 32 20 32C26 32 31 28 31 22" fill="#9333EA" opacity="0.55" />
          <circle cx="16" cy="17" r="2.5" fill="#ECFCCB" opacity="0.7" />
        </svg>
      )

    case 'oi':
      return (
        <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true" {...props}>
          <circle cx="18" cy="21" r="10.5" fill="#4ADE80" />
          <circle cx="24" cy="24" r="8" fill="#F43F5E" stroke="#DCFCE7" strokeWidth="2" />
          <circle cx="24" cy="24" r="2.5" fill="#FDA4AF" />
          <path d="M18 7C22 5 26 6 27 9C24 11 20 10 18 8Z" fill="#15803D" />
        </svg>
      )

    case 'chuoi':
      return (
        <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true" {...props}>
          <path d="M12 12C13 24 22 31 32 28C27 34 15 33 10 22C8 17 9 13 12 12Z" fill="#FACC15" />
          <path d="M15 10C17 21 25 27 34 24C30 29 19 29 14 19C12 15 13 11 15 10Z" fill="#EAB308" />
          <path d="M11 10L16 9" stroke="#65A30D" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      )

    // =========================================================================
    // 2. CÂY LƯƠNG THỰC (8 CÂY)
    // =========================================================================
    case 'lua-nuoc':
      return (
        <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true" {...props}>
          <path d="M10 33Q18 20 30 9" stroke="#CA8A04" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M12 31Q8 20 16 14" stroke="#16A34A" strokeWidth="2" strokeLinecap="round" />
          <ellipse cx="19" cy="20" rx="2.5" ry="4.5" transform="rotate(35 19 20)" fill="#FACC15" />
          <ellipse cx="24" cy="15" rx="2.5" ry="4.5" transform="rotate(40 24 15)" fill="#EAB308" />
          <ellipse cx="29" cy="11" rx="2.5" ry="4.5" transform="rotate(45 29 11)" fill="#FACC15" />
          <ellipse cx="23" cy="22" rx="2.5" ry="4.5" transform="rotate(20 23 22)" fill="#EAB308" />
          <ellipse cx="28" cy="17" rx="2.5" ry="4.5" transform="rotate(25 28 17)" fill="#FACC15" />
        </svg>
      )

    case 'bap-ngo':
      return (
        <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true" {...props}>
          <ellipse cx="20" cy="20" rx="6.5" ry="12" fill="#FACC15" />
          <path d="M16 14H24M15 19H25M16 24H24M20 10V28" stroke="#CA8A04" strokeWidth="1" />
          <path d="M13 20C9 24 12 33 20 34C16 29 14 25 13 20Z" fill="#16A34A" />
          <path d="M27 20C31 24 28 33 20 34C24 29 26 25 27 20Z" fill="#22C55E" />
        </svg>
      )

    case 'khoai-lang':
      return (
        <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true" {...props}>
          <path
            d="M10 26C8 20 15 11 25 10C31 9 33 15 29 22C25 29 15 33 10 26Z"
            fill="#C026D3"
          />
          <ellipse cx="18" cy="18" rx="5" ry="2.5" transform="rotate(-30 18 18)" fill="#F0ABFC" opacity="0.45" />
          <path d="M28 10L32 7M10 27L7 30" stroke="#86198F" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      )

    case 'khoai-mi':
      return (
        <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true" {...props}>
          <path d="M20 6L15 13M20 6L25 13M20 6V14" stroke="#16A34A" strokeWidth="2" strokeLinecap="round" />
          <path d="M17 15C13 21 11 29 14 33C17 31 19 23 19 15Z" fill="#A16207" />
          <path d="M21 15C22 23 24 31 27 33C30 29 27 21 23 15Z" fill="#854D0E" />
        </svg>
      )

    case 'khoai-mon':
      return (
        <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true" {...props}>
          <path d="M16 14L12 7M20 13V6M24 14L28 7" stroke="#22C55E" strokeWidth="2.2" strokeLinecap="round" />
          <ellipse cx="20" cy="24" rx="9.5" ry="10.5" fill="#78350F" />
          <path d="M12 21Q20 23 28 21M12 26Q20 28 28 26" stroke="#D6D3D1" strokeWidth="1.3" strokeLinecap="round" />
        </svg>
      )

    case 'khoai-mo':
      return (
        <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true" {...props}>
          <path d="M14 11C19 9 27 11 29 18C31 25 27 33 20 33C13 33 10 27 12 20C13 16 11 13 14 11Z" fill="#7E22CE" />
          <circle cx="21" cy="23" r="5" fill="#E9D5FF" />
        </svg>
      )

    case 'cao-luong':
      return (
        <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true" {...props}>
          <path d="M20 34V18" stroke="#15803D" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M20 26Q12 22 10 16M20 28Q28 24 30 18" stroke="#22C55E" strokeWidth="2" strokeLinecap="round" />
          <ellipse cx="20" cy="14" rx="5.5" ry="7.5" fill="#DC2626" />
          <circle cx="18" cy="12" r="1.2" fill="#FCA5A5" />
          <circle cx="22" cy="15" r="1.2" fill="#FCA5A5" />
        </svg>
      )

    case 'hat-ke':
      return (
        <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true" {...props}>
          <path d="M14 33Q17 20 26 11" stroke="#65A30D" strokeWidth="2" strokeLinecap="round" />
          <ellipse cx="23" cy="15" rx="4.5" ry="8" transform="rotate(35 23 15)" fill="#F59E0B" />
          <circle cx="24" cy="13" r="1" fill="#FEF08A" />
          <circle cx="21" cy="17" r="1" fill="#FEF08A" />
        </svg>
      )

    // =========================================================================
    // 3. RAU MÀU (8 CÂY — Khớp trực tiếp với ảnh mẫu Dưa leo, Khổ qua, Cải xanh, Cà chua, Ớt, Rau muống)
    // =========================================================================
    case 'dua-leo':
      return (
        <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true" {...props}>
          <rect
            x="9"
            y="22"
            width="23"
            height="9"
            rx="4.5"
            transform="rotate(-28 9 22)"
            fill="#15803D"
          />
          <circle cx="14" cy="27" r="4.5" fill="#DCFCE7" stroke="#16A34A" strokeWidth="1.5" />
          <circle cx="21" cy="28" r="4" fill="#DCFCE7" stroke="#16A34A" strokeWidth="1.5" />
        </svg>
      )

    case 'kho-qua':
      return (
        <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true" {...props}>
          <path
            d="M9 27C11 18 20 11 31 10C32 18 24 27 12 30C10 30 8 29 9 27Z"
            fill="#65A30D"
          />
          <path d="M13 24Q20 18 28 14M15 27Q22 21 29 17" stroke="#BEF264" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      )

    case 'cai-xanh':
      return (
        <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true" {...props}>
          <path d="M14 29C10 22 11 12 18 10C22 10 24 16 20 28Z" fill="#15803D" />
          <path d="M22 29C20 19 24 11 30 13C34 15 31 24 24 29Z" fill="#22C55E" />
          <path d="M12 32L24 27" stroke="#DCFCE7" strokeWidth="3.5" strokeLinecap="round" />
        </svg>
      )

    case 'ca-chua':
      return (
        <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true" {...props}>
          <circle cx="20" cy="22" r="11" fill="#EF4444" />
          <path d="M15 11L20 14L25 11M20 8V14M13 13L19 14L27 13" stroke="#15803D" strokeWidth="2.2" strokeLinecap="round" />
          <ellipse cx="16" cy="19" rx="2.5" ry="4" transform="rotate(-20 16 19)" fill="#FCA5A5" opacity="0.65" />
        </svg>
      )

    case 'ot-chi-thien':
      return (
        <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true" {...props}>
          <path d="M27 10Q31 7 33 9" stroke="#16A34A" strokeWidth="2.2" strokeLinecap="round" />
          <path
            d="M27 11C29 15 25 25 17 30C12 33 8 32 7 30C12 28 19 21 22 12C23 10 26 9 27 11Z"
            fill="#DC2626"
          />
        </svg>
      )

    case 'rau-muong':
      return (
        <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true" {...props}>
          <path d="M10 32Q18 22 26 10M15 33Q22 24 30 16" stroke="#16A34A" strokeWidth="2" strokeLinecap="round" />
          <path d="M26 9C21 10 19 15 23 17C26 15 28 12 26 9Z" fill="#22C55E" />
          <path d="M31 15C26 16 25 20 28 22C31 20 32 17 31 15Z" fill="#15803D" />
          <path d="M19 17C14 17 13 21 17 23C19 21 20 19 19 17Z" fill="#22C55E" />
        </svg>
      )

    case 'bau-bi':
      return (
        <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true" {...props}>
          <path d="M20 6V10" stroke="#15803D" strokeWidth="2" strokeLinecap="round" />
          <path
            d="M20 9C23 9 24 13 23 17C25 20 28 24 27 29C26 33 23 35 20 35C17 35 14 33 13 29C12 24 15 20 17 17C16 13 17 9 20 9Z"
            fill="#84CC16"
          />
        </svg>
      )

    case 'hanh-la':
      return (
        <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true" {...props}>
          <path d="M15 25L24 9M17 26L28 11M13 24L19 8" stroke="#16A34A" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M11 31L16 24" stroke="#F8FAFC" strokeWidth="4.5" strokeLinecap="round" />
          <circle cx="11" cy="31" r="3" fill="#F1F5F9" stroke="#CBD5E1" strokeWidth="1" />
        </svg>
      )

    // =========================================================================
    // 4. CÂY CÔNG NGHIỆP (8 CÂY)
    // =========================================================================
    case 'dua-xiem':
      return (
        <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true" {...props}>
          <circle cx="20" cy="22" r="11" fill="#16A34A" />
          <path d="M12 15Q20 18 28 15" stroke="#15803D" strokeWidth="1.5" />
          <path d="M22 14L27 6" stroke="#F97316" strokeWidth="2.2" strokeLinecap="round" />
          <ellipse cx="16" cy="23" rx="2.5" ry="4" fill="#86EFAC" opacity="0.5" />
        </svg>
      )

    case 'ho-tieu':
      return (
        <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true" {...props}>
          <path d="M18 8C12 9 10 15 15 19C19 16 20 12 18 8Z" fill="#15803D" />
          <path d="M22 9V33" stroke="#65A30D" strokeWidth="2" strokeLinecap="round" />
          <circle cx="19" cy="15" r="2.3" fill="#16A34A" />
          <circle cx="25" cy="17" r="2.3" fill="#EF4444" />
          <circle cx="19" cy="21" r="2.3" fill="#EF4444" />
          <circle cx="25" cy="23" r="2.3" fill="#16A34A" />
          <circle cx="19" cy="27" r="2.3" fill="#16A34A" />
          <circle cx="25" cy="29" r="2.3" fill="#EF4444" />
        </svg>
      )

    case 'ca-phe':
      return (
        <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true" {...props}>
          <path d="M10 18C10 11 18 9 22 14C18 19 12 20 10 18Z" fill="#15803D" />
          <circle cx="18" cy="24" r="5.5" fill="#DC2626" />
          <circle cx="26" cy="22" r="5.5" fill="#B91C1C" />
          <ellipse cx="22" cy="28" rx="5" ry="3.8" fill="#78350F" />
          <path d="M19 28Q22 26 25 28" stroke="#D6D3D1" strokeWidth="1" />
        </svg>
      )

    case 'mia':
      return (
        <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true" {...props}>
          <path d="M15 33L21 9M22 33L28 9" stroke="#65A30D" strokeWidth="4" strokeLinecap="round" />
          <path d="M15 25H19M17 17H21M22 25H26M24 17H28" stroke="#FEF08A" strokeWidth="1.5" />
          <path d="M21 9Q14 6 10 11M28 9Q33 6 35 11" stroke="#16A34A" strokeWidth="2" strokeLinecap="round" />
        </svg>
      )

    case 'cao-su':
      return (
        <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true" {...props}>
          <rect x="14" y="7" width="12" height="26" rx="2" fill="#78350F" />
          <path d="M14 14L26 20" stroke="#FEF3C7" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M21 24C21 21 29 21 29 24C29 28 21 28 21 24Z" fill="#1E293B" />
          <ellipse cx="25" cy="23" rx="3" ry="1.2" fill="#FFFFFF" />
        </svg>
      )

    case 'dieu':
      return (
        <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true" {...props}>
          <path d="M15 11C19 9 25 11 26 18C27 23 23 26 19 26C15 26 12 23 13 18C14 14 13 12 15 11Z" fill="#EF4444" />
          <path d="M17 26C17 31 23 34 26 30C27 28 24 26 21 26" fill="#64748B" />
        </svg>
      )

    case 'ca-cao':
      return (
        <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true" {...props}>
          <ellipse cx="20" cy="21" rx="8.5" ry="13" fill="#D97706" />
          <path d="M20 8V34M15 11Q13 21 15 31M25 11Q27 21 25 31" stroke="#92400E" strokeWidth="1.2" />
        </svg>
      )

    case 'coi-lac':
      return (
        <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true" {...props}>
          <path d="M20 33V9M16 33L11 11M24 33L29 11" stroke="#16A34A" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M13 31H27" stroke="#CA8A04" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      )

    // =========================================================================
    // 5. CÂY HỌ ĐẬU (8 CÂY)
    // =========================================================================
    case 'dau-phong':
      return (
        <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true" {...props}>
          <path
            d="M15 10C19 8 24 11 22 16C21 18 22 20 25 22C29 25 27 31 22 32C17 33 14 29 16 24C17 21 16 19 13 17C10 14 11 11 15 10Z"
            fill="#D97706"
          />
          <path d="M16 13L20 29M14 16L24 25" stroke="#92400E" strokeWidth="1" opacity="0.6" />
        </svg>
      )

    case 'dau-xanh':
      return (
        <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true" {...props}>
          <path d="M9 25C13 15 24 11 32 13C29 22 19 28 9 25Z" fill="#16A34A" />
          <circle cx="16" cy="21" r="2.8" fill="#86EFAC" />
          <circle cx="22" cy="18" r="2.8" fill="#86EFAC" />
          <circle cx="27" cy="27" r="3.2" fill="#15803D" />
        </svg>
      )

    case 'dau-nanh':
      return (
        <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true" {...props}>
          <path d="M9 24C14 14 24 11 32 14C28 23 18 28 9 24Z" fill="#65A30D" />
          <circle cx="16" cy="20" r="2.8" fill="#FDE047" />
          <circle cx="23" cy="17.5" r="2.8" fill="#FACC15" />
          <circle cx="26" cy="27" r="3.2" fill="#EAB308" />
        </svg>
      )

    case 'dau-dua':
      return (
        <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true" {...props}>
          <path d="M14 8C11 18 14 27 22 33" stroke="#15803D" strokeWidth="3.2" strokeLinecap="round" />
          <path d="M21 8C19 18 22 26 29 31" stroke="#22C55E" strokeWidth="3.2" strokeLinecap="round" />
        </svg>
      )

    case 'dau-den':
      return (
        <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true" {...props}>
          <ellipse cx="16" cy="21" rx="6" ry="8" transform="rotate(-20 16 21)" fill="#1E293B" />
          <circle cx="18" cy="21" r="1.5" fill="#F8FAFC" />
          <ellipse cx="25" cy="22" rx="5.5" ry="7.5" transform="rotate(15 25 22)" fill="#334155" />
          <circle cx="23" cy="22" r="1.4" fill="#86EFAC" />
        </svg>
      )

    case 'dau-bap':
      return (
        <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true" {...props}>
          <path d="M11 28L25 10L30 14L15 31Z" fill="#16A34A" />
          <polygon points="24,22 28,24 27,29 23,31 19,29 20,24" fill="#DCFCE7" stroke="#15803D" strokeWidth="1.5" />
        </svg>
      )

    case 'dau-rong':
      return (
        <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true" {...props}>
          <path d="M11 29C14 19 21 12 29 9C28 19 21 26 11 29Z" fill="#22C55E" />
          <path d="M13 22L17 20L15 17L20 15L19 12" stroke="#15803D" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      )

    case 'dau-van':
      return (
        <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true" {...props}>
          <path d="M10 24C12 13 23 10 31 15C29 25 18 30 10 24Z" fill="#84CC16" />
          <circle cx="17" cy="20" r="2.5" fill="#ECFCCB" />
          <circle cx="24" cy="18" r="2.5" fill="#ECFCCB" />
        </svg>
      )

    // =========================================================================
    // 6. HOA VÀ CÂY CẢNH (8 CÂY)
    // =========================================================================
    case 'mai-vang':
      return (
        <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true" {...props}>
          <circle cx="20" cy="12" r="5.5" fill="#FACC15" />
          <circle cx="28" cy="18" r="5.5" fill="#FACC15" />
          <circle cx="25" cy="27" r="5.5" fill="#EAB308" />
          <circle cx="15" cy="27" r="5.5" fill="#EAB308" />
          <circle cx="12" cy="18" r="5.5" fill="#FACC15" />
          <circle cx="20" cy="20" r="3.5" fill="#EA580C" />
        </svg>
      )

    case 'cuc-mam-xoi':
      return (
        <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true" {...props}>
          <path d="M14 27H26L24 33H16Z" fill="#B45309" />
          <ellipse cx="20" cy="20" rx="12" ry="8.5" fill="#FACC15" />
          <circle cx="15" cy="18" r="2.5" fill="#F59E0B" />
          <circle cx="21" cy="16" r="2.5" fill="#F59E0B" />
          <circle cx="25" cy="20" r="2.5" fill="#F59E0B" />
        </svg>
      )

    case 'hoa-giay':
      return (
        <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true" {...props}>
          <path d="M20 8C25 12 25 19 20 21C15 19 15 12 20 8Z" fill="#EC4899" />
          <path d="M10 25C12 19 18 18 20 21C19 26 14 28 10 25Z" fill="#DB2777" />
          <path d="M30 25C28 19 22 18 20 21C21 26 26 28 30 25Z" fill="#F472B6" />
          <circle cx="20" cy="20" r="2" fill="#FEF9C3" />
        </svg>
      )

    case 'hoa-lan':
      return (
        <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true" {...props}>
          <ellipse cx="20" cy="12" rx="4.5" ry="6" fill="#C084FC" />
          <ellipse cx="12" cy="19" rx="6.5" ry="4.5" fill="#A855F7" />
          <ellipse cx="28" cy="19" rx="6.5" ry="4.5" fill="#A855F7" />
          <ellipse cx="15" cy="27" rx="4" ry="5.5" fill="#C084FC" />
          <ellipse cx="25" cy="27" rx="4" ry="5.5" fill="#C084FC" />
          <circle cx="20" cy="21" r="3.5" fill="#FACC15" />
        </svg>
      )

    case 'van-tho':
      return (
        <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true" {...props}>
          <path d="M20 26V34" stroke="#16A34A" strokeWidth="2.5" strokeLinecap="round" />
          <circle cx="20" cy="18" r="9.5" fill="#F97316" />
          <circle cx="20" cy="18" r="6" fill="#F59E0B" />
          <circle cx="20" cy="18" r="2.8" fill="#EA580C" />
        </svg>
      )

    case 'hoa-hong':
      return (
        <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true" {...props}>
          <path d="M20 25V34" stroke="#15803D" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M20 29C24 27 27 28 27 31C24 32 21 31 20 29Z" fill="#16A34A" />
          <circle cx="20" cy="17" r="8.5" fill="#E11D48" />
          <path d="M16 15C18 12 23 13 23 17C23 20 18 20 18 17" stroke="#FECDD3" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      )

    case 'hoa-sung':
      return (
        <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true" {...props}>
          <ellipse cx="20" cy="27" rx="12" ry="4" fill="#16A34A" />
          <path d="M20 11C23 16 23 22 20 25C17 22 17 16 20 11Z" fill="#F472B6" />
          <path d="M12 16C16 17 19 21 19 25C15 24 12 20 12 16Z" fill="#EC4899" />
          <path d="M28 16C24 17 21 21 21 25C25 24 28 20 28 16Z" fill="#EC4899" />
        </svg>
      )

    case 'kieng-la':
    default:
      return (
        <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true" {...props}>
          <path d="M13 28H27L25 33H15Z" fill="#78350F" />
          <path d="M20 28V20" stroke="#78350F" strokeWidth="3" strokeLinecap="round" />
          <circle cx="15" cy="17" r="5.5" fill="#16A34A" />
          <circle cx="24" cy="16" r="6" fill="#15803D" />
          <circle cx="20" cy="12" r="5" fill="#22C55E" />
        </svg>
      )
  }
}

/**
 * 3D GPS Orchard Illustration for the Farmer Portal Banner (Matches Reference Image)
 */
export function OrchardGpsIllustration(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 140 110"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      {...props}
    >
      {/* Soft Cloud */}
      <path
        d="M42 36C42 30 47 26 53 27C56 22 64 22 68 27C74 26 79 30 79 36Z"
        fill="#FFFFFF"
        opacity="0.22"
      />
      <path
        d="M84 42C84 38 88 35 92 36C95 33 100 33 102 36C106 35 110 38 110 42Z"
        fill="#FFFFFF"
        opacity="0.18"
      />

      {/* Isometric 3D Field Base (Soil Layer) */}
      <polygon
        points="70,96 18,72 70,50 122,72"
        fill="#14532D"
      />
      {/* Isometric 3D Field Top (Green Orchard Rows) */}
      <polygon
        points="70,90 20,67 70,45 120,67"
        fill="#4ADE80"
      />
      {/* Field Row Grid Lines */}
      <path
        d="M45 56L95 78M57 51L107 73M33 61L83 83M45 78L95 56M33 73L83 51M57 83L107 61"
        stroke="#15803D"
        strokeWidth="2"
        opacity="0.75"
      />

      {/* Orange GPS Location Pin */}
      <ellipse cx="70" cy="65" rx="9" ry="4" fill="#064E3B" opacity="0.45" />
      <path
        d="M70 16C59 16 51 24 51 34C51 47 70 64 70 64C70 64 89 47 89 34C89 24 81 16 70 16Z"
        fill="#F97316"
      />
      <circle cx="70" cy="34" r="7.5" fill="#FFF7ED" />
    </svg>
  )
}

export default CropCatalogIcon

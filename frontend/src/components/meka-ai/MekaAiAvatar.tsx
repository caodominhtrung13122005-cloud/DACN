import { useState } from 'react'

export const MEKA_AI_AVATAR_SRC = '/images/farming/ai-mascot-left.webp'

/**
 * Decorative circular mascot avatar rendered beside the first bot-side message in a group.
 * - Uses the single existing MEKAGREEN mascot asset (never duplicates base64).
 * - Decorative only (`aria-hidden="true"`, empty `alt=""`), excluded from keyboard Tab order.
 * - Falls back cleanly to a green monogram "M" if the image fails to load.
 */
export function MekaAiAvatar() {
  const [imgFailed, setImgFailed] = useState(false)

  return (
    <span
      aria-hidden="true"
      data-testid="meka-bot-avatar"
      className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full border border-[#CBE3D4] shrink-0 overflow-hidden flex items-center justify-center select-none mt-0.5 ${
        imgFailed ? 'bg-[#E8F5E9]' : 'bg-white'
      }`}
    >
      {imgFailed ? (
        <span
          data-testid="meka-bot-avatar-fallback"
          className="text-[12px] sm:text-[13px] font-heading font-bold text-[#1B5E20] leading-none"
        >
          M
        </span>
      ) : (
        <img
          src={MEKA_AI_AVATAR_SRC}
          alt=""
          draggable={false}
          decoding="async"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover object-[36%_42%]"
        />
      )}
    </span>
  )
}

/**
 * Invisible width-matching spacer for consecutive bot-side messages so every bubble aligns vertically.
 */
export function MekaAiAvatarSpacer() {
  return (
    <span
      aria-hidden="true"
      data-testid="meka-bot-avatar-spacer"
      className="w-7 sm:w-8 shrink-0"
    />
  )
}

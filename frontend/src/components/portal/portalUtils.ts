/**
 * Shared utility helpers for MEKAGREEN Portal shells (Farmer, Buyer, Admin).
 */

/**
 * Extracts clean 2-character avatar initials from a user's full name.
 * Strips parenthetical tags / punctuation (e.g. "Nguyễn Văn Tám (QA)" -> "NT")
 * so avatars never render broken punctuation like "N(" or "T(".
 */
export function getPortalUserInitials(name: string | null | undefined, fallback: string): string {
  if (!name?.trim()) return fallback

  const cleaned = name
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .trim()

  const parts = cleaned.split(/\s+/).filter(Boolean)
  if (parts.length === 0) return fallback
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase()
}

/**
 * Vietnamese search normalization and matching utilities.
 * Pure TypeScript implementation - zero external dependencies.
 */

/**
 * Normalizes Vietnamese text by:
 * 1. Handling đ/Đ explicitly to 'd'
 * 2. Decomposing unicode diacritics via NFD
 * 3. Removing combining diacritical marks (\u0300-\u036f)
 * 4. Lowercasing
 * 5. Trimming and collapsing multiple spaces to a single space
 */
export function normalizeVietnameseSearch(text: string | null | undefined): string {
  if (!text) {
    return ''
  }

  return text
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ')
}

/**
 * Checks if all words in search query match within the combined target fields.
 * Supports tokenized search: every token in the query must be found in at least one of the fields.
 */
export function matchesSearchQuery(
  query: string,
  searchableFields: Array<string | undefined | null>
): boolean {
  const normalizedQuery = normalizeVietnameseSearch(query)
  if (!normalizedQuery) {
    return true
  }

  const queryTokens = normalizedQuery.split(' ').filter(Boolean)
  const combinedTargetText = searchableFields
    .map((field) => normalizeVietnameseSearch(field))
    .filter(Boolean)
    .join(' ')

  return queryTokens.every((token) => combinedTargetText.includes(token))
}

/**
 * Filters an array of items by search query across fields extracted by fieldExtractor.
 */
export function filterItemsBySearch<T>(
  items: T[],
  query: string,
  fieldExtractor: (item: T) => Array<string | undefined | null>
): T[] {
  if (!query.trim()) {
    return items
  }

  return items.filter((item) => matchesSearchQuery(query, fieldExtractor(item)))
}


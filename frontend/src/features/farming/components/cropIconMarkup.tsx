import { isValidElement, type ReactNode } from 'react'
import { CropCatalogIcon } from './CropCatalogIcon'

const SVG_MARKUP_CACHE = new Map<string, string>()

const SVG_ATTR_MAP: Record<string, string> = {
  className: 'class',
  strokeWidth: 'stroke-width',
  strokeLinecap: 'stroke-linecap',
  strokeLinejoin: 'stroke-linejoin',
  strokeDasharray: 'stroke-dasharray',
  strokeOpacity: 'stroke-opacity',
  fillOpacity: 'fill-opacity',
  fillRule: 'fill-rule',
  clipRule: 'clip-rule',
  stopColor: 'stop-color',
  stopOpacity: 'stop-opacity',
  viewBox: 'viewBox',
}

function escapeAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

function toStyleString(styleObj: Record<string, string | number | undefined>): string {
  return Object.entries(styleObj)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${k.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)}:${String(v)}`)
    .join(';')
}

function serializeSvgNode(node: ReactNode): string {
  if (node === null || node === undefined || typeof node === 'boolean') return ''
  if (typeof node === 'string' || typeof node === 'number') return escapeAttr(String(node))
  if (Array.isArray(node)) return node.map(serializeSvgNode).join('')
  if (!isValidElement(node)) return ''

  const tag = node.type
  if (typeof tag !== 'string') return ''

  const props = (node.props ?? {}) as Record<string, unknown>
  const attrs: string[] = []

  for (const [rawKey, val] of Object.entries(props)) {
    if (rawKey === 'children' || rawKey === 'key' || val === undefined || val === null || val === false) {
      continue
    }
    if (rawKey === 'style' && typeof val === 'object') {
      const css = toStyleString(val as Record<string, string | number | undefined>)
      if (css) attrs.push(`style="${escapeAttr(css)}"`)
      continue
    }
    const attrName =
      SVG_ATTR_MAP[rawKey] ??
      (rawKey.startsWith('aria-') || rawKey.startsWith('data-')
        ? rawKey
        : rawKey.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`))
    if (val === true) {
      attrs.push(`${attrName}="true"`)
    } else if (typeof val === 'string' || typeof val === 'number') {
      if (attrName === 'class' && val === '') continue
      attrs.push(`${attrName}="${escapeAttr(String(val))}"`)
    }
  }

  const childrenHtml = serializeSvgNode(props.children as ReactNode)
  const attrSuffix = attrs.length > 0 ? ` ${attrs.join(' ')}` : ''
  return childrenHtml ? `<${tag}${attrSuffix}>${childrenHtml}</${tag}>` : `<${tag}${attrSuffix}/>`
}

/**
 * Render an existing CropCatalogIcon SVG as static HTML markup for Leaflet `L.divIcon`.
 * Reuses the exact 52-icon vector source directly without bundling `react-dom/server` (~350 kB saved).
 */
export function renderCropCatalogIconMarkup(slug: string, sizePx = 20): string {
  const key = `${slug}:${sizePx}`
  const cached = SVG_MARKUP_CACHE.get(key)
  if (cached) return cached

  const element = CropCatalogIcon({
    slug,
    width: sizePx,
    height: sizePx,
    className: '',
    style: { width: `${sizePx}px`, height: `${sizePx}px`, display: 'block', flexShrink: 0 },
  })
  const markup = serializeSvgNode(element)
  SVG_MARKUP_CACHE.set(key, markup)
  return markup
}

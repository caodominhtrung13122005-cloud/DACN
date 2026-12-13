import { useEffect, useRef } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  buildCleanFarmingAiPrompt,
  SOUTHERN_CROP_CATALOG,
} from '../../data/farming/cropCatalog'
import { useMekaAiChat } from '../../features/meka-ai/MekaAiChatContext'

function parsePositiveInt(raw: string | null): number | null {
  if (!raw) return null
  const num = Number(raw)
  return Number.isInteger(num) && num > 0 ? num : null
}

/**
 * Compatibility redirect for retired standalone AI routes (/farming-solutions/ai, /smartfarm-3d).
 * Preserves crop/topic/portal/conversation query params, opens the unified Floating Widget
 * without auto-sending, and redirects cleanly to /farming-solutions without 404.
 */
export function LegacyMekaAiRedirect() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const { openChat, openChatWithPrompt } = useMekaAiChat()
  const handledRef = useRef(false)

  useEffect(() => {
    if (handledRef.current) return
    handledRef.current = true

    const rawSlug = searchParams.get('cropSlug')?.trim() || ''
    const rawCropName = searchParams.get('cropName')?.trim() || ''
    const selectedTopic = searchParams.get('selectedTopic')?.trim() || ''
    const conversationId = parsePositiveInt(
      searchParams.get('conversation_id') ?? searchParams.get('conversationId')
    )
    const productionAreaId = parsePositiveInt(searchParams.get('productionAreaId'))
    const cropSeasonId = parsePositiveInt(searchParams.get('cropSeasonId'))
    const buyerDemandId = parsePositiveInt(searchParams.get('buyerDemandId'))

    const matchedCrop = rawSlug
      ? SOUTHERN_CROP_CATALOG.find(
          (c) =>
            c.slug === rawSlug ||
            (rawSlug === 'buoi-da-xanh' && c.slug === 'buoi')
        )
      : undefined
    const resolvedCropName = rawCropName || matchedCrop?.name || ''

    if (
      conversationId ||
      resolvedCropName ||
      rawSlug ||
      selectedTopic ||
      productionAreaId ||
      cropSeasonId ||
      buyerDemandId
    ) {
      openChatWithPrompt({
        cropSlug: rawSlug || undefined,
        cropName: resolvedCropName || undefined,
        productionAreaId: productionAreaId ?? undefined,
        cropSeasonId: cropSeasonId ?? undefined,
        buyerDemandId: buyerDemandId ?? undefined,
        conversationId: conversationId ?? undefined,
        prompt:
          !conversationId && (resolvedCropName || selectedTopic)
            ? buildCleanFarmingAiPrompt(
                resolvedCropName || 'cây trồng Nam Bộ',
                selectedTopic || 'planting_care'
              )
            : undefined,
      })
    } else {
      openChat()
    }

    navigate('/farming-solutions', { replace: true })
  }, [navigate, openChat, openChatWithPrompt, searchParams])

  return null
}

export default LegacyMekaAiRedirect

<?php

namespace App\Http\Resources;

use App\Models\PurchaseProposal;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Purchase proposal resource for authenticated Buyer (sender) or Farmer (recipient).
 * Strictly hides private exact GPS when is_gps_public = false, private season yield,
 * and NEVER leaks counterparty phone/Zalo/Facebook/email.
 *
 * @mixin \App\Models\PurchaseProposal
 */
class PurchaseProposalResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $listing = $this->relationLoaded('listing') ? $this->listing : null;
        $season = $listing && $listing->relationLoaded('cropSeason') ? $listing->cropSeason : null;
        $area = $season && $season->relationLoaded('productionArea') ? $season->productionArea : null;
        $commune = $area && $area->relationLoaded('commune') ? $area->commune : null;
        $province = $commune && $commune->relationLoaded('parent') ? $commune->parent : null;

        $farmerProfile = $this->relationLoaded('farmer') && $this->farmer?->relationLoaded('farmerProfile')
            ? $this->farmer->farmerProfile
            : null;
        $buyerProfile = $this->relationLoaded('buyer') && $this->buyer?->relationLoaded('buyerProfile')
            ? $this->buyer->buyerProfile
            : null;
        $agreement = $this->relationLoaded('agreement') ? $this->agreement : null;

        $gpsPublic = $area ? (bool) $area->is_gps_public : false;

        $proposedCenti = (int) round(((float) $this->proposed_quantity_kg) * 100);
        $expectedCenti = $listing ? (int) round(((float) $listing->expected_quantity_kg) * 100) : 0;
        $committedCenti = $listing ? (int) round(((float) $listing->committed_quantity_kg) * 100) : 0;
        $reservedCenti = $listing ? (int) round(((float) $listing->reserved_quantity_kg) * 100) : 0;
        $availableCenti = $expectedCenti - $committedCenti - $reservedCenti;
        $uncommittedCenti = $expectedCenti - $committedCenti;

        $isPending = $this->status === PurchaseProposal::STATUS_PENDING;
        $temporarilyBlockedByReserve = $isPending
            && $listing !== null
            && $proposedCenti > $availableCenti
            && $proposedCenti <= $uncommittedCenti;

        return [
            'id' => $this->id,
            'listing_id' => $this->listing_id,
            'buyer_id' => $this->buyer_id,
            'farmer_id' => $this->farmer_id,
            'proposed_quantity_kg' => number_format((float) $this->proposed_quantity_kg, 2, '.', ''),
            'proposed_price' => $this->proposed_price,
            'pickup_date' => $this->pickup_date?->format('Y-m-d'),
            'pickup_method' => $this->pickup_method,
            'note' => $this->note,
            'status' => $this->status,
            'decision_reason' => $this->expired_reason,
            'expired_reason' => $this->expired_reason,
            'responded_at' => $this->responded_at?->toIso8601String(),
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
            'can_accept_now' => $isPending && $listing !== null && $availableCenti >= $proposedCenti,
            'temporarily_blocked_by_reserve' => $temporarilyBlockedByReserve,
            'listing_summary' => $listing ? [
                'id' => $listing->id,
                'code' => $listing->code,
                'trace_code' => $listing->trace_code,
                'crop_name' => $season?->crop_name,
                'variety' => $season?->variety,
                'category' => $season?->category,
                'expected_quantity_kg' => number_format((float) $listing->expected_quantity_kg, 2, '.', ''),
                'reserved_quantity_kg' => number_format((float) $listing->reserved_quantity_kg, 2, '.', ''),
                'committed_quantity_kg' => number_format((float) $listing->committed_quantity_kg, 2, '.', ''),
                'available_quantity_kg' => number_format((float) $listing->available_quantity_kg, 2, '.', ''),
                'expected_harvest_date' => $listing->expected_harvest_date?->format('Y-m-d'),
                'packaging_spec' => $listing->packaging_spec,
                'reference_price' => $listing->reference_price,
                'status' => $listing->status,
                'moderation_status' => $listing->moderation_status,
                'location' => [
                    'province_code' => $province?->code,
                    'province_name' => $province?->name,
                    'commune_code' => $commune?->code,
                    'commune_name' => $commune?->name,
                    'is_gps_public' => $gpsPublic,
                    'display_latitude' => $gpsPublic ? $area?->exact_latitude : $commune?->centroid_latitude,
                    'display_longitude' => $gpsPublic ? $area?->exact_longitude : $commune?->centroid_longitude,
                ],
            ] : null,
            'farmer_summary' => [
                'farm_name' => $farmerProfile?->farm_name ?: 'Nhà vườn đã công bố nguồn cung',
                'farming_standard' => $area?->farming_standard,
            ],
            'buyer_summary' => [
                'company_name' => $buyerProfile?->company_name ?: 'Đơn vị thu mua',
                'buyer_type' => $buyerProfile?->buyer_type,
            ],
            'agreement_summary' => $agreement ? [
                'id' => $agreement->id,
                'code' => $agreement->code,
                'status' => $agreement->status,
                'farmer_confirmed_at' => $agreement->farmer_confirmed_at?->toIso8601String(),
                'buyer_confirmed_at' => $agreement->buyer_confirmed_at?->toIso8601String(),
                'confirmed_at' => $agreement->confirmed_at?->toIso8601String(),
            ] : null,
        ];
    }
}

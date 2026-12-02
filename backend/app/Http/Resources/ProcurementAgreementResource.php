<?php

namespace App\Http\Resources;

use App\Models\ProcurementAgreement;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Procurement agreement resource for the two participating parties (Farmer and Buyer).
 * Strictly hides private GPS (BR-033b) and NEVER embeds direct contact phone/Zalo/Facebook;
 * parties must explicitly call POST /api/agreements/{id}/contact-access after dual confirmation.
 *
 * @mixin \App\Models\ProcurementAgreement
 */
class ProcurementAgreementResource extends JsonResource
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

        $gpsPublic = $area ? (bool) $area->is_gps_public : false;

        return [
            'id' => $this->id,
            'code' => $this->code,
            'proposal_id' => $this->proposal_id,
            'listing_id' => $this->listing_id,
            'farmer_id' => $this->farmer_id,
            'buyer_id' => $this->buyer_id,
            'agreed_crop_name' => $this->agreed_crop_name,
            'agreed_variety' => $this->agreed_variety,
            'agreed_quantity_kg' => number_format((float) $this->agreed_quantity_kg, 2, '.', ''),
            'agreed_price' => $this->agreed_price,
            'agreed_pickup_date' => $this->agreed_pickup_date?->format('Y-m-d'),
            'agreed_pickup_method' => $this->agreed_pickup_method,
            'agreed_packaging' => $this->agreed_packaging,
            'agreed_notes' => $this->agreed_notes,
            'farmer_confirmed_at' => $this->farmer_confirmed_at?->toIso8601String(),
            'buyer_confirmed_at' => $this->buyer_confirmed_at?->toIso8601String(),
            'confirmed_at' => $this->confirmed_at?->toIso8601String(),
            'farmer_completed_at' => $this->farmer_completed_at?->toIso8601String(),
            'buyer_completed_at' => $this->buyer_completed_at?->toIso8601String(),
            'completed_at' => $this->completed_at?->toIso8601String(),
            'completed_by_user_id' => $this->completed_by_user_id,
            'status' => $this->status,
            'cancelled_by' => $this->cancelled_by,
            'cancelled_by_user_id' => $this->cancelled_by_user_id,
            'cancellation_reason' => $this->cancellation_reason,
            'cancellation_note' => $this->cancellation_note,
            'cancelled_at' => $this->cancelled_at?->toIso8601String(),
            'can_access_contact' => $this->isDualConfirmed(),
            'disclaimer' => ProcurementAgreement::DISCLAIMER_VI,
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
            'listing_summary' => $listing ? [
                'id' => $listing->id,
                'code' => $listing->code,
                'expected_quantity_kg' => number_format((float) $listing->expected_quantity_kg, 2, '.', ''),
                'reserved_quantity_kg' => number_format((float) $listing->reserved_quantity_kg, 2, '.', ''),
                'committed_quantity_kg' => number_format((float) $listing->committed_quantity_kg, 2, '.', ''),
                'available_quantity_kg' => number_format((float) $listing->available_quantity_kg, 2, '.', ''),
                'status' => $listing->status,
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
        ];
    }
}

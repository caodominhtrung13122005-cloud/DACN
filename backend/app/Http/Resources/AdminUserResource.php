<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Safe Admin User Resource for account management.
 * Exposes administrative identity, organization summary, and province/commune location
 * while omitting password hashes, tokens, private farm GPS, and private off-platform channels.
 *
 * @mixin \App\Models\User
 */
class AdminUserResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $farmerProfile = $this->relationLoaded('farmerProfile') ? $this->farmerProfile : null;
        $buyerProfile = $this->relationLoaded('buyerProfile') ? $this->buyerProfile : null;

        $commune = $this->isFarmer()
            ? ($farmerProfile && $farmerProfile->relationLoaded('commune') ? $farmerProfile->commune : null)
            : ($buyerProfile && $buyerProfile->relationLoaded('commune') ? $buyerProfile->commune : null);
        $province = $commune && $commune->relationLoaded('parent') ? $commune->parent : null;

        return [
            'id' => $this->id,
            'full_name' => $this->full_name,
            'phone' => $this->phone,
            'email' => $this->email,
            'role' => $this->role,
            'account_type' => $this->account_type,
            'status' => $this->status,
            'is_profile_completed' => $this->is_profile_completed,
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
            'organization_name' => $this->isFarmer()
                ? ($farmerProfile?->farm_name ?: null)
                : ($buyerProfile?->company_name ?: null),
            'buyer_type' => $this->isBuyer() ? $buyerProfile?->buyer_type : null,
            'tax_code' => $this->isBuyer() ? $buyerProfile?->tax_code : null,
            'target_crops' => $this->isBuyer() ? $buyerProfile?->target_crops : null,
            'warehouse_info' => $this->isBuyer() ? $buyerProfile?->warehouse_info : null,
            'location' => [
                'province_code' => $province?->code,
                'province_name' => $province?->name,
                'commune_code' => $commune?->code,
                'commune_name' => $commune?->name,
            ],
        ];
    }
}

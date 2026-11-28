<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin \App\Models\BuyerDemand
 */
class BuyerDemandResource extends JsonResource
{
    /**
     * Transform BuyerDemand cleanly without leaking personal Buyer contact details
     * to other users; includes moderation fields only for owning Buyer or Admin.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $user = $request->user();
        $canViewModerationDetails = $user !== null
            && ($user->isAdmin() || $user->id === $this->buyer_id);

        $buyerProfile = $this->relationLoaded('buyer') && $this->buyer?->relationLoaded('buyerProfile')
            ? $this->buyer->buyerProfile
            : null;

        return [
            'id' => $this->id,
            'code' => $this->code,
            'buyer_id' => $this->buyer_id,
            'buyer_organization' => [
                'display_name' => $buyerProfile?->company_name ?: "Đối tác thu mua #{$this->buyer_id}",
                'buyer_type' => $buyerProfile?->buyer_type,
            ],
            'crop_id' => $this->crop_id,
            'crop_source_mode' => $this->crop_id !== null ? 'LIBRARY' : 'CUSTOM',
            'title' => $this->title,
            'crop_name' => $this->crop_name,
            'variety' => $this->variety,
            'category' => $this->category,
            'required_quantity_kg' => number_format((float) $this->required_quantity_kg, 2, '.', ''),
            'province_code' => $this->province_code,
            'commune_code' => $this->commune_code,
            'province' => $this->whenLoaded('province', function () {
                return $this->province ? [
                    'code' => $this->province->code,
                    'name' => $this->province->name,
                ] : null;
            }),
            'commune' => $this->whenLoaded('commune', function () {
                return $this->commune ? [
                    'code' => $this->commune->code,
                    'name' => $this->commune->name,
                    'parent_code' => $this->commune->parent_code,
                ] : null;
            }),
            'needed_from_date' => $this->needed_from_date?->format('Y-m-d'),
            'needed_to_date' => $this->needed_to_date?->format('Y-m-d'),
            'quality_requirements' => $this->quality_requirements,
            'pickup_method' => $this->pickup_method,
            'reference_price' => $this->reference_price,
            'notes' => $this->notes,
            'status' => $this->status,
            'moderation_status' => $this->moderation_status,
            'moderated_at' => $this->when($canViewModerationDetails, $this->moderated_at?->toIso8601String()),
            'moderation_note' => $this->when($canViewModerationDetails, $this->moderation_note),
            'moderation_history' => $this->when(
                $user !== null && $user->isAdmin() && $this->relationLoaded('moderationLogs'),
                fn () => $this->moderationLogs->map(fn ($log) => [
                    'id' => $log->id,
                    'action' => $log->action,
                    'reason' => $log->reason,
                    'admin_name' => $log->relationLoaded('admin') ? $log->admin?->full_name : null,
                    'created_at' => $log->created_at?->toIso8601String(),
                ])->values()->all()
            ),
            'published_at' => $this->published_at?->toIso8601String(),
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}

<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Add dual-party completion timestamps to procurement_agreements.
     * Status transitions from CONFIRMED to COMPLETED strictly after BOTH Farmer and Buyer confirm completion.
     */
    public function up(): void
    {
        Schema::table('procurement_agreements', function (Blueprint $table) {
            $table->timestamp('farmer_completed_at')->nullable()->after('confirmed_at');
            $table->timestamp('buyer_completed_at')->nullable()->after('farmer_completed_at');
        });

        // Backfill any historical COMPLETED records defensively before applying the CHECK constraint
        DB::statement(
            "UPDATE procurement_agreements SET farmer_completed_at = COALESCE(farmer_completed_at, completed_at), buyer_completed_at = COALESCE(buyer_completed_at, completed_at) WHERE status = 'COMPLETED'"
        );

        DB::statement(
            "ALTER TABLE procurement_agreements ADD CONSTRAINT chk_agreement_dual_completion CHECK ((status = 'COMPLETED' AND farmer_completed_at IS NOT NULL AND buyer_completed_at IS NOT NULL) OR (status != 'COMPLETED'))"
        );
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        DB::statement('ALTER TABLE procurement_agreements DROP CHECK chk_agreement_dual_completion');

        Schema::table('procurement_agreements', function (Blueprint $table) {
            $table->dropColumn(['farmer_completed_at', 'buyer_completed_at']);
        });
    }
};

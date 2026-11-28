<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Add COMPLETED terminal state and completion audit metadata to procurement_agreements.
     * Strictly additive: preserves all existing columns, triggers, and CHECK constraints.
     */
    public function up(): void
    {
        DB::statement(
            "ALTER TABLE procurement_agreements MODIFY COLUMN status ENUM('PENDING_CONFIRMATION', 'CONFIRMED', 'COMPLETED', 'CANCELLED') NOT NULL DEFAULT 'PENDING_CONFIRMATION'"
        );

        Schema::table('procurement_agreements', function (Blueprint $table) {
            $table->timestamp('completed_at')->nullable()->after('confirmed_at');
            $table->foreignId('completed_by_user_id')
                ->nullable()
                ->after('completed_at')
                ->constrained('users')
                ->onDelete('restrict');
        });

        DB::statement(
            "ALTER TABLE procurement_agreements ADD CONSTRAINT chk_agreement_completed_state CHECK ((status = 'COMPLETED' AND farmer_confirmed_at IS NOT NULL AND buyer_confirmed_at IS NOT NULL AND confirmed_at IS NOT NULL AND completed_at IS NOT NULL AND completed_by_user_id IS NOT NULL) OR (status != 'COMPLETED'))"
        );
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        DB::statement('ALTER TABLE procurement_agreements DROP CHECK chk_agreement_completed_state');

        Schema::table('procurement_agreements', function (Blueprint $table) {
            $table->dropForeign(['completed_by_user_id']);
            $table->dropColumn(['completed_at', 'completed_by_user_id']);
        });

        DB::statement(
            "ALTER TABLE procurement_agreements MODIFY COLUMN status ENUM('PENDING_CONFIRMATION', 'CONFIRMED', 'CANCELLED') NOT NULL DEFAULT 'PENDING_CONFIRMATION'"
        );
    }
};

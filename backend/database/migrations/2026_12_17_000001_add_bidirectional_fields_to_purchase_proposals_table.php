<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('purchase_proposals', function (Blueprint $table) {
            $table->unsignedBigInteger('buyer_demand_id')
                ->nullable()
                ->after('listing_id');
            $table->string('initiated_by', 16)
                ->default('BUYER')
                ->after('farmer_id');

            $table->foreign('buyer_demand_id', 'fk_purchase_proposals_buyer_demand_id')
                ->references('id')
                ->on('buyer_demands')
                ->nullOnDelete();

            $table->index(['buyer_demand_id', 'status'], 'idx_purchase_proposals_demand_status');
            $table->index(['initiated_by', 'status'], 'idx_purchase_proposals_initiator_status');
        });
    }

    public function down(): void
    {
        Schema::table('purchase_proposals', function (Blueprint $table) {
            $table->dropForeign('fk_purchase_proposals_buyer_demand_id');
            $table->dropIndex('idx_purchase_proposals_demand_status');
            $table->dropIndex('idx_purchase_proposals_initiator_status');
            $table->dropColumn(['buyer_demand_id', 'initiated_by']);
        });
    }
};

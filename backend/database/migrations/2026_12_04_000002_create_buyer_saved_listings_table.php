<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('buyer_saved_listings', function (Blueprint $table) {
            $table->id();
            $table->foreignId('buyer_id')
                ->constrained('users')
                ->cascadeOnDelete();
            $table->foreignId('harvest_listing_id')
                ->constrained('harvest_listings')
                ->cascadeOnDelete();
            $table->string('note', 255)->nullable();
            $table->timestamps();

            $table->unique(['buyer_id', 'harvest_listing_id'], 'buyer_saved_listings_unique_pair');
            $table->index(['buyer_id', 'created_at'], 'buyer_saved_listings_buyer_created_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('buyer_saved_listings');
    }
};

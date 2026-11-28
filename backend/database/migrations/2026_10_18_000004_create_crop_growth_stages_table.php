<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     * Creates crop_growth_stages table representing standard phenological development phases.
     */
    public function up(): void
    {
        Schema::create('crop_growth_stages', function (Blueprint $table) {
            $table->id();
            $table->foreignId('crop_id')
                ->constrained('crops')
                ->onDelete('cascade');
            $table->string('stage_code', 50);
            $table->string('stage_name', 100);
            $table->unsignedSmallInteger('order_index')->default(0);
            $table->string('approximate_duration_days', 50)->nullable();
            $table->text('description')->nullable();
            $table->json('key_care_tasks')->nullable();
            $table->json('sensitive_issues')->nullable();
            $table->timestamps();

            $table->index(['crop_id', 'order_index'], 'idx_stages_crop_order');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('crop_growth_stages');
    }
};


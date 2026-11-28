<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     * Pivot table associating crops with their verified agricultural knowledge sources.
     */
    public function up(): void
    {
        Schema::create('crop_knowledge_sources', function (Blueprint $table) {
            $table->id();
            $table->foreignId('crop_id')
                ->constrained('crops')
                ->onDelete('cascade');
            $table->foreignId('knowledge_source_id')
                ->constrained('knowledge_sources')
                ->onDelete('cascade');
            $table->timestamps();

            $table->unique(['crop_id', 'knowledge_source_id'], 'uq_crop_knowledge_source');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('crop_knowledge_sources');
    }
};


<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     * Creates knowledge_sources table for validated agricultural reference documents.
     */
    public function up(): void
    {
        Schema::create('knowledge_sources', function (Blueprint $table) {
            $table->id();
            $table->string('code', 50)->unique();
            $table->string('title', 255);
            $table->string('author_organization', 200);
            $table->string('publisher', 200);
            $table->string('legal_decision_no', 100)->nullable();
            $table->string('url', 255)->nullable();
            $table->date('accessed_at')->nullable();
            $table->string('scope', 150)->default('SOUTHERN_VIETNAM_ONLY');
            $table->json('supported_topics')->nullable();
            $table->json('unsupported_topics')->nullable();
            $table->timestamps();

            $table->index('code', 'idx_knowledge_sources_code');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('knowledge_sources');
    }
};


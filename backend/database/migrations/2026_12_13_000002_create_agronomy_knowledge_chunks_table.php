<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('agronomy_knowledge_chunks', function (Blueprint $table) {
            $table->id();
            $table->string('chunk_code', 100)->unique();
            $table->foreignId('crop_id')
                ->nullable()
                ->constrained('crops')
                ->nullOnDelete();

            $table->string('crop_slug', 100)->index();
            $table->string('category_key', 50)->default('other')->index();
            $table->string('topic_key', 50)->index();
            $table->string('stage_code', 50)->nullable();
            $table->string('region_scope', 80)->default('Nam Bộ');
            $table->string('variety_scope', 120)->nullable();
            $table->json('intent_tags')->nullable();

            $table->string('title', 220);
            $table->text('content');
            $table->text('search_text_ascii');
            $table->json('structured_metrics')->nullable();

            $table->foreignId('knowledge_source_id')
                ->nullable()
                ->constrained('knowledge_sources')
                ->nullOnDelete();
            $table->string('source_section_ref', 200)->nullable();

            $table->char('content_hash', 64)->index();
            $table->unsignedSmallInteger('version')->default(1);
            $table->foreignId('parent_chunk_id')
                ->nullable()
                ->constrained('agronomy_knowledge_chunks')
                ->nullOnDelete();

            // Strict governance: every new/edited/imported chunk starts in draft until explicitly verified
            $table->enum('verification_status', ['draft', 'source_checked', 'verified', 'archived'])
                ->default('draft')
                ->index();
            $table->boolean('is_active')->default(true);
            $table->unsignedTinyInteger('priority_weight')->default(50);

            $table->foreignId('created_by')
                ->nullable()
                ->constrained('users')
                ->nullOnDelete();
            $table->foreignId('reviewed_by')
                ->nullable()
                ->constrained('users')
                ->nullOnDelete();
            $table->timestamp('reviewed_at')->nullable();
            $table->timestamp('archived_at')->nullable();
            $table->timestamps();

            $table->index(['crop_slug', 'verification_status', 'is_active'], 'idx_akc_crop_status_active');
            $table->index(['topic_key', 'verification_status', 'is_active'], 'idx_akc_topic_status_active');
            $table->fullText(['title', 'search_text_ascii'], 'idx_agronomy_chunks_ft');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('agronomy_knowledge_chunks');
    }
};

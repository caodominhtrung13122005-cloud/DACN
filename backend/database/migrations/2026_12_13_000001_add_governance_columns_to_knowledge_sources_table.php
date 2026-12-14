<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('knowledge_sources', function (Blueprint $table) {
            $table->enum('source_tier', [
                'legal_decision',
                'research_institute',
                'extension_center',
                'university_reference',
            ])->default('research_institute')->after('scope');

            $table->string('version_label', 40)->nullable()->after('source_tier');
            $table->char('document_hash', 64)->nullable()->unique()->after('version_label');
            $table->char('content_hash', 64)->nullable()->index()->after('document_hash');
            $table->date('effective_date')->nullable()->after('content_hash');

            $table->foreignId('superseded_by_id')
                ->nullable()
                ->after('effective_date')
                ->constrained('knowledge_sources')
                ->nullOnDelete();

            // Strict governance: never mark newly inserted or unaudited sources as verified by default
            $table->enum('verification_status', ['draft', 'verified', 'archived'])
                ->default('draft')
                ->after('superseded_by_id')
                ->index();

            $table->foreignId('verified_by')
                ->nullable()
                ->after('verification_status')
                ->constrained('users')
                ->nullOnDelete();

            $table->timestamp('verified_at')->nullable()->after('verified_by');
            $table->string('verification_notes', 500)->nullable()->after('verified_at');
        });
    }

    public function down(): void
    {
        Schema::table('knowledge_sources', function (Blueprint $table) {
            $table->dropForeign(['superseded_by_id']);
            $table->dropForeign(['verified_by']);
            $table->dropUnique(['document_hash']);
            $table->dropIndex(['content_hash']);
            $table->dropIndex(['verification_status']);

            $table->dropColumn([
                'source_tier',
                'version_label',
                'document_hash',
                'content_hash',
                'effective_date',
                'superseded_by_id',
                'verification_status',
                'verified_by',
                'verified_at',
                'verification_notes',
            ]);
        });
    }
};

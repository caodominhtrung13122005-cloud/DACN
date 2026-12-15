<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('agronomy_knowledge_chunks', function (Blueprint $table): void {
            $table->timestamp('content_verified_at')
                ->nullable()
                ->after('reviewed_at')
                ->index('akc_content_verified_at_idx');
            $table->foreignId('content_verified_by')
                ->nullable()
                ->after('content_verified_at')
                ->constrained('users')
                ->nullOnDelete();
            $table->string('content_verified_by_name', 150)
                ->nullable()
                ->after('content_verified_by');
            $table->text('content_verified_excerpt')
                ->nullable()
                ->after('content_verified_by_name');
        });
    }

    public function down(): void
    {
        Schema::table('agronomy_knowledge_chunks', function (Blueprint $table): void {
            $table->dropForeign(['content_verified_by']);
            $table->dropIndex('akc_content_verified_at_idx');
            $table->dropColumn([
                'content_verified_at',
                'content_verified_by',
                'content_verified_by_name',
                'content_verified_excerpt',
            ]);
        });
    }
};

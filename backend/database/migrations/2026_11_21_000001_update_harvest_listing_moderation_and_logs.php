<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     * Pre-moderation workflow for harvest_listings:
     * New listings default to PENDING; only Admin approval allows publication.
     */
    public function up(): void
    {
        DB::statement(
            "ALTER TABLE harvest_listings MODIFY COLUMN moderation_status ENUM('PENDING', 'APPROVED', 'REJECTED', 'FLAGGED', 'HIDDEN') NOT NULL DEFAULT 'PENDING'"
        );

        Schema::table('harvest_listings', function (Blueprint $table) {
            $table->foreignId('moderated_by')
                ->nullable()
                ->after('moderation_status')
                ->constrained('users', 'id', 'fk_listings_moderator')
                ->onDelete('set null');
            $table->timestamp('moderated_at')->nullable()->after('moderated_by');
            $table->string('moderation_note', 255)->nullable()->after('moderated_at');

            $table->index(['moderation_status', 'created_at'], 'idx_listings_moderation_queue');
        });

        DB::statement(
            "ALTER TABLE harvest_listings ADD CONSTRAINT chk_listing_moderation_published CHECK ((moderation_status IN ('PENDING', 'REJECTED') AND published_at IS NULL) OR (moderation_status IN ('APPROVED', 'FLAGGED', 'HIDDEN')))"
        );
        DB::statement(
            "ALTER TABLE harvest_listings ADD CONSTRAINT chk_listing_rejection_reason CHECK ((moderation_status != 'REJECTED') OR (moderated_at IS NOT NULL AND moderation_note IS NOT NULL AND CHAR_LENGTH(TRIM(moderation_note)) > 0))"
        );

        DB::statement(
            "ALTER TABLE moderation_logs MODIFY COLUMN action ENUM('APPROVE_LISTING', 'REJECT_LISTING', 'HIDE', 'RESTORE', 'FLAG', 'APPROVE_DOC', 'REJECT_DOC', 'SUSPEND_USER') NOT NULL"
        );
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        DB::statement('ALTER TABLE harvest_listings DROP CHECK chk_listing_rejection_reason');
        DB::statement('ALTER TABLE harvest_listings DROP CHECK chk_listing_moderation_published');

        Schema::table('harvest_listings', function (Blueprint $table) {
            $table->dropIndex('idx_listings_moderation_queue');
            $table->dropForeign('fk_listings_moderator');
            $table->dropColumn(['moderated_by', 'moderated_at', 'moderation_note']);
        });

        DB::table('harvest_listings')
            ->whereIn('moderation_status', ['PENDING', 'REJECTED'])
            ->update(['moderation_status' => 'HIDDEN']);

        DB::statement(
            "ALTER TABLE harvest_listings MODIFY COLUMN moderation_status ENUM('APPROVED', 'FLAGGED', 'HIDDEN') NOT NULL DEFAULT 'APPROVED'"
        );

        DB::statement(
            "ALTER TABLE moderation_logs MODIFY COLUMN action ENUM('HIDE', 'RESTORE', 'FLAG', 'APPROVE_DOC', 'REJECT_DOC', 'SUSPEND_USER') NOT NULL"
        );
    }
};

<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('portal_notifications')) {
            return;
        }

        Schema::create('portal_notifications', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('role', 20);
            $table->string('type', 60);
            $table->string('severity', 20)->default('INFO');
            $table->string('title', 180);
            $table->string('body', 500);
            $table->string('action_url', 255)->nullable();
            $table->string('entity_type', 60)->nullable();
            $table->unsignedBigInteger('entity_id')->nullable();
            $table->string('dedup_key', 120)->nullable();
            $table->json('meta')->nullable();
            $table->timestamp('read_at')->nullable();
            $table->timestamps();

            $table->index(['user_id', 'read_at', 'created_at'], 'idx_portal_notif_user_read_created');
            $table->index(['user_id', 'created_at'], 'idx_portal_notif_user_created');
            $table->unique(['user_id', 'dedup_key'], 'uniq_portal_notif_user_dedup');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('portal_notifications');
    }
};

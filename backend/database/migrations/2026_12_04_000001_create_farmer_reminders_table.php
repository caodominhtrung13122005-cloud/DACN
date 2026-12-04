<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('farmer_reminders')) {
            return;
        }

        Schema::create('farmer_reminders', function (Blueprint $table) {
            $table->id();
            $table->foreignId('farmer_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('production_area_id')->nullable()->constrained('production_areas')->nullOnDelete();
            $table->foreignId('crop_season_id')->nullable()->constrained('crop_seasons')->nullOnDelete();
            $table->string('title', 150);
            $table->enum('reminder_type', [
                'WATERING',
                'FERTILIZING',
                'PEST_CONTROL',
                'HARVEST',
                'AGREEMENT',
                'OTHER',
            ])->default('OTHER');
            $table->date('due_date');
            $table->string('due_time', 5)->nullable();
            $table->text('note')->nullable();
            $table->enum('status', ['PENDING', 'DONE', 'DISMISSED'])->default('PENDING');
            $table->timestamp('completed_at')->nullable();
            $table->timestamp('notified_at')->nullable();
            $table->timestamps();

            $table->index(['farmer_id', 'status', 'due_date'], 'idx_farmer_reminders_status_due');
            $table->index(['farmer_id', 'due_date'], 'idx_farmer_reminders_due');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('farmer_reminders');
    }
};

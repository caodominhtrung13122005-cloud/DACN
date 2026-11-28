<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('ai_conversations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('title', 200);
            $table->string('crop_slug', 120)->nullable();
            $table->string('crop_name', 150)->default('Cây trồng Nam Bộ');
            $table->string('category_key', 60)->default('other');
            $table->string('topic_key', 60)->default('planting_care');
            $table->timestamp('last_message_at')->nullable();
            $table->timestamps();

            $table->index(['user_id', 'last_message_at'], 'ai_conversations_user_last_msg_idx');
        });

        Schema::create('ai_messages', function (Blueprint $table) {
            $table->id();
            $table->foreignId('conversation_id')->constrained('ai_conversations')->cascadeOnDelete();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('client_request_id', 64)->nullable();
            $table->text('question');
            $table->string('crop_slug', 120)->nullable();
            $table->string('crop_name', 150)->default('Cây trồng Nam Bộ');
            $table->string('category_key', 60)->default('other');
            $table->string('topic_key', 60)->default('planting_care');
            $table->string('topic_label', 120)->default('Trồng và chăm sóc');
            $table->string('attached_image_name', 255)->nullable();
            $table->json('response_json');
            $table->timestamps();

            $table->index(['conversation_id', 'id'], 'ai_messages_conv_id_idx');
            $table->unique(['user_id', 'client_request_id'], 'ai_messages_user_client_req_unique');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('ai_messages');
        Schema::dropIfExists('ai_conversations');
    }
};

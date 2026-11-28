<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Trigger definitions enforcing Buyer role and administrative unit levels/hierarchy on buyer_demands.
     *
     * @var array<string, string>
     */
    private array $triggerSql = [
        'trg_buyer_demands_bi' => "
            CREATE TRIGGER trg_buyer_demands_bi BEFORE INSERT ON buyer_demands
            FOR EACH ROW
            BEGIN
                IF NOT EXISTS (SELECT 1 FROM users WHERE id = NEW.buyer_id AND role = 'BUYER') THEN
                    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'buyer_demands.buyer_id must reference a BUYER user';
                END IF;
                IF NEW.province_code IS NOT NULL AND NOT EXISTS (SELECT 1 FROM administrative_units WHERE code = NEW.province_code AND level = 'PROVINCE') THEN
                    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'buyer_demands.province_code must reference a PROVINCE administrative unit';
                END IF;
                IF NEW.commune_code IS NOT NULL THEN
                    IF NOT EXISTS (SELECT 1 FROM administrative_units WHERE code = NEW.commune_code AND level = 'COMMUNE') THEN
                        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'buyer_demands.commune_code must reference a COMMUNE administrative unit';
                    END IF;
                    IF NEW.province_code IS NOT NULL AND NOT EXISTS (SELECT 1 FROM administrative_units WHERE code = NEW.commune_code AND parent_code = NEW.province_code) THEN
                        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'buyer_demands.commune_code must belong to the specified province_code';
                    END IF;
                END IF;
            END
        ",
        'trg_buyer_demands_bu' => "
            CREATE TRIGGER trg_buyer_demands_bu BEFORE UPDATE ON buyer_demands
            FOR EACH ROW
            BEGIN
                IF NEW.buyer_id != OLD.buyer_id AND NOT EXISTS (SELECT 1 FROM users WHERE id = NEW.buyer_id AND role = 'BUYER') THEN
                    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'buyer_demands.buyer_id must reference a BUYER user';
                END IF;
                IF NEW.province_code IS NOT NULL AND NOT EXISTS (SELECT 1 FROM administrative_units WHERE code = NEW.province_code AND level = 'PROVINCE') THEN
                    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'buyer_demands.province_code must reference a PROVINCE administrative unit';
                END IF;
                IF NEW.commune_code IS NOT NULL THEN
                    IF NOT EXISTS (SELECT 1 FROM administrative_units WHERE code = NEW.commune_code AND level = 'COMMUNE') THEN
                        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'buyer_demands.commune_code must reference a COMMUNE administrative unit';
                    END IF;
                    IF NEW.province_code IS NOT NULL AND NOT EXISTS (SELECT 1 FROM administrative_units WHERE code = NEW.commune_code AND parent_code = NEW.province_code) THEN
                        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'buyer_demands.commune_code must belong to the specified province_code';
                    END IF;
                END IF;
            END
        ",
    ];

    /**
     * Run the migrations.
     */
    public function up(): void
    {
        DB::statement(
            "ALTER TABLE moderation_logs MODIFY COLUMN target_type ENUM('HARVEST_LISTING', 'PRODUCTION_AREA', 'USER', 'BUYER_DEMAND') NOT NULL"
        );
        DB::statement(
            "ALTER TABLE moderation_logs MODIFY COLUMN action ENUM('APPROVE_LISTING', 'REJECT_LISTING', 'APPROVE_DEMAND', 'REJECT_DEMAND', 'HIDE', 'RESTORE', 'FLAG', 'APPROVE_DOC', 'REJECT_DOC', 'SUSPEND_USER') NOT NULL"
        );

        Schema::create('buyer_demands', function (Blueprint $table) {
            $table->id();
            $table->string('code', 30)->unique();
            $table->foreignId('buyer_id')
                ->constrained('users', 'id', 'fk_buyer_demands_buyer')
                ->onDelete('restrict');
            $table->foreignId('crop_id')
                ->nullable()
                ->constrained('crops', 'id', 'fk_buyer_demands_crop')
                ->onDelete('set null');
            $table->string('title', 150);
            $table->string('crop_name', 100);
            $table->string('variety', 100)->nullable();
            $table->string('category', 50);
            $table->unsignedDecimal('required_quantity_kg', 12, 2);
            $table->string('province_code', 20)->nullable();
            $table->string('commune_code', 20)->nullable();
            $table->date('needed_from_date');
            $table->date('needed_to_date');
            $table->text('quality_requirements')->nullable();
            $table->enum('pickup_method', ['AT_FARM', 'AT_COLLECTION_POINT', 'NEGOTIABLE'])->default('NEGOTIABLE');
            $table->string('reference_price', 100)->nullable();
            $table->text('notes')->nullable();
            $table->enum('status', ['OPEN', 'CLOSED', 'FULFILLED', 'CANCELLED'])->default('OPEN');
            $table->enum('moderation_status', ['PENDING', 'APPROVED', 'REJECTED', 'HIDDEN'])->default('PENDING');
            $table->foreignId('moderated_by')
                ->nullable()
                ->constrained('users', 'id', 'fk_buyer_demands_moderator')
                ->onDelete('set null');
            $table->timestamp('moderated_at')->nullable();
            $table->string('moderation_note', 255)->nullable();
            $table->timestamp('published_at')->nullable();
            $table->timestamps();

            $table->foreign('province_code', 'fk_buyer_demands_province')
                ->references('code')
                ->on('administrative_units')
                ->onDelete('restrict');
            $table->foreign('commune_code', 'fk_buyer_demands_commune')
                ->references('code')
                ->on('administrative_units')
                ->onDelete('restrict');

            $table->index(['status', 'moderation_status', 'needed_from_date', 'needed_to_date'], 'idx_demands_public');
            $table->index(['buyer_id', 'status'], 'idx_demands_buyer');
            $table->index(['moderation_status', 'created_at'], 'idx_demands_mod_queue');
            $table->index(['province_code', 'commune_code'], 'idx_demands_location');
            $table->index(['crop_id', 'category'], 'idx_demands_crop');
        });

        DB::statement('ALTER TABLE buyer_demands ADD CONSTRAINT chk_demand_qty_positive CHECK (required_quantity_kg > 0.00)');
        DB::statement('ALTER TABLE buyer_demands ADD CONSTRAINT chk_demand_dates CHECK (needed_to_date >= needed_from_date)');
        DB::statement("ALTER TABLE buyer_demands ADD CONSTRAINT chk_demand_mod_published CHECK ((moderation_status IN ('PENDING', 'REJECTED') AND published_at IS NULL) OR (moderation_status IN ('APPROVED', 'HIDDEN')))");
        DB::statement("ALTER TABLE buyer_demands ADD CONSTRAINT chk_demand_rejection_reason CHECK ((moderation_status != 'REJECTED') OR (moderated_at IS NOT NULL AND moderation_note IS NOT NULL AND CHAR_LENGTH(TRIM(moderation_note)) > 0))");

        foreach ($this->triggerSql as $name => $sql) {
            DB::unprepared("DROP TRIGGER IF EXISTS `{$name}`");
            DB::unprepared($sql);
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        foreach (array_reverse(array_keys($this->triggerSql)) as $name) {
            DB::unprepared("DROP TRIGGER IF EXISTS `{$name}`");
        }

        Schema::dropIfExists('buyer_demands');

        DB::table('moderation_logs')->where('target_type', 'BUYER_DEMAND')->delete();
        DB::statement(
            "ALTER TABLE moderation_logs MODIFY COLUMN target_type ENUM('HARVEST_LISTING', 'PRODUCTION_AREA', 'USER') NOT NULL"
        );
        DB::statement(
            "ALTER TABLE moderation_logs MODIFY COLUMN action ENUM('APPROVE_LISTING', 'REJECT_LISTING', 'HIDE', 'RESTORE', 'FLAG', 'APPROVE_DOC', 'REJECT_DOC', 'SUSPEND_USER') NOT NULL"
        );
    }
};

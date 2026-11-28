<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Trigger definitions enforcing database-level role and cross-table ownership integrity.
     *
     * @var array<string, string>
     */
    private array $triggerSql = [
        'trg_farmer_profiles_bi' => "
            CREATE TRIGGER trg_farmer_profiles_bi BEFORE INSERT ON farmer_profiles
            FOR EACH ROW
            BEGIN
                IF NOT EXISTS (SELECT 1 FROM users WHERE id = NEW.user_id AND role = 'FARMER') THEN
                    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'farmer_profiles.user_id must reference a FARMER user';
                END IF;
            END
        ",
        'trg_farmer_profiles_bu' => "
            CREATE TRIGGER trg_farmer_profiles_bu BEFORE UPDATE ON farmer_profiles
            FOR EACH ROW
            BEGIN
                IF NEW.user_id != OLD.user_id AND NOT EXISTS (SELECT 1 FROM users WHERE id = NEW.user_id AND role = 'FARMER') THEN
                    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'farmer_profiles.user_id must reference a FARMER user';
                END IF;
            END
        ",
        'trg_buyer_profiles_bi' => "
            CREATE TRIGGER trg_buyer_profiles_bi BEFORE INSERT ON buyer_profiles
            FOR EACH ROW
            BEGIN
                IF NOT EXISTS (SELECT 1 FROM users WHERE id = NEW.user_id AND role = 'BUYER') THEN
                    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'buyer_profiles.user_id must reference a BUYER user';
                END IF;
            END
        ",
        'trg_buyer_profiles_bu' => "
            CREATE TRIGGER trg_buyer_profiles_bu BEFORE UPDATE ON buyer_profiles
            FOR EACH ROW
            BEGIN
                IF NEW.user_id != OLD.user_id AND NOT EXISTS (SELECT 1 FROM users WHERE id = NEW.user_id AND role = 'BUYER') THEN
                    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'buyer_profiles.user_id must reference a BUYER user';
                END IF;
            END
        ",
        'trg_prod_areas_bi' => "
            CREATE TRIGGER trg_prod_areas_bi BEFORE INSERT ON production_areas
            FOR EACH ROW
            BEGIN
                IF NOT EXISTS (SELECT 1 FROM users WHERE id = NEW.farmer_id AND role = 'FARMER') THEN
                    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'production_areas.farmer_id must reference a FARMER user';
                END IF;
            END
        ",
        'trg_prod_areas_bu' => "
            CREATE TRIGGER trg_prod_areas_bu BEFORE UPDATE ON production_areas
            FOR EACH ROW
            BEGIN
                IF NEW.farmer_id != OLD.farmer_id AND NOT EXISTS (SELECT 1 FROM users WHERE id = NEW.farmer_id AND role = 'FARMER') THEN
                    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'production_areas.farmer_id must reference a FARMER user';
                END IF;
            END
        ",
        'trg_harvest_listings_bi' => "
            CREATE TRIGGER trg_harvest_listings_bi BEFORE INSERT ON harvest_listings
            FOR EACH ROW
            BEGIN
                DECLARE v_owner_id BIGINT UNSIGNED;
                SELECT pa.farmer_id INTO v_owner_id
                FROM crop_seasons cs
                JOIN production_areas pa ON pa.id = cs.production_area_id
                WHERE cs.id = NEW.crop_season_id
                LIMIT 1;
                IF v_owner_id IS NULL OR v_owner_id != NEW.farmer_id THEN
                    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'harvest_listings.farmer_id must match production_areas.farmer_id for the crop_season';
                END IF;
            END
        ",
        'trg_harvest_listings_bu' => "
            CREATE TRIGGER trg_harvest_listings_bu BEFORE UPDATE ON harvest_listings
            FOR EACH ROW
            BEGIN
                DECLARE v_owner_id BIGINT UNSIGNED;
                IF NEW.crop_season_id != OLD.crop_season_id OR NEW.farmer_id != OLD.farmer_id THEN
                    SELECT pa.farmer_id INTO v_owner_id
                    FROM crop_seasons cs
                    JOIN production_areas pa ON pa.id = cs.production_area_id
                    WHERE cs.id = NEW.crop_season_id
                    LIMIT 1;
                    IF v_owner_id IS NULL OR v_owner_id != NEW.farmer_id THEN
                        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'harvest_listings.farmer_id must match production_areas.farmer_id for the crop_season';
                    END IF;
                END IF;
            END
        ",
        'trg_purchase_proposals_bi' => "
            CREATE TRIGGER trg_purchase_proposals_bi BEFORE INSERT ON purchase_proposals
            FOR EACH ROW
            BEGIN
                DECLARE v_listing_farmer BIGINT UNSIGNED;
                DECLARE v_listing_mod VARCHAR(20);
                SELECT farmer_id, moderation_status INTO v_listing_farmer, v_listing_mod
                FROM harvest_listings
                WHERE id = NEW.listing_id
                LIMIT 1;
                IF v_listing_farmer IS NULL OR v_listing_farmer != NEW.farmer_id THEN
                    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'purchase_proposals.farmer_id must match harvest_listings.farmer_id';
                END IF;
                IF NOT EXISTS (SELECT 1 FROM users WHERE id = NEW.buyer_id AND role = 'BUYER') THEN
                    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'purchase_proposals.buyer_id must reference a BUYER user';
                END IF;
                IF v_listing_mod != 'APPROVED' THEN
                    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Cannot submit purchase proposal for an unapproved harvest listing';
                END IF;
            END
        ",
        'trg_purchase_proposals_bu' => "
            CREATE TRIGGER trg_purchase_proposals_bu BEFORE UPDATE ON purchase_proposals
            FOR EACH ROW
            BEGIN
                DECLARE v_listing_farmer BIGINT UNSIGNED;
                IF NEW.listing_id != OLD.listing_id OR NEW.farmer_id != OLD.farmer_id THEN
                    SELECT farmer_id INTO v_listing_farmer FROM harvest_listings WHERE id = NEW.listing_id LIMIT 1;
                    IF v_listing_farmer IS NULL OR v_listing_farmer != NEW.farmer_id THEN
                        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'purchase_proposals.farmer_id must match harvest_listings.farmer_id';
                    END IF;
                END IF;
                IF NEW.buyer_id != OLD.buyer_id AND NOT EXISTS (SELECT 1 FROM users WHERE id = NEW.buyer_id AND role = 'BUYER') THEN
                    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'purchase_proposals.buyer_id must reference a BUYER user';
                END IF;
            END
        ",
        'trg_agreements_bi' => "
            CREATE TRIGGER trg_agreements_bi BEFORE INSERT ON procurement_agreements
            FOR EACH ROW
            BEGIN
                DECLARE v_listing_id BIGINT UNSIGNED;
                DECLARE v_farmer_id BIGINT UNSIGNED;
                DECLARE v_buyer_id BIGINT UNSIGNED;
                SELECT listing_id, farmer_id, buyer_id INTO v_listing_id, v_farmer_id, v_buyer_id
                FROM purchase_proposals
                WHERE id = NEW.proposal_id
                LIMIT 1;
                IF v_listing_id IS NULL OR v_listing_id != NEW.listing_id OR v_farmer_id != NEW.farmer_id OR v_buyer_id != NEW.buyer_id THEN
                    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'procurement_agreements references must match the parent purchase_proposal';
                END IF;
            END
        ",
        'trg_agreements_bu' => "
            CREATE TRIGGER trg_agreements_bu BEFORE UPDATE ON procurement_agreements
            FOR EACH ROW
            BEGIN
                DECLARE v_listing_id BIGINT UNSIGNED;
                DECLARE v_farmer_id BIGINT UNSIGNED;
                DECLARE v_buyer_id BIGINT UNSIGNED;
                IF NEW.proposal_id != OLD.proposal_id OR NEW.listing_id != OLD.listing_id OR NEW.farmer_id != OLD.farmer_id OR NEW.buyer_id != OLD.buyer_id THEN
                    SELECT listing_id, farmer_id, buyer_id INTO v_listing_id, v_farmer_id, v_buyer_id
                    FROM purchase_proposals
                    WHERE id = NEW.proposal_id
                    LIMIT 1;
                    IF v_listing_id IS NULL OR v_listing_id != NEW.listing_id OR v_farmer_id != NEW.farmer_id OR v_buyer_id != NEW.buyer_id THEN
                        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'procurement_agreements references must match the parent purchase_proposal';
                    END IF;
                END IF;
            END
        ",
        'trg_moderation_logs_bi' => "
            CREATE TRIGGER trg_moderation_logs_bi BEFORE INSERT ON moderation_logs
            FOR EACH ROW
            BEGIN
                IF NOT EXISTS (SELECT 1 FROM users WHERE id = NEW.admin_id AND role = 'ADMIN') THEN
                    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'moderation_logs.admin_id must reference an ADMIN user';
                END IF;
            END
        ",
        'trg_moderation_logs_bu' => "
            CREATE TRIGGER trg_moderation_logs_bu BEFORE UPDATE ON moderation_logs
            FOR EACH ROW
            BEGIN
                IF NEW.admin_id != OLD.admin_id AND NOT EXISTS (SELECT 1 FROM users WHERE id = NEW.admin_id AND role = 'ADMIN') THEN
                    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'moderation_logs.admin_id must reference an ADMIN user';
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
            "ALTER TABLE procurement_agreements ADD CONSTRAINT chk_agreement_cancelled_actor CHECK ((status != 'CANCELLED') OR (cancelled_by = 'SYSTEM') OR (cancelled_by IN ('FARMER', 'BUYER') AND cancelled_by_user_id IS NOT NULL))"
        );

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

        DB::statement('ALTER TABLE procurement_agreements DROP CHECK chk_agreement_cancelled_actor');
    }
};

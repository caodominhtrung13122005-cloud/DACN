-- ============================================================================
-- MEKAGREEN — Final Audited MySQL 8.0.30 Schema (Strictly 20 Business Tables)
-- Source: Introspected directly from live MySQL database `mekagreen`
-- Migrations verified: 25/25 Ran (through 2026_11_21_000005)
-- Technical Laravel tables excluded from ERD: migrations, personal_access_tokens
-- Strictly zero data rows / zero PII exported in this schema file.
-- ============================================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

-- Table: users
DROP TABLE IF EXISTS `users`;
CREATE TABLE `users` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `phone` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL,
  `email` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `password` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `role` enum('FARMER','BUYER','ADMIN') COLLATE utf8mb4_unicode_ci NOT NULL,
  `account_type` enum('INDIVIDUAL','COOPERATIVE') COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `full_name` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `status` enum('ACTIVE','SUSPENDED','PENDING_REVIEW') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'ACTIVE',
  `remember_token` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `users_phone_unique` (`phone`),
  UNIQUE KEY `users_email_unique` (`email`),
  KEY `idx_users_role_status` (`role`,`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Table: administrative_units
DROP TABLE IF EXISTS `administrative_units`;
CREATE TABLE `administrative_units` (
  `code` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL,
  `name` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `level` enum('PROVINCE','COMMUNE') COLLATE utf8mb4_unicode_ci NOT NULL,
  `parent_code` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `historical_names` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `centroid_latitude` decimal(10,7) DEFAULT NULL,
  `centroid_longitude` decimal(10,7) DEFAULT NULL,
  PRIMARY KEY (`code`),
  KEY `idx_admin_parent` (`parent_code`),
  KEY `idx_admin_level` (`level`),
  CONSTRAINT `fk_admin_units_parent` FOREIGN KEY (`parent_code`) REFERENCES `administrative_units` (`code`) ON DELETE RESTRICT,
  CONSTRAINT `chk_admin_centroid_pair` CHECK ((((`centroid_latitude` is null) and (`centroid_longitude` is null)) or ((`centroid_latitude` is not null) and (`centroid_longitude` is not null) and (`centroid_latitude` between -(90) and 90) and (`centroid_longitude` between -(180) and 180))))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Table: farmer_profiles
DROP TABLE IF EXISTS `farmer_profiles`;
CREATE TABLE `farmer_profiles` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint unsigned NOT NULL,
  `farm_name` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `contact_person` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `phone_contact` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL,
  `zalo_phone` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `facebook_url` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `commune_code` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL,
  `address_detail` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `farmer_profiles_user_id_unique` (`user_id`),
  KEY `fk_farmer_profiles_commune` (`commune_code`),
  CONSTRAINT `farmer_profiles_user_id_foreign` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_farmer_profiles_commune` FOREIGN KEY (`commune_code`) REFERENCES `administrative_units` (`code`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Table: buyer_profiles
DROP TABLE IF EXISTS `buyer_profiles`;
CREATE TABLE `buyer_profiles` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint unsigned NOT NULL,
  `company_name` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `buyer_type` enum('TRADER','PURCHASING_COMPANY','WHOLESALER','PROCESSOR','EXPORTER','COOPERATIVE_BUYER','OTHER') COLLATE utf8mb4_unicode_ci NOT NULL,
  `commune_code` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL,
  `address_detail` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `tax_code` varchar(30) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `warehouse_info` text COLLATE utf8mb4_unicode_ci,
  `target_crops` text COLLATE utf8mb4_unicode_ci,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `buyer_profiles_user_id_unique` (`user_id`),
  KEY `fk_buyer_profiles_commune` (`commune_code`),
  CONSTRAINT `buyer_profiles_user_id_foreign` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_buyer_profiles_commune` FOREIGN KEY (`commune_code`) REFERENCES `administrative_units` (`code`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Table: crop_categories
DROP TABLE IF EXISTS `crop_categories`;
CREATE TABLE `crop_categories` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `key` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `name` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `slug` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `description` text COLLATE utf8mb4_unicode_ci,
  `icon_name` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `display_order` smallint unsigned NOT NULL DEFAULT '0',
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `crop_categories_key_unique` (`key`),
  UNIQUE KEY `crop_categories_slug_unique` (`slug`),
  KEY `idx_crop_cat_order` (`display_order`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Table: knowledge_sources
DROP TABLE IF EXISTS `knowledge_sources`;
CREATE TABLE `knowledge_sources` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `code` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `title` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `author_organization` varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL,
  `publisher` varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL,
  `legal_decision_no` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `url` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `accessed_at` date DEFAULT NULL,
  `scope` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'SOUTHERN_VIETNAM_ONLY',
  `supported_topics` json DEFAULT NULL,
  `unsupported_topics` json DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `knowledge_sources_code_unique` (`code`),
  KEY `idx_knowledge_sources_code` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Table: crops
DROP TABLE IF EXISTS `crops`;
CREATE TABLE `crops` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `code` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `slug` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `common_name` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `scientific_name` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `category_id` bigint unsigned NOT NULL,
  `short_description` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `soil_requirements` text COLLATE utf8mb4_unicode_ci,
  `climate_requirements` text COLLATE utf8mb4_unicode_ci,
  `regional_suitability` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Nam Bộ',
  `authoring_status` enum('draft','source_checked','verified') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'draft',
  `reviewed_by` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `reviewed_at` timestamp NULL DEFAULT NULL,
  `reviewer_organization` varchar(200) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `is_public` tinyint(1) NOT NULL DEFAULT '0',
  `publication_approved_by` bigint unsigned DEFAULT NULL,
  `publication_approved_at` timestamp NULL DEFAULT NULL,
  `publication_notes` text COLLATE utf8mb4_unicode_ci,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `crops_code_unique` (`code`),
  UNIQUE KEY `crops_slug_unique` (`slug`),
  KEY `crops_publication_approved_by_foreign` (`publication_approved_by`),
  KEY `idx_crops_public_status` (`is_public`,`authoring_status`),
  KEY `idx_crops_category` (`category_id`),
  KEY `idx_crops_slug` (`slug`),
  CONSTRAINT `crops_category_id_foreign` FOREIGN KEY (`category_id`) REFERENCES `crop_categories` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `crops_publication_approved_by_foreign` FOREIGN KEY (`publication_approved_by`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Table: crop_growth_stages
DROP TABLE IF EXISTS `crop_growth_stages`;
CREATE TABLE `crop_growth_stages` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `crop_id` bigint unsigned NOT NULL,
  `stage_code` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `stage_name` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `order_index` smallint unsigned NOT NULL DEFAULT '0',
  `approximate_duration_days` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `description` text COLLATE utf8mb4_unicode_ci,
  `key_care_tasks` json DEFAULT NULL,
  `sensitive_issues` json DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_stages_crop_order` (`crop_id`,`order_index`),
  CONSTRAINT `crop_growth_stages_crop_id_foreign` FOREIGN KEY (`crop_id`) REFERENCES `crops` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Table: crop_knowledge_sources
DROP TABLE IF EXISTS `crop_knowledge_sources`;
CREATE TABLE `crop_knowledge_sources` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `crop_id` bigint unsigned NOT NULL,
  `knowledge_source_id` bigint unsigned NOT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_crop_knowledge_source` (`crop_id`,`knowledge_source_id`),
  KEY `crop_knowledge_sources_knowledge_source_id_foreign` (`knowledge_source_id`),
  CONSTRAINT `crop_knowledge_sources_crop_id_foreign` FOREIGN KEY (`crop_id`) REFERENCES `crops` (`id`) ON DELETE CASCADE,
  CONSTRAINT `crop_knowledge_sources_knowledge_source_id_foreign` FOREIGN KEY (`knowledge_source_id`) REFERENCES `knowledge_sources` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Table: production_areas
DROP TABLE IF EXISTS `production_areas`;
CREATE TABLE `production_areas` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `farmer_id` bigint unsigned NOT NULL,
  `commune_code` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL,
  `name` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `internal_code` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `certified_area_code` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `area_value` decimal(8,2) unsigned NOT NULL,
  `area_unit` enum('ha','m2') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'ha',
  `exact_latitude` decimal(10,7) DEFAULT NULL,
  `exact_longitude` decimal(10,7) DEFAULT NULL,
  `is_gps_public` tinyint(1) NOT NULL DEFAULT '0',
  `is_stats_public` tinyint(1) NOT NULL DEFAULT '0',
  `farming_standard` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `status` enum('ACTIVE','INACTIVE') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'ACTIVE',
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_prod_areas_farmer` (`farmer_id`),
  KEY `idx_prod_areas_commune` (`commune_code`),
  KEY `idx_prod_areas_stats_public` (`is_stats_public`,`status`,`commune_code`,`farmer_id`),
  CONSTRAINT `fk_production_areas_commune` FOREIGN KEY (`commune_code`) REFERENCES `administrative_units` (`code`) ON DELETE RESTRICT,
  CONSTRAINT `production_areas_farmer_id_foreign` FOREIGN KEY (`farmer_id`) REFERENCES `users` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `chk_prod_area_gps_pair` CHECK ((((`exact_latitude` is null) and (`exact_longitude` is null)) or ((`exact_latitude` is not null) and (`exact_longitude` is not null) and (`exact_latitude` between -(90) and 90) and (`exact_longitude` between -(180) and 180))))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Table: production_area_documents
DROP TABLE IF EXISTS `production_area_documents`;
CREATE TABLE `production_area_documents` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `production_area_id` bigint unsigned NOT NULL,
  `document_name` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `file_path` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `review_status` enum('PENDING','REVIEWED','REJECTED') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'PENDING',
  `reviewer_note` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `reviewed_by` bigint unsigned DEFAULT NULL,
  `reviewed_at` timestamp NULL DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `production_area_documents_production_area_id_foreign` (`production_area_id`),
  KEY `production_area_documents_reviewed_by_foreign` (`reviewed_by`),
  CONSTRAINT `production_area_documents_production_area_id_foreign` FOREIGN KEY (`production_area_id`) REFERENCES `production_areas` (`id`) ON DELETE CASCADE,
  CONSTRAINT `production_area_documents_reviewed_by_foreign` FOREIGN KEY (`reviewed_by`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Table: crop_seasons
DROP TABLE IF EXISTS `crop_seasons`;
CREATE TABLE `crop_seasons` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `production_area_id` bigint unsigned NOT NULL,
  `crop_id` bigint unsigned DEFAULT NULL,
  `season_name` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `crop_name` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `variety` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `category` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `expected_yield_kg` decimal(12,2) unsigned DEFAULT NULL,
  `start_date` date NOT NULL,
  `expected_harvest_start` date NOT NULL,
  `expected_harvest_end` date NOT NULL,
  `status` enum('PLANNING','ACTIVE','HARVESTING','COMPLETED','CANCELLED') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'ACTIVE',
  `is_stats_public` tinyint(1) NOT NULL DEFAULT '0',
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_seasons_prod_area` (`production_area_id`),
  KEY `idx_seasons_harvest_window` (`expected_harvest_start`,`expected_harvest_end`),
  KEY `idx_seasons_crop` (`crop_id`),
  KEY `idx_seasons_stats_public` (`is_stats_public`,`status`,`production_area_id`),
  CONSTRAINT `crop_seasons_production_area_id_foreign` FOREIGN KEY (`production_area_id`) REFERENCES `production_areas` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_crop_seasons_crop` FOREIGN KEY (`crop_id`) REFERENCES `crops` (`id`) ON DELETE SET NULL,
  CONSTRAINT `chk_season_dates` CHECK (((`expected_harvest_start` >= `start_date`) and (`expected_harvest_end` >= `expected_harvest_start`))),
  CONSTRAINT `chk_season_expected_yield_positive` CHECK (((`expected_yield_kg` is null) or (`expected_yield_kg` > 0.00)))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Table: farming_logs
DROP TABLE IF EXISTS `farming_logs`;
CREATE TABLE `farming_logs` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `crop_season_id` bigint unsigned NOT NULL,
  `log_date` date NOT NULL,
  `activity_type` enum('WATERING','FERTILIZING','PEST_CONTROL','WEEDING','HARVESTING','OTHER') COLLATE utf8mb4_unicode_ci NOT NULL,
  `title` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `description` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_farming_logs_season_date` (`crop_season_id`,`log_date`),
  CONSTRAINT `farming_logs_crop_season_id_foreign` FOREIGN KEY (`crop_season_id`) REFERENCES `crop_seasons` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Table: farming_log_photos
DROP TABLE IF EXISTS `farming_log_photos`;
CREATE TABLE `farming_log_photos` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `farming_log_id` bigint unsigned NOT NULL,
  `photo_url` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `caption` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `sort_order` smallint unsigned NOT NULL DEFAULT '0',
  PRIMARY KEY (`id`),
  KEY `farming_log_photos_farming_log_id_foreign` (`farming_log_id`),
  CONSTRAINT `farming_log_photos_farming_log_id_foreign` FOREIGN KEY (`farming_log_id`) REFERENCES `farming_logs` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Table: harvest_listings
DROP TABLE IF EXISTS `harvest_listings`;
CREATE TABLE `harvest_listings` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `code` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL,
  `crop_season_id` bigint unsigned NOT NULL,
  `farmer_id` bigint unsigned NOT NULL,
  `expected_quantity_kg` decimal(12,2) unsigned NOT NULL,
  `committed_quantity_kg` decimal(12,2) unsigned NOT NULL DEFAULT '0.00',
  `reserved_quantity_kg` decimal(12,2) unsigned NOT NULL DEFAULT '0.00',
  `available_quantity_kg` decimal(12,2) GENERATED ALWAYS AS (((`expected_quantity_kg` - `committed_quantity_kg`) - `reserved_quantity_kg`)) STORED,
  `expected_harvest_date` date NOT NULL,
  `harvest_window_days` smallint unsigned NOT NULL DEFAULT '5',
  `packaging_spec` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `reference_price` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `status` enum('AVAILABLE','PARTIALLY_COMMITTED','FULLY_COMMITTED','CLOSED','CANCELLED') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'AVAILABLE',
  `moderation_status` enum('PENDING','APPROVED','REJECTED','FLAGGED','HIDDEN') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'PENDING',
  `moderated_by` bigint unsigned DEFAULT NULL,
  `moderated_at` timestamp NULL DEFAULT NULL,
  `moderation_note` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `trace_code` varchar(32) COLLATE utf8mb4_unicode_ci NOT NULL,
  `published_at` timestamp NULL DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `harvest_listings_code_unique` (`code`),
  UNIQUE KEY `harvest_listings_trace_code_unique` (`trace_code`),
  KEY `idx_listings_market` (`status`,`moderation_status`,`expected_harvest_date`),
  KEY `idx_listings_farmer` (`farmer_id`,`status`),
  KEY `idx_listings_crop_season` (`crop_season_id`),
  KEY `fk_listings_moderator` (`moderated_by`),
  KEY `idx_listings_moderation_queue` (`moderation_status`,`created_at`),
  CONSTRAINT `fk_listings_moderator` FOREIGN KEY (`moderated_by`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `harvest_listings_crop_season_id_foreign` FOREIGN KEY (`crop_season_id`) REFERENCES `crop_seasons` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `harvest_listings_farmer_id_foreign` FOREIGN KEY (`farmer_id`) REFERENCES `users` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `chk_listing_available_non_negative` CHECK ((`available_quantity_kg` >= 0.00)),
  CONSTRAINT `chk_listing_expected_positive` CHECK ((`expected_quantity_kg` > 0.00)),
  CONSTRAINT `chk_listing_moderation_published` CHECK ((((`moderation_status` in (_utf8mb4'PENDING',_utf8mb4'REJECTED')) and (`published_at` is null)) or (`moderation_status` in (_utf8mb4'APPROVED',_utf8mb4'FLAGGED',_utf8mb4'HIDDEN')))),
  CONSTRAINT `chk_listing_quantity_ceiling` CHECK (((`committed_quantity_kg` + `reserved_quantity_kg`) <= `expected_quantity_kg`)),
  CONSTRAINT `chk_listing_rejection_reason` CHECK (((`moderation_status` <> _utf8mb4'REJECTED') or ((`moderated_at` is not null) and (`moderation_note` is not null) and (char_length(trim(`moderation_note`)) > 0))))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Table: buyer_demands
DROP TABLE IF EXISTS `buyer_demands`;
CREATE TABLE `buyer_demands` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `code` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL,
  `buyer_id` bigint unsigned NOT NULL,
  `crop_id` bigint unsigned DEFAULT NULL,
  `title` varchar(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `crop_name` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `variety` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `category` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `required_quantity_kg` decimal(12,2) unsigned NOT NULL,
  `province_code` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `commune_code` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `needed_from_date` date NOT NULL,
  `needed_to_date` date NOT NULL,
  `quality_requirements` text COLLATE utf8mb4_unicode_ci,
  `pickup_method` enum('AT_FARM','AT_COLLECTION_POINT','NEGOTIABLE') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'NEGOTIABLE',
  `reference_price` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `notes` text COLLATE utf8mb4_unicode_ci,
  `status` enum('OPEN','CLOSED','FULFILLED','CANCELLED') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'OPEN',
  `moderation_status` enum('PENDING','APPROVED','REJECTED','HIDDEN') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'PENDING',
  `moderated_by` bigint unsigned DEFAULT NULL,
  `moderated_at` timestamp NULL DEFAULT NULL,
  `moderation_note` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `published_at` timestamp NULL DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `buyer_demands_code_unique` (`code`),
  KEY `fk_buyer_demands_moderator` (`moderated_by`),
  KEY `fk_buyer_demands_commune` (`commune_code`),
  KEY `idx_demands_public` (`status`,`moderation_status`,`needed_from_date`,`needed_to_date`),
  KEY `idx_demands_buyer` (`buyer_id`,`status`),
  KEY `idx_demands_mod_queue` (`moderation_status`,`created_at`),
  KEY `idx_demands_location` (`province_code`,`commune_code`),
  KEY `idx_demands_crop` (`crop_id`,`category`),
  CONSTRAINT `fk_buyer_demands_buyer` FOREIGN KEY (`buyer_id`) REFERENCES `users` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_buyer_demands_commune` FOREIGN KEY (`commune_code`) REFERENCES `administrative_units` (`code`) ON DELETE RESTRICT,
  CONSTRAINT `fk_buyer_demands_crop` FOREIGN KEY (`crop_id`) REFERENCES `crops` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_buyer_demands_moderator` FOREIGN KEY (`moderated_by`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_buyer_demands_province` FOREIGN KEY (`province_code`) REFERENCES `administrative_units` (`code`) ON DELETE RESTRICT,
  CONSTRAINT `chk_demand_dates` CHECK ((`needed_to_date` >= `needed_from_date`)),
  CONSTRAINT `chk_demand_mod_published` CHECK ((((`moderation_status` in (_utf8mb4'PENDING',_utf8mb4'REJECTED')) and (`published_at` is null)) or (`moderation_status` in (_utf8mb4'APPROVED',_utf8mb4'HIDDEN')))),
  CONSTRAINT `chk_demand_qty_positive` CHECK ((`required_quantity_kg` > 0.00)),
  CONSTRAINT `chk_demand_rejection_reason` CHECK (((`moderation_status` <> _utf8mb4'REJECTED') or ((`moderated_at` is not null) and (`moderation_note` is not null) and (char_length(trim(`moderation_note`)) > 0))))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Table: purchase_proposals
DROP TABLE IF EXISTS `purchase_proposals`;
CREATE TABLE `purchase_proposals` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `listing_id` bigint unsigned NOT NULL,
  `buyer_id` bigint unsigned NOT NULL,
  `farmer_id` bigint unsigned NOT NULL,
  `proposed_quantity_kg` decimal(12,2) unsigned NOT NULL,
  `proposed_price` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `pickup_date` date NOT NULL,
  `pickup_method` enum('AT_FARM','AT_COLLECTION_POINT') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'AT_FARM',
  `note` text COLLATE utf8mb4_unicode_ci,
  `status` enum('PENDING','ACCEPTED','REJECTED','WITHDRAWN','EXPIRED') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'PENDING',
  `expired_reason` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `responded_at` timestamp NULL DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_proposals_listing_status` (`listing_id`,`status`),
  KEY `idx_proposals_buyer` (`buyer_id`,`status`),
  KEY `idx_proposals_farmer` (`farmer_id`,`status`),
  CONSTRAINT `purchase_proposals_buyer_id_foreign` FOREIGN KEY (`buyer_id`) REFERENCES `users` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `purchase_proposals_farmer_id_foreign` FOREIGN KEY (`farmer_id`) REFERENCES `users` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `purchase_proposals_listing_id_foreign` FOREIGN KEY (`listing_id`) REFERENCES `harvest_listings` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `chk_proposal_buyer_not_farmer` CHECK ((`buyer_id` <> `farmer_id`)),
  CONSTRAINT `chk_proposal_qty_positive` CHECK ((`proposed_quantity_kg` > 0.00))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Table: procurement_agreements
DROP TABLE IF EXISTS `procurement_agreements`;
CREATE TABLE `procurement_agreements` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `code` varchar(30) COLLATE utf8mb4_unicode_ci NOT NULL,
  `proposal_id` bigint unsigned NOT NULL,
  `listing_id` bigint unsigned NOT NULL,
  `farmer_id` bigint unsigned NOT NULL,
  `buyer_id` bigint unsigned NOT NULL,
  `agreed_crop_name` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `agreed_variety` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `agreed_quantity_kg` decimal(12,2) unsigned NOT NULL,
  `agreed_price` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `agreed_pickup_date` date NOT NULL,
  `agreed_pickup_method` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `agreed_packaging` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `agreed_notes` text COLLATE utf8mb4_unicode_ci,
  `farmer_confirmed_at` timestamp NULL DEFAULT NULL,
  `buyer_confirmed_at` timestamp NULL DEFAULT NULL,
  `confirmed_at` timestamp NULL DEFAULT NULL,
  `status` enum('PENDING_CONFIRMATION','CONFIRMED','CANCELLED') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'PENDING_CONFIRMATION',
  `cancelled_by` enum('FARMER','BUYER','SYSTEM') COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `cancelled_by_user_id` bigint unsigned DEFAULT NULL,
  `cancellation_reason` varchar(150) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `cancellation_note` text COLLATE utf8mb4_unicode_ci,
  `cancelled_at` timestamp NULL DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `procurement_agreements_code_unique` (`code`),
  UNIQUE KEY `procurement_agreements_proposal_id_unique` (`proposal_id`),
  KEY `procurement_agreements_cancelled_by_user_id_foreign` (`cancelled_by_user_id`),
  KEY `idx_agreements_listing_status` (`listing_id`,`status`),
  KEY `idx_agreements_farmer_status` (`farmer_id`,`status`),
  KEY `idx_agreements_buyer_status` (`buyer_id`,`status`),
  CONSTRAINT `procurement_agreements_buyer_id_foreign` FOREIGN KEY (`buyer_id`) REFERENCES `users` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `procurement_agreements_cancelled_by_user_id_foreign` FOREIGN KEY (`cancelled_by_user_id`) REFERENCES `users` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `procurement_agreements_farmer_id_foreign` FOREIGN KEY (`farmer_id`) REFERENCES `users` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `procurement_agreements_listing_id_foreign` FOREIGN KEY (`listing_id`) REFERENCES `harvest_listings` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `procurement_agreements_proposal_id_foreign` FOREIGN KEY (`proposal_id`) REFERENCES `purchase_proposals` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `chk_agreement_cancelled_actor` CHECK (((`status` <> _utf8mb4'CANCELLED') or (`cancelled_by` = _utf8mb4'SYSTEM') or ((`cancelled_by` in (_utf8mb4'FARMER',_utf8mb4'BUYER')) and (`cancelled_by_user_id` is not null)))),
  CONSTRAINT `chk_agreement_cancelled_state` CHECK ((((`status` = _utf8mb4'CANCELLED') and (`cancelled_at` is not null) and (`cancelled_by` is not null) and (`cancellation_reason` is not null)) or (`status` <> _utf8mb4'CANCELLED'))),
  CONSTRAINT `chk_agreement_confirmed_state` CHECK ((((`status` = _utf8mb4'CONFIRMED') and (`farmer_confirmed_at` is not null) and (`buyer_confirmed_at` is not null) and (`confirmed_at` is not null)) or (`status` <> _utf8mb4'CONFIRMED'))),
  CONSTRAINT `chk_agreement_qty_positive` CHECK ((`agreed_quantity_kg` > 0.00))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Table: contact_access_logs
DROP TABLE IF EXISTS `contact_access_logs`;
CREATE TABLE `contact_access_logs` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint unsigned NOT NULL,
  `harvest_listing_id` bigint unsigned NOT NULL,
  `contact_type` enum('PHONE','ZALO','FACEBOOK') COLLATE utf8mb4_unicode_ci NOT NULL,
  `ip_address` varchar(45) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `accessed_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_contact_logs_user_listing` (`user_id`,`harvest_listing_id`),
  KEY `idx_contact_logs_listing` (`harvest_listing_id`),
  CONSTRAINT `contact_access_logs_harvest_listing_id_foreign` FOREIGN KEY (`harvest_listing_id`) REFERENCES `harvest_listings` (`id`) ON DELETE CASCADE,
  CONSTRAINT `contact_access_logs_user_id_foreign` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Table: moderation_logs
DROP TABLE IF EXISTS `moderation_logs`;
CREATE TABLE `moderation_logs` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `admin_id` bigint unsigned NOT NULL,
  `target_type` enum('HARVEST_LISTING','PRODUCTION_AREA','USER','BUYER_DEMAND') COLLATE utf8mb4_unicode_ci NOT NULL,
  `target_id` bigint unsigned NOT NULL,
  `action` enum('APPROVE_LISTING','REJECT_LISTING','APPROVE_DEMAND','REJECT_DEMAND','HIDE','RESTORE','FLAG','APPROVE_DOC','REJECT_DOC','SUSPEND_USER') COLLATE utf8mb4_unicode_ci NOT NULL,
  `reason` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_moderation_target` (`target_type`,`target_id`),
  KEY `idx_moderation_admin` (`admin_id`),
  CONSTRAINT `moderation_logs_admin_id_foreign` FOREIGN KEY (`admin_id`) REFERENCES `users` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- Triggers (16 Database Integrity Triggers)
-- ----------------------------------------------------------------------------
DELIMITER $$
DROP TRIGGER IF EXISTS `trg_buyer_demands_bi`$$
CREATE TRIGGER `trg_buyer_demands_bi` BEFORE INSERT ON `buyer_demands` FOR EACH ROW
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
            END$$

DROP TRIGGER IF EXISTS `trg_buyer_demands_bu`$$
CREATE TRIGGER `trg_buyer_demands_bu` BEFORE UPDATE ON `buyer_demands` FOR EACH ROW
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
            END$$

DROP TRIGGER IF EXISTS `trg_buyer_profiles_bi`$$
CREATE TRIGGER `trg_buyer_profiles_bi` BEFORE INSERT ON `buyer_profiles` FOR EACH ROW
BEGIN
                IF NOT EXISTS (SELECT 1 FROM users WHERE id = NEW.user_id AND role = 'BUYER') THEN
                    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'buyer_profiles.user_id must reference a BUYER user';
                END IF;
            END$$

DROP TRIGGER IF EXISTS `trg_buyer_profiles_bu`$$
CREATE TRIGGER `trg_buyer_profiles_bu` BEFORE UPDATE ON `buyer_profiles` FOR EACH ROW
BEGIN
                IF NEW.user_id != OLD.user_id AND NOT EXISTS (SELECT 1 FROM users WHERE id = NEW.user_id AND role = 'BUYER') THEN
                    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'buyer_profiles.user_id must reference a BUYER user';
                END IF;
            END$$

DROP TRIGGER IF EXISTS `trg_farmer_profiles_bi`$$
CREATE TRIGGER `trg_farmer_profiles_bi` BEFORE INSERT ON `farmer_profiles` FOR EACH ROW
BEGIN
                IF NOT EXISTS (SELECT 1 FROM users WHERE id = NEW.user_id AND role = 'FARMER') THEN
                    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'farmer_profiles.user_id must reference a FARMER user';
                END IF;
            END$$

DROP TRIGGER IF EXISTS `trg_farmer_profiles_bu`$$
CREATE TRIGGER `trg_farmer_profiles_bu` BEFORE UPDATE ON `farmer_profiles` FOR EACH ROW
BEGIN
                IF NEW.user_id != OLD.user_id AND NOT EXISTS (SELECT 1 FROM users WHERE id = NEW.user_id AND role = 'FARMER') THEN
                    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'farmer_profiles.user_id must reference a FARMER user';
                END IF;
            END$$

DROP TRIGGER IF EXISTS `trg_harvest_listings_bi`$$
CREATE TRIGGER `trg_harvest_listings_bi` BEFORE INSERT ON `harvest_listings` FOR EACH ROW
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
            END$$

DROP TRIGGER IF EXISTS `trg_harvest_listings_bu`$$
CREATE TRIGGER `trg_harvest_listings_bu` BEFORE UPDATE ON `harvest_listings` FOR EACH ROW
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
            END$$

DROP TRIGGER IF EXISTS `trg_moderation_logs_bi`$$
CREATE TRIGGER `trg_moderation_logs_bi` BEFORE INSERT ON `moderation_logs` FOR EACH ROW
BEGIN
                IF NOT EXISTS (SELECT 1 FROM users WHERE id = NEW.admin_id AND role = 'ADMIN') THEN
                    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'moderation_logs.admin_id must reference an ADMIN user';
                END IF;
            END$$

DROP TRIGGER IF EXISTS `trg_moderation_logs_bu`$$
CREATE TRIGGER `trg_moderation_logs_bu` BEFORE UPDATE ON `moderation_logs` FOR EACH ROW
BEGIN
                IF NEW.admin_id != OLD.admin_id AND NOT EXISTS (SELECT 1 FROM users WHERE id = NEW.admin_id AND role = 'ADMIN') THEN
                    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'moderation_logs.admin_id must reference an ADMIN user';
                END IF;
            END$$

DROP TRIGGER IF EXISTS `trg_agreements_bi`$$
CREATE TRIGGER `trg_agreements_bi` BEFORE INSERT ON `procurement_agreements` FOR EACH ROW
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
            END$$

DROP TRIGGER IF EXISTS `trg_agreements_bu`$$
CREATE TRIGGER `trg_agreements_bu` BEFORE UPDATE ON `procurement_agreements` FOR EACH ROW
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
            END$$

DROP TRIGGER IF EXISTS `trg_prod_areas_bi`$$
CREATE TRIGGER `trg_prod_areas_bi` BEFORE INSERT ON `production_areas` FOR EACH ROW
BEGIN
                IF NOT EXISTS (SELECT 1 FROM users WHERE id = NEW.farmer_id AND role = 'FARMER') THEN
                    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'production_areas.farmer_id must reference a FARMER user';
                END IF;
            END$$

DROP TRIGGER IF EXISTS `trg_prod_areas_bu`$$
CREATE TRIGGER `trg_prod_areas_bu` BEFORE UPDATE ON `production_areas` FOR EACH ROW
BEGIN
                IF NEW.farmer_id != OLD.farmer_id AND NOT EXISTS (SELECT 1 FROM users WHERE id = NEW.farmer_id AND role = 'FARMER') THEN
                    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'production_areas.farmer_id must reference a FARMER user';
                END IF;
            END$$

DROP TRIGGER IF EXISTS `trg_purchase_proposals_bi`$$
CREATE TRIGGER `trg_purchase_proposals_bi` BEFORE INSERT ON `purchase_proposals` FOR EACH ROW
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
            END$$

DROP TRIGGER IF EXISTS `trg_purchase_proposals_bu`$$
CREATE TRIGGER `trg_purchase_proposals_bu` BEFORE UPDATE ON `purchase_proposals` FOR EACH ROW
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
            END$$

DELIMITER ;
SET FOREIGN_KEY_CHECKS = 1;

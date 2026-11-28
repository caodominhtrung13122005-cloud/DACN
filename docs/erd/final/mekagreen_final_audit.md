# Kiểm toán Cơ sở Dữ liệu & ERD Chính thức — MEKAGREEN (Task 5)

- **Database nguồn:** MySQL `8.0.30` (`mekagreen`, charset `utf8mb4`, engine `InnoDB`)
- **Migrations đã chạy:** `25/25` file trong `backend/database/migrations/` (Batch `1`..`8`, kết thúc tại `2026_11_21_000005_add_public_stats_consent_and_map_indexes`).
- **Phân loại bảng thực tế (`22` bảng):** `20` bảng nghiệp vụ thuộc ERD + `2` bảng kỹ thuật Laravel (`migrations`, `personal_access_tokens`).
- **Toàn vẹn dữ liệu thật:** `users: 9`, `administrative_units: 862`, `farmer_profiles: 3`, `buyer_profiles: 1`, `production_areas: 3`, `crop_seasons: 1`, `crops: 0`, `harvest_listings: 0`, `buyer_demands: 0`, `moderation_logs: 0`.

---

## 1. Phân biệt 20 bảng nghiệp vụ vs 2 bảng kỹ thuật Laravel

| STT | Tên bảng | Nhóm nghiệp vụ | Số cột | Rows hiện có | Eloquent Model | PK | UNIQUE (`NON_UNIQUE=0`) | INDEX thường (`NON_UNIQUE=1`) | FK | CHECK | Trigger |
|---:|---|---|---:|---:|---|---|---|---|---:|---:|---:|
| 1 | `users` | 1. Core Identity & Geo | 11 | 9 | User | `id` | `users_email_unique` (`email`)<br>`users_phone_unique` (`phone`) | `idx_users_role_status` (`role, status`) | 0 | 0 | 0 |
| 2 | `administrative_units` | 1. Core Identity & Geo | 7 | 862 | AdministrativeUnit | `code` | — | `idx_admin_level` (`level`)<br>`idx_admin_parent` (`parent_code`) | 1 | 1 | 0 |
| 3 | `farmer_profiles` | 1. Core Identity & Geo | 11 | 3 | FarmerProfile | `id` | `farmer_profiles_user_id_unique` (`user_id`) | `fk_farmer_profiles_commune` (`commune_code`) | 2 | 0 | 2 |
| 4 | `buyer_profiles` | 1. Core Identity & Geo | 11 | 1 | BuyerProfile | `id` | `buyer_profiles_user_id_unique` (`user_id`) | `fk_buyer_profiles_commune` (`commune_code`) | 2 | 0 | 2 |
| 5 | `production_areas` | 2. Farming Operations | 16 | 3 | ProductionArea | `id` | — | `idx_prod_areas_commune` (`commune_code`)<br>`idx_prod_areas_farmer` (`farmer_id`)<br>`idx_prod_areas_stats_public` (`is_stats_public, status, commune_code, farmer_id`) | 2 | 1 | 2 |
| 6 | `production_area_documents` | 2. Farming Operations | 9 | 0 | *(chưa có Model)* | `id` | — | `production_area_documents_production_area_id_foreign` (`production_area_id`)<br>`production_area_documents_reviewed_by_foreign` (`reviewed_by`) | 2 | 0 | 0 |
| 7 | `crop_seasons` | 2. Farming Operations | 15 | 1 | CropSeason | `id` | — | `idx_seasons_crop` (`crop_id`)<br>`idx_seasons_harvest_window` (`expected_harvest_start, expected_harvest_end`)<br>`idx_seasons_prod_area` (`production_area_id`)<br>`idx_seasons_stats_public` (`is_stats_public, status, production_area_id`) | 2 | 2 | 0 |
| 8 | `farming_logs` | 2. Farming Operations | 7 | 0 | *(chưa có Model)* | `id` | — | `idx_farming_logs_season_date` (`crop_season_id, log_date`) | 1 | 0 | 0 |
| 9 | `farming_log_photos` | 2. Farming Operations | 5 | 0 | *(chưa có Model)* | `id` | — | `farming_log_photos_farming_log_id_foreign` (`farming_log_id`) | 1 | 0 | 0 |
| 10 | `harvest_listings` | 3. Market, Demands & Moderation | 21 | 0 | HarvestListing | `id` | `harvest_listings_code_unique` (`code`)<br>`harvest_listings_trace_code_unique` (`trace_code`) | `fk_listings_moderator` (`moderated_by`)<br>`idx_listings_crop_season` (`crop_season_id`)<br>`idx_listings_farmer` (`farmer_id, status`)<br>`idx_listings_market` (`status, moderation_status, expected_harvest_date`)<br>`idx_listings_moderation_queue` (`moderation_status, created_at`) | 3 | 5 | 2 |
| 11 | `buyer_demands` | 3. Market, Demands & Moderation | 25 | 0 | BuyerDemand | `id` | `buyer_demands_code_unique` (`code`) | `fk_buyer_demands_commune` (`commune_code`)<br>`fk_buyer_demands_moderator` (`moderated_by`)<br>`idx_demands_buyer` (`buyer_id, status`)<br>`idx_demands_crop` (`crop_id, category`)<br>`idx_demands_location` (`province_code, commune_code`)<br>`idx_demands_mod_queue` (`moderation_status, created_at`)<br>`idx_demands_public` (`status, moderation_status, needed_from_date, needed_to_date`) | 5 | 4 | 2 |
| 12 | `purchase_proposals` | 3. Market, Demands & Moderation | 14 | 0 | *(chưa có Model)* | `id` | — | `idx_proposals_buyer` (`buyer_id, status`)<br>`idx_proposals_farmer` (`farmer_id, status`)<br>`idx_proposals_listing_status` (`listing_id, status`) | 3 | 2 | 2 |
| 13 | `procurement_agreements` | 3. Market, Demands & Moderation | 25 | 0 | *(chưa có Model)* | `id` | `procurement_agreements_code_unique` (`code`)<br>`procurement_agreements_proposal_id_unique` (`proposal_id`) | `idx_agreements_buyer_status` (`buyer_id, status`)<br>`idx_agreements_farmer_status` (`farmer_id, status`)<br>`idx_agreements_listing_status` (`listing_id, status`)<br>`procurement_agreements_cancelled_by_user_id_foreign` (`cancelled_by_user_id`) | 5 | 4 | 2 |
| 14 | `contact_access_logs` | 3. Market, Demands & Moderation | 6 | 0 | *(chưa có Model)* | `id` | — | `idx_contact_logs_listing` (`harvest_listing_id`)<br>`idx_contact_logs_user_listing` (`user_id, harvest_listing_id`) | 2 | 0 | 0 |
| 15 | `moderation_logs` | 3. Market, Demands & Moderation | 7 | 0 | ModerationLog | `id` | — | `idx_moderation_admin` (`admin_id`)<br>`idx_moderation_target` (`target_type, target_id`) | 1 | 0 | 2 |
| 16 | `crop_categories` | 4. Crop Library & Sources | 9 | 0 | CropCategory | `id` | `crop_categories_key_unique` (`key`)<br>`crop_categories_slug_unique` (`slug`) | `idx_crop_cat_order` (`display_order`) | 0 | 0 | 0 |
| 17 | `crops` | 4. Crop Library & Sources | 20 | 0 | Crop | `id` | `crops_code_unique` (`code`)<br>`crops_slug_unique` (`slug`) | `crops_publication_approved_by_foreign` (`publication_approved_by`)<br>`idx_crops_category` (`category_id`)<br>`idx_crops_public_status` (`is_public, authoring_status`)<br>`idx_crops_slug` (`slug`) | 2 | 0 | 0 |
| 18 | `crop_growth_stages` | 4. Crop Library & Sources | 11 | 0 | CropGrowthStage | `id` | — | `idx_stages_crop_order` (`crop_id, order_index`) | 1 | 0 | 0 |
| 19 | `knowledge_sources` | 4. Crop Library & Sources | 13 | 0 | KnowledgeSource | `id` | `knowledge_sources_code_unique` (`code`) | `idx_knowledge_sources_code` (`code`) | 0 | 0 | 0 |
| 20 | `crop_knowledge_sources` | 4. Crop Library & Sources | 5 | 0 | *(pivot Crop::sources)* | `id` | `uq_crop_knowledge_source` (`crop_id, knowledge_source_id`) | `crop_knowledge_sources_knowledge_source_id_foreign` (`knowledge_source_id`) | 2 | 0 | 0 |

**2 bảng kỹ thuật Laravel (loại trừ khỏi ERD nghiệp vụ và `mekagreen_final_schema.sql`):**
- `migrations` (`3` cột, `25` dòng): Lưu lịch sử chạy migration Laravel.
- `personal_access_tokens` (`10` cột, `0` dòng): Bảng token xác thực của Laravel Sanctum.

---

## 2. Kiểm tra toàn bộ Khóa ngoại (37 FK) & Quan hệ Thực thể (1–1, 1–N, N–M)

| Bảng nguồn | Cột FK | Tham chiếu | Bội số thực tế | `ON DELETE` | Tên Constraint |
|---|---|---|---|---|---|
| `administrative_units` | `parent_code` | `administrative_units.code` | **1:N** | `RESTRICT` | `fk_admin_units_parent` |
| `farmer_profiles` | `user_id` | `users.id` | **1:0..1** (backed by UNIQUE) | `RESTRICT` | `farmer_profiles_user_id_foreign` |
| `farmer_profiles` | `commune_code` | `administrative_units.code` | **1:N** | `RESTRICT` | `fk_farmer_profiles_commune` |
| `buyer_profiles` | `user_id` | `users.id` | **1:0..1** (backed by UNIQUE) | `RESTRICT` | `buyer_profiles_user_id_foreign` |
| `buyer_profiles` | `commune_code` | `administrative_units.code` | **1:N** | `RESTRICT` | `fk_buyer_profiles_commune` |
| `production_areas` | `commune_code` | `administrative_units.code` | **1:N** | `RESTRICT` | `fk_production_areas_commune` |
| `production_areas` | `farmer_id` | `users.id` | **1:N** | `RESTRICT` | `production_areas_farmer_id_foreign` |
| `production_area_documents` | `production_area_id` | `production_areas.id` | **1:N** | `CASCADE` | `production_area_documents_production_area_id_foreign` |
| `production_area_documents` | `reviewed_by` | `users.id` | **1:N** | `SET NULL` | `production_area_documents_reviewed_by_foreign` |
| `crop_seasons` | `production_area_id` | `production_areas.id` | **1:N** | `RESTRICT` | `crop_seasons_production_area_id_foreign` |
| `crop_seasons` | `crop_id` | `crops.id` | **1:N** | `SET NULL` | `fk_crop_seasons_crop` |
| `farming_logs` | `crop_season_id` | `crop_seasons.id` | **1:N** | `CASCADE` | `farming_logs_crop_season_id_foreign` |
| `farming_log_photos` | `farming_log_id` | `farming_logs.id` | **1:N** | `CASCADE` | `farming_log_photos_farming_log_id_foreign` |
| `harvest_listings` | `moderated_by` | `users.id` | **1:N** | `SET NULL` | `fk_listings_moderator` |
| `harvest_listings` | `crop_season_id` | `crop_seasons.id` | **1:N** | `RESTRICT` | `harvest_listings_crop_season_id_foreign` |
| `harvest_listings` | `farmer_id` | `users.id` | **1:N** | `RESTRICT` | `harvest_listings_farmer_id_foreign` |
| `buyer_demands` | `buyer_id` | `users.id` | **1:N** | `RESTRICT` | `fk_buyer_demands_buyer` |
| `buyer_demands` | `commune_code` | `administrative_units.code` | **1:N** | `RESTRICT` | `fk_buyer_demands_commune` |
| `buyer_demands` | `crop_id` | `crops.id` | **1:N** | `SET NULL` | `fk_buyer_demands_crop` |
| `buyer_demands` | `moderated_by` | `users.id` | **1:N** | `SET NULL` | `fk_buyer_demands_moderator` |
| `buyer_demands` | `province_code` | `administrative_units.code` | **1:N** | `RESTRICT` | `fk_buyer_demands_province` |
| `purchase_proposals` | `buyer_id` | `users.id` | **1:N** | `RESTRICT` | `purchase_proposals_buyer_id_foreign` |
| `purchase_proposals` | `farmer_id` | `users.id` | **1:N** | `RESTRICT` | `purchase_proposals_farmer_id_foreign` |
| `purchase_proposals` | `listing_id` | `harvest_listings.id` | **1:N** | `RESTRICT` | `purchase_proposals_listing_id_foreign` |
| `procurement_agreements` | `buyer_id` | `users.id` | **1:N** | `RESTRICT` | `procurement_agreements_buyer_id_foreign` |
| `procurement_agreements` | `cancelled_by_user_id` | `users.id` | **1:N** | `RESTRICT` | `procurement_agreements_cancelled_by_user_id_foreign` |
| `procurement_agreements` | `farmer_id` | `users.id` | **1:N** | `RESTRICT` | `procurement_agreements_farmer_id_foreign` |
| `procurement_agreements` | `listing_id` | `harvest_listings.id` | **1:N** | `RESTRICT` | `procurement_agreements_listing_id_foreign` |
| `procurement_agreements` | `proposal_id` | `purchase_proposals.id` | **1:0..1** (backed by UNIQUE) | `RESTRICT` | `procurement_agreements_proposal_id_foreign` |
| `contact_access_logs` | `harvest_listing_id` | `harvest_listings.id` | **1:N** | `CASCADE` | `contact_access_logs_harvest_listing_id_foreign` |
| `contact_access_logs` | `user_id` | `users.id` | **1:N** | `CASCADE` | `contact_access_logs_user_id_foreign` |
| `moderation_logs` | `admin_id` | `users.id` | **1:N** | `RESTRICT` | `moderation_logs_admin_id_foreign` |
| `crops` | `category_id` | `crop_categories.id` | **1:N** | `RESTRICT` | `crops_category_id_foreign` |
| `crops` | `publication_approved_by` | `users.id` | **1:N** | `SET NULL` | `crops_publication_approved_by_foreign` |
| `crop_growth_stages` | `crop_id` | `crops.id` | **1:N** | `CASCADE` | `crop_growth_stages_crop_id_foreign` |
| `crop_knowledge_sources` | `crop_id` | `crops.id` | **N:M** (bảng trung gian) | `CASCADE` | `crop_knowledge_sources_crop_id_foreign` |
| `crop_knowledge_sources` | `knowledge_source_id` | `knowledge_sources.id` | **N:M** (bảng trung gian) | `CASCADE` | `crop_knowledge_sources_knowledge_source_id_foreign` |

- **Quan hệ 1:0..1 (`UNIQUE` trên FK):** `farmer_profiles.user_id -> users.id`, `buyer_profiles.user_id -> users.id`, `procurement_agreements.proposal_id -> purchase_proposals.id`.
- **Quan hệ N:M:** `crops <-> knowledge_sources` thông qua bảng trung gian `crop_knowledge_sources` có `UNIQUE uq_crop_knowledge_source (crop_id, knowledge_source_id)`.
- **Tham chiếu đa hình logic (không tạo SQL FK):** `moderation_logs(target_type, target_id)` hỗ trợ `HARVEST_LISTING`, `PRODUCTION_AREA`, `USER`, `BUYER_DEMAND`.

---

## 3. Toàn bộ Ràng buộc `CHECK` (19) & Trigger (16)

### 3.1 Ràng buộc `CHECK` mức CSDL
| Bảng | Tên `CHECK` | Biểu thức thực tế trong MySQL 8.0.30 |
|---|---|---|
| `administrative_units` | `chk_admin_centroid_pair` | `(((`centroid_latitude` is null) and (`centroid_longitude` is null)) or ((`centroid_latitude` is not null) and (`centroid_longitude` is not null) and (`centroid_latitude` between -(90) and 90) and (`centroid_longitude` between -(180) and 180)))` |
| `production_areas` | `chk_prod_area_gps_pair` | `(((`exact_latitude` is null) and (`exact_longitude` is null)) or ((`exact_latitude` is not null) and (`exact_longitude` is not null) and (`exact_latitude` between -(90) and 90) and (`exact_longitude` between -(180) and 180)))` |
| `crop_seasons` | `chk_season_dates` | `((`expected_harvest_start` >= `start_date`) and (`expected_harvest_end` >= `expected_harvest_start`))` |
| `crop_seasons` | `chk_season_expected_yield_positive` | `((`expected_yield_kg` is null) or (`expected_yield_kg` > 0.00))` |
| `harvest_listings` | `chk_listing_available_non_negative` | `(`available_quantity_kg` >= 0.00)` |
| `harvest_listings` | `chk_listing_expected_positive` | `(`expected_quantity_kg` > 0.00)` |
| `harvest_listings` | `chk_listing_moderation_published` | `(((`moderation_status` in (_utf8mb4'PENDING',_utf8mb4'REJECTED')) and (`published_at` is null)) or (`moderation_status` in (_utf8mb4'APPROVED',_utf8mb4'FLAGGED',_utf8mb4'HIDDEN')))` |
| `harvest_listings` | `chk_listing_quantity_ceiling` | `((`committed_quantity_kg` + `reserved_quantity_kg`) <= `expected_quantity_kg`)` |
| `harvest_listings` | `chk_listing_rejection_reason` | `((`moderation_status` <> _utf8mb4'REJECTED') or ((`moderated_at` is not null) and (`moderation_note` is not null) and (char_length(trim(`moderation_note`)) > 0)))` |
| `buyer_demands` | `chk_demand_dates` | `(`needed_to_date` >= `needed_from_date`)` |
| `buyer_demands` | `chk_demand_mod_published` | `(((`moderation_status` in (_utf8mb4'PENDING',_utf8mb4'REJECTED')) and (`published_at` is null)) or (`moderation_status` in (_utf8mb4'APPROVED',_utf8mb4'HIDDEN')))` |
| `buyer_demands` | `chk_demand_qty_positive` | `(`required_quantity_kg` > 0.00)` |
| `buyer_demands` | `chk_demand_rejection_reason` | `((`moderation_status` <> _utf8mb4'REJECTED') or ((`moderated_at` is not null) and (`moderation_note` is not null) and (char_length(trim(`moderation_note`)) > 0)))` |
| `purchase_proposals` | `chk_proposal_buyer_not_farmer` | `(`buyer_id` <> `farmer_id`)` |
| `purchase_proposals` | `chk_proposal_qty_positive` | `(`proposed_quantity_kg` > 0.00)` |
| `procurement_agreements` | `chk_agreement_cancelled_actor` | `((`status` <> _utf8mb4'CANCELLED') or (`cancelled_by` = _utf8mb4'SYSTEM') or ((`cancelled_by` in (_utf8mb4'FARMER',_utf8mb4'BUYER')) and (`cancelled_by_user_id` is not null)))` |
| `procurement_agreements` | `chk_agreement_cancelled_state` | `(((`status` = _utf8mb4'CANCELLED') and (`cancelled_at` is not null) and (`cancelled_by` is not null) and (`cancellation_reason` is not null)) or (`status` <> _utf8mb4'CANCELLED'))` |
| `procurement_agreements` | `chk_agreement_confirmed_state` | `(((`status` = _utf8mb4'CONFIRMED') and (`farmer_confirmed_at` is not null) and (`buyer_confirmed_at` is not null) and (`confirmed_at` is not null)) or (`status` <> _utf8mb4'CONFIRMED'))` |
| `procurement_agreements` | `chk_agreement_qty_positive` | `(`agreed_quantity_kg` > 0.00)` |

### 3.2 Database Integrity Triggers (`16` Triggers)
| Tên Trigger | Bảng | Thời điểm | Chức năng kiểm soát toàn vẹn |
|---|---|---|---|
| `trg_buyer_demands_bi` | `buyer_demands` | `BEFORE INSERT` | Kiểm tra `buyer_id` là `BUYER`; `province_code` là `PROVINCE`; `commune_code` là `COMMUNE` thuộc đúng tỉnh (INSERT) |
| `trg_buyer_demands_bu` | `buyer_demands` | `BEFORE UPDATE` | Kiểm tra role `BUYER` và khớp cặp tỉnh/xã khi cập nhật `buyer_demands` (UPDATE) |
| `trg_buyer_profiles_bi` | `buyer_profiles` | `BEFORE INSERT` | Chặn gắn `buyer_profiles.user_id` nếu user không có role `BUYER` (INSERT) |
| `trg_buyer_profiles_bu` | `buyer_profiles` | `BEFORE UPDATE` | Chặn đổi `buyer_profiles.user_id` sang user không phải `BUYER` (UPDATE) |
| `trg_farmer_profiles_bi` | `farmer_profiles` | `BEFORE INSERT` | Chặn gắn `farmer_profiles.user_id` nếu user không có role `FARMER` (INSERT) |
| `trg_farmer_profiles_bu` | `farmer_profiles` | `BEFORE UPDATE` | Chặn đổi `farmer_profiles.user_id` sang user không phải `FARMER` (UPDATE) |
| `trg_harvest_listings_bi` | `harvest_listings` | `BEFORE INSERT` | Bảo đảm `harvest_listings.farmer_id` khớp chủ sở hữu `production_areas.farmer_id` của mùa vụ (INSERT) |
| `trg_harvest_listings_bu` | `harvest_listings` | `BEFORE UPDATE` | Bảo đảm nhất quán chủ sở hữu mùa vụ khi cập nhật `harvest_listings` (UPDATE) |
| `trg_moderation_logs_bi` | `moderation_logs` | `BEFORE INSERT` | Chặn ghi log duyệt nếu `admin_id` không có role `ADMIN` (INSERT) |
| `trg_moderation_logs_bu` | `moderation_logs` | `BEFORE UPDATE` | Chặn sửa `admin_id` sang user không phải `ADMIN` (UPDATE) |
| `trg_agreements_bi` | `procurement_agreements` | `BEFORE INSERT` | Bảo đảm `listing_id`, `farmer_id`, `buyer_id` khớp tuyệt đối với `purchase_proposals` nguồn (INSERT) |
| `trg_agreements_bu` | `procurement_agreements` | `BEFORE UPDATE` | Chặn sai lệch tham chiếu khi cập nhật `procurement_agreements` (UPDATE) |
| `trg_prod_areas_bi` | `production_areas` | `BEFORE INSERT` | Chặn gắn `production_areas.farmer_id` nếu user không có role `FARMER` (INSERT) |
| `trg_prod_areas_bu` | `production_areas` | `BEFORE UPDATE` | Chặn đổi `production_areas.farmer_id` sang user không phải `FARMER` (UPDATE) |
| `trg_purchase_proposals_bi` | `purchase_proposals` | `BEFORE INSERT` | Khớp `farmer_id` theo listing, `buyer_id` là `BUYER`, chặn tạo proposal cho listing chưa `APPROVED` (INSERT) |
| `trg_purchase_proposals_bu` | `purchase_proposals` | `BEFORE UPDATE` | Khớp tham chiếu listing/farmer/buyer khi cập nhật `purchase_proposals` (UPDATE) |

---

## 4. Xác minh các thay đổi qua Task 1–4

| Trường / Bảng | Kiểu thực tế | Nullable / Default | Ràng buộc & Ý nghĩa đã kiểm chứng |
|---|---|---|---|
| `crop_seasons.crop_id` | `bigint unsigned` | `YES` / DEFAULT NULL | Task 2: FK nullable `fk_crop_seasons_crop -> crops.id ON DELETE SET NULL`, cho phép chọn cây từ thư viện hoặc nhập tự do |
| `crop_seasons.expected_yield_kg` | `decimal(12,2) unsigned` | `YES` / DEFAULT NULL | Task 2: `CHECK (expected_yield_kg IS NULL OR expected_yield_kg > 0.00)`, tách biệt với `harvest_listings.expected_quantity_kg` |
| `buyer_demands.moderation_status` | `enum('PENDING','APPROVED','REJECTED','HIDDEN')` | `NO` / DEFAULT 'PENDING' | Task 3: Mặc định `PENDING`, Admin duyệt `APPROVED` mới mở cho Farmer; tách biệt với `status` (`OPEN/CLOSED/FULFILLED/CANCELLED`) |
| `harvest_listings.moderation_status` | `enum('PENDING','APPROVED','REJECTED','FLAGGED','HIDDEN')` | `NO` / DEFAULT 'PENDING' | Task 1: Mặc định `PENDING` (`chk_listing_moderation_published`, `chk_listing_rejection_reason`), Admin duyệt mới gán `published_at` |
| `production_areas.is_gps_public` | `tinyint(1)` | `NO` / DEFAULT '0' | Nền tảng BR-033b: Mặc định `0` (bảo mật GPS chính xác); hoàn toàn độc lập với `is_stats_public` |
| `production_areas.is_stats_public` | `tinyint(1)` | `NO` / DEFAULT '0' | Task 4: Mặc định `0`, chỉ tổng hợp vùng trồng lên `/map` khi `1` + đạt ngưỡng k >= 3 |
| `crop_seasons.is_stats_public` | `tinyint(1)` | `NO` / DEFAULT '0' | Task 4: Mặc định `0`, chỉ tổng hợp mùa vụ & sản lượng dự kiến lên `/map` khi `1` + `production_areas.is_stats_public=1` + k >= 3 |

---

## 5. Kết quả Đối chiếu & Điểm Cần Lưu Ý (Không lỗi BLOCKED)

1. **Khớp 100% cấu trúc bảng & cột:** Tất cả 20 bảng nghiệp vụ, cột, khóa, kiểu dữ liệu và trigger trong `mekagreen` khớp 100% với 25 file migration trong `backend/database/migrations/`. Không phát sinh sai lệch cần migration sửa bổ sung (**0 BLOCKED**).
2. **2 index thừa (non-unique) đã được ghi nhận rõ và giữ nguyên không tự sửa:**
   - `crops`: có cả `UNIQUE crops_slug_unique (slug)` và `INDEX idx_crops_slug (slug)`.
   - `knowledge_sources`: có cả `UNIQUE knowledge_sources_code_unique (code)` và `INDEX idx_knowledge_sources_code (code)`.
   - Các index tự sinh của FK (`fk_buyer_demands_commune`, `fk_farmer_profiles_commune`, v.v.) có `NON_UNIQUE = 1`, đã tách biệt rạch ròi với `UNIQUE` trong cả DBML và báo cáo này.
3. **Đồng bộ tài liệu ERD trước đây vs Bản Final (`docs/erd/final/`):**
   - Bản `docs/erd/mekagreen_schema_20_tables.sql` cũ chưa xuất kèm 16 trigger; `mekagreen_erd.dbml` cũ còn ghi chú thiếu `BUYER_DEMAND` tại `moderation_logs.target_type` và ghi chú cũ `Pending Migration` ở Group 4.
   - Thư mục `docs/erd/final/` đã khắc phục hoàn toàn bằng cách **export trực tiếp từ MySQL thực tế**: `mekagreen_final_schema.sql` (20 bảng + 16 triggers, đã test thực thi lại thành công trên DB tạm), `mekagreen_final_erd.dbml`, và `mekagreen_final_erd.png`.
4. **Kiểm chứng Restore Backup Task 4 (`mekagreen_pre_implement_004_20261121.sql`):**
   - Restore thành công vào DB phụ độc lập `mekagreen_restore_audit_005` (`22` bảng, `16` trigger, `0` sai lệch dữ liệu so với DB chính), chạy tiếp migration `000005` đạt `25` migration và **0 sai lệch cột/index** với DB chính, sau đó đã xóa DB tạm.
5. **7 bảng CSDL đã chuẩn hóa nhưng chưa xây đủ Eloquent Model/API/UI:**
   - Đã có bảng, FK, CHECK và trigger hoàn chỉnh: `production_area_documents`, `farming_logs`, `farming_log_photos`, `purchase_proposals`, `procurement_agreements`, `contact_access_logs`, và bảng trung gian `crop_knowledge_sources` (`Crop::sources()`).
6. **Phân biệt rõ chức năng ĐÃ HOÀN THÀNH vs CHƯA TRIỂN KHAI (Truth Gate):**

| Phân hệ / Tính năng | Trạng thái thực tế | Ghi chú phạm vi |
|---|---|---|
| Auth, Role (`FARMER`/`BUYER`/`ADMIN`), `ACTIVE`/`SUSPENDED`, Profile Onboarding | **Đã hoàn thành & tested** | Bảo vệ bằng Sanctum + `EnsureUserIsActive` + Policy |
| Địa giới 8 tỉnh/thành + 854 xã Nam Bộ sau sáp nhập 2025 (QĐ 19/2025/QĐ-TTg) | **Đã hoàn thành & tested** | `administrative_units` (`862` dòng), không dùng địa giới cũ |
| Quản lý vùng trồng & Bản đồ cá nhân Farmer (`production_areas`) | **Đã hoàn thành & tested** | Có `is_gps_public` mặc định `false`, thêm `is_stats_public` mặc định `false` |
| Quản lý mùa vụ (`crop_seasons`: `crop_id`, `expected_yield_kg`, UI & API) | **Đã hoàn thành & tested** | Tách sản lượng mùa vụ với `harvest_listings`, chống cộng trùng |
| Nhu cầu thu mua (`buyer_demands`), Admin duyệt công bố & Đối chiếu đầu ra (`OutputMatchingService`) | **Đã hoàn thành & tested** | Không phải sàn TMĐT; gợi ý điểm `0–100` & `is_transaction = false` |
| Tiền kiểm `harvest_listings` & `GET /api/buyer/approved-supplies` | **Backend đã hoàn thành & tested** | API Farmer tạo/đóng `harvest_listings` & UI Buyer gửi đề nghị đang chờ pha sau |
| Backend API Bản đồ nông nghiệp công khai (`/api/public/map/options`, `/api/public/map/stats`) | **Backend đã hoàn thành & tested** | Ngưỡng `>= 3` Farmer độc lập, chống suy luận ngược, ẩn `centroid` nếu chưa xác minh GIS |
| Frontend Redesign `/map` & UI gạt `is_stats_public` cho Farmer | **Chưa triển khai** | Dành cho Giai đoạn 5 sau khi Owner duyệt |
| Dữ liệu tọa độ tâm tỉnh/xã & ranh giới GeoJSON | **Chưa có nguồn xác minh** | `centroid_latitude`/`centroid_longitude` giữ `NULL`, không bịa tọa độ |
| Thư viện cây trồng (`crops` + `crop_categories`) | **Schema & API Gate hoàn thành (`0` dòng dữ liệu công bố)** | Chỉ hiển thị dữ liệu khi Owner duyệt nội dung chuẩn xác |
| Đề nghị thu mua (`purchase_proposals`), Thỏa thuận (`procurement_agreements`), Nhật ký (`farming_logs`), Giấy tờ (`production_area_documents`) | **Đã có Schema + Trigger + DB Test; API/UI chưa triển khai** | Sẵn sàng mở rộng theo lộ trình |
| MEKA AI (hỗ trợ bệnh cây / gợi ý canh tác bằng AI) | **Chưa triển khai** | Thay thế nhãn SmartFarm 3D trên Frontend; không thuộc scope Task 1–5 |

---

**Kết luận kiểm toán:** Cơ sở dữ liệu MySQL `mekagreen` (`20` bảng nghiệp vụ, `25/25` migration, `37` khóa ngoại, `19` CHECK, `16` trigger) **ĐỦ ĐIỀU KIỆN ĐỂ OWNER VẼ VÀ NỘP SƠ ĐỒ ERD CHÍNH THỨC CHO ĐỒ ÁN**.

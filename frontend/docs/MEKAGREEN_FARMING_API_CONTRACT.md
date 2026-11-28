# MEKAGREEN — FARMING SOLUTIONS API CONTRACT & INTEGRATION SPECIFICATION

**Dự án:** `MEKAGREEN`  
**Tài liệu:** Hợp đồng Dữ liệu & Đặc tả Tích hợp Frontend – Backend (Farming Hub)  
**Phạm vi địa lý bất biến:** `SOUTHERN_VIETNAM_ONLY`  
**Phiên bản:** `1.0.0-FE001`  
**Ngày lập:** 11/11/2026  

---

## I. MỤC TIÊU & NGUYÊN TẮC PHÂN LOẠI TRẠNG THÁI ENDPOINT

Tài liệu này xác lập hợp đồng giao tiếp chuẩn giữa Frontend React/TypeScript và Backend Laravel 10 cho toàn bộ 5 phân hệ canh tác cốt lõi của **MEKAGREEN**.

### Bảng phân loại trạng thái độ tin cậy của Endpoint:
| Nhãn trạng thái | Ý nghĩa kỹ thuật | Mức độ tin cậy để tích hợp Frontend |
| :--- | :--- | :---: |
| **`[EXISTING_CODE]`** | Đã tìm thấy mã nguồn (Route, Controller, Resource) trong Backend repository. | 🟡 Chưa đủ (Cần đối chiếu test) |
| **`[TESTED]`** | Đã có bộ kiểm thử tự động (Feature/Unit Test) xác minh tính đúng đắn trên môi trường test. | 🟢 Sẵn sàng tích hợp contract |
| **`[LIVE_VERIFIED]`** | Đã xác minh thực tế qua mạng khi dịch vụ Backend + MySQL đang chạy trực tiếp. | 🚀 Sẵn sàng production call |
| **`[PROPOSED]`** | Đề xuất từ Frontend cần Backend triển khai tiếp trong các pha F2–F4; Backend hiện chưa thống nhất hoặc chưa có route. | ⚪ Tuyệt đối KHÔNG gọi thật |

> [!IMPORTANT]
> **Quy tắc bất biến:** Tuyệt đối không khẳng định một endpoint đang hoạt động thực tế chỉ vì tìm thấy code trong source. Chỉ gọi API khi endpoint đạt tối thiểu `[TESTED]` và được Owner cho phép chuyển đổi.

---

## II. DANH MỤC 5 MODULE LÕI & TRẠNG THÁI TỔNG THỂ

| Phân hệ | Endpoint chính | HTTP Method | Trạng thái hiện tại | Phân quyền |
| :--- | :--- | :---: | :---: | :---: |
| **1. Thư viện cây trồng** | `/api/crop-categories` | `GET` | `[EXISTING_CODE] [TESTED]` | Public |
| | `/api/crops` | `GET` | `[EXISTING_CODE] [TESTED]` | Public |
| | `/api/crops/{slug}` | `GET` | `[EXISTING_CODE] [TESTED]` | Public |
| **2. Vườn của tôi** | `/api/farmer/production-areas` | `GET`, `POST` | `[EXISTING_CODE] [TESTED]` | Role: `FARMER` |
| | `/api/farmer/production-areas/{id}` | `GET`, `PUT` | `[EXISTING_CODE] [TESTED]` | Role: `FARMER` |
| **3. Lịch mùa vụ** | `/api/farmer/seasons` | `GET`, `POST` | `[EXISTING_CODE] [TESTED]` | Role: `FARMER` |
| | `/api/farmer/seasons/statistics` | `GET` | `[EXISTING_CODE] [TESTED]` | Role: `FARMER` |
| | `/api/farmer/seasons/{id}` | `GET`, `PUT`, `PATCH`, `DELETE` | `[EXISTING_CODE] [TESTED]` | Role: `FARMER` |
| **4. Nhật ký canh tác** | `/api/farmer/seasons/{id}/tasks` | `GET`, `POST` | `[PROPOSED]` | Role: `FARMER` |
| | `/api/farmer/tasks/{id}/toggle` | `PATCH` | `[PROPOSED]` | Role: `FARMER` |
| | `/api/farmer/seasons/{id}/logs` | `GET`, `POST` | `[PROPOSED]` | Role: `FARMER` |
| **5. Thống kê** | `/api/farmer/dashboard/stats` | `GET` | `[PROPOSED]` | Role: `FARMER` |
| **6. Nhu cầu thu mua & Đối chiếu đầu ra** | `/api/buyer/demands`, `/api/buyer/demands/{id}` | `GET`, `POST`, `PUT`, `PATCH`, `DELETE` | `[EXISTING_CODE] [TESTED]` | Role: `BUYER` |
| | `/api/buyer/approved-supplies` | `GET` | `[EXISTING_CODE] [TESTED]` | Role: `BUYER` |
| | `/api/farmer/buyer-demands` | `GET` | `[EXISTING_CODE] [TESTED]` | Role: `FARMER` |
| | `/api/farmer/output-matches` | `GET` | `[EXISTING_CODE] [TESTED]` | Role: `FARMER` |
| | `/api/admin/buyer-demands`, `/approve`, `/reject` | `GET`, `POST` | `[EXISTING_CODE] [TESTED]` | Role: `ADMIN` |
| **7. Bản đồ nông nghiệp công khai (`/map`)** | `/api/public/map/options` | `GET` | `[EXISTING_CODE] [TESTED]` | Public |
| | `/api/public/map/stats` | `GET` | `[EXISTING_CODE] [TESTED]` | Public |

---

## III. ĐẶC TẢ CHI TIẾT TỪNG PHÂN HỆ

### MODULE 1: THƯ VIỆN CÂY TRỒNG (CROP LIBRARY)

#### 1.1 `GET /api/crop-categories`
- **Trạng thái:** `[EXISTING_CODE] [TESTED]` (Triển khai tại `CropController::categories()`, test tại `CropLibraryPublicationSafetyTest.php`).
- **Phân quyền:** Public (Không yêu cầu xác thực).
- **Mô tả:** Trả về danh sách 6 nhóm cây trồng Nam Bộ (`fruit`, `food_crop`, `vegetable`, `industrial`, `legume`, `flower_ornamental`).
- **Phản hồi thành công (HTTP 200):**
  ```json
  {
    "data": [
      {
        "id": 1,
        "key": "fruit",
        "name": "Cây ăn trái",
        "slug": "cay-an-trai",
        "description": "Các loại cây ăn quả nhiệt đới chủ lực Nam Bộ.",
        "icon_name": "Apple",
        "display_order": 1
      }
    ],
    "total": 6,
    "scope": "SOUTHERN_VIETNAM_ONLY"
  }
  ```

#### 1.2 `GET /api/crops`
- **Trạng thái:** `[EXISTING_CODE] [TESTED]`.
- **Phân quyền:** Public.
- **Quy tắc Publication Safety Gate:** Chỉ trả về các bản ghi đáp ứng **đồng thời 4 điều kiện**:
  1. `authoring_status === 'verified'`
  2. `is_public === true` (Quyết định của Human Owner)
  3. `reviewed_by` không được để trống
  4. `reviewed_at` không được null
  *(Mọi bản ghi `draft`, `source_checked`, hoặc `verified` thiếu cờ `is_public` bị loại bỏ 100% tại tầng truy vấn SQL)*.
- **Tham số truy vấn (Query Parameters):**
  - `category` (string, optional): Lọc theo key (`fruit`) hoặc slug (`cay-an-trai`).
  - `q` (string, optional, max 100): Tìm kiếm theo tên thông thường hoặc tên khoa học.
  - `per_page` (integer, optional, min 1, max 50, default 15).
  - `page` (integer, optional, default 1).
- **Phản hồi thành công khi CÓ bài xuất bản (HTTP 200):**
  ```json
  {
    "data": [
      {
        "id": 1,
        "code": "crop-xoai",
        "slug": "xoai-cat-hoa-loc",
        "common_name": "Xoài Cát Hòa Lộc",
        "scientific_name": "Mangifera indica L.",
        "category": {
          "id": 1,
          "key": "fruit",
          "name": "Cây ăn trái",
          "slug": "cay-an-trai",
          "description": "...",
          "icon_name": "Apple",
          "display_order": 1
        },
        "short_description": "Giống xoài đặc sản trứ danh vùng Đồng Tháp và Tiền Giang.",
        "regional_suitability": "Đồng Tháp, Tiền Giang, An Giang",
        "status": "verified",
        "growth_stages_count": 5
      }
    ],
    "meta": {
      "current_page": 1,
      "per_page": 15,
      "total": 1,
      "scope": "SOUTHERN_VIETNAM_ONLY",
      "publication_gate": "ENFORCED"
    }
  }
  ```
- **Phản hồi khi CHƯA CÓ bài xuất bản (HTTP 200 - Empty State):**
  ```json
  {
    "data": [],
    "meta": {
      "current_page": 1,
      "per_page": 15,
      "total": 0,
      "scope": "SOUTHERN_VIETNAM_ONLY",
      "publication_gate": "ENFORCED"
    }
  }
  ```
- **Bảo mật dữ liệu nội bộ:** Tuyệt đối không bao gồm `authoring_status`, `publication_notes`, `publication_approved_by`, hay internal user IDs.

#### 1.3 `GET /api/crops/{slug}`
- **Trạng thái:** `[EXISTING_CODE] [TESTED]`.
- **Phân quyền:** Public.
- **Phản hồi thành công (HTTP 200):** Trả về chi tiết đầy đủ gồm giai đoạn sinh trưởng (`growth_stages`) và tài liệu nguồn đối chiếu (`sources`).
- **Phản hồi khi bản ghi không tồn tại hoặc chưa duyệt (HTTP 404):**
  ```json
  {
    "message": "Không tìm thấy thông tin cây trồng hoặc nội dung chưa được phê duyệt công bố.",
    "scope": "SOUTHERN_VIETNAM_ONLY"
  }
  ```

---

### MODULE 2: VƯỜN CỦA TÔI (MY GARDENS / PRODUCTION AREAS)

#### 2.1 `GET /api/farmer/production-areas`
- **Trạng thái:** `[EXISTING_CODE] [TESTED]` (Triển khai tại `ProductionAreaController::index()`).
- **Phân quyền:** Role `FARMER` (Yêu cầu đăng nhập session Sanctum).
- **Tham số:** `page`, `per_page`.
- **Phản hồi thành công (HTTP 200):**
  ```json
  {
    "data": [
      {
        "id": 1,
        "farmer_id": 10,
        "name": "Vườn Xoài Cát Hòa Lộc Lô 1",
        "internal_code": "V-DT-01",
        "certified_area_code": "VN-GAP-2026-082",
        "area_value": "1.50",
        "area_unit": "ha",
        "exact_latitude": "10.4501230",
        "exact_longitude": "105.6321450",
        "is_gps_public": false,
        "farming_standard": "VietGAP",
        "status": "ACTIVE",
        "commune": {
          "code": "28405",
          "name": "Xã Mỹ Đức Tây",
          "level": "COMMUNE",
          "parent": {
            "code": "82",
            "name": "Tỉnh Đồng Tháp",
            "level": "PROVINCE"
          }
        }
      }
    ],
    "meta": {
      "current_page": 1,
      "total": 1
    }
  }
  ```

#### 2.2 `POST /api/farmer/production-areas`
- **Trạng thái:** `[EXISTING_CODE] [TESTED]`.
- **Phân quyền:** Role `FARMER` đã hoàn thiện hồ sơ (`is_profile_completed === true`).
- **Lỗi khi chưa hoàn thiện hồ sơ (HTTP 403):**
  ```json
  {
    "message": "Nông dân cần hoàn thiện hồ sơ trước khi tạo vùng sản xuất."
  }
  ```
- **Validation Rules:**
  - `name`: required, string, max:150
  - `commune_code`: required, exists:administrative_units,code (level=COMMUNE)
  - `area_value`: required, numeric, gt:0, max 2 chữ số thập phân
  - `area_unit`: in:ha,m2 (default: ha)
  - `exact_latitude`, `exact_longitude`: nullable, pair check (-90..90, -180..180)

---

### MODULE 3: LỊCH MÙA VỤ (CROP SEASONS)

> [!NOTE]
> Đã triển khai ở Giai đoạn 2 với migrations `2026_10_17_000006` + `2026_11_21_000003`, `CropSeasonController`, `CropSeasonService`, `CropSeasonPolicy` và kiểm thử tự động trong `CropSeasonApiTest.php`.
> **Quy tắc chống cộng trùng sản lượng:** `crop_seasons.expected_yield_kg` là sản lượng dự kiến **cả mùa vụ**, tách biệt hoàn toàn với `harvest_listings.expected_quantity_kg` (sản lượng từng đợt đăng hỗ trợ đầu ra). Hệ thống **không bao giờ cộng gộp** hai đại lượng này trong các API thống kê.

#### 3.1 `GET /api/farmer/seasons` `[EXISTING_CODE] [TESTED]`
- **Phân quyền:** Role `FARMER` đang hoạt động (chỉ trả về mùa vụ thuộc vùng trồng do chính Nông dân đó sở hữu).
- **Query Params:** `production_area_id` (optional), `status` (`ALL`, `PLANNING`, `ACTIVE`, `HARVESTING`, `COMPLETED`, `CANCELLED`), `per_page` (1..100, default 15), `page`.
- **Phản hồi thành công (HTTP 200):**
  ```json
  {
    "data": [
      {
        "id": 1,
        "production_area_id": 1,
        "crop_id": 1,
        "crop_source_mode": "LIBRARY",
        "season_name": "Vụ Nghịch 2026-2027",
        "crop_name": "Xoài Cát Hòa Lộc",
        "variety": "Ghép cành Hòa Lộc",
        "category": "fruit",
        "expected_yield_kg": "10000.00",
        "start_date": "2026-11-15",
        "expected_harvest_start": "2027-03-20",
        "expected_harvest_end": "2027-04-05",
        "status": "ACTIVE",
        "production_area": {
          "id": 1,
          "name": "Vườn Xoài Cát Hòa Lộc Lô 1",
          "area_value": "1.50",
          "area_unit": "ha",
          "status": "ACTIVE"
        },
        "harvest_output_summary": {
          "active_listings_count": 1,
          "listings_expected_quantity_kg": "4000.00",
          "committed_quantity_kg": "0.00",
          "reserved_quantity_kg": "0.00",
          "unlisted_expected_yield_kg": "6000.00"
        }
      }
    ],
    "meta": {
      "current_page": 1,
      "per_page": 15,
      "total": 1
    },
    "yield_statistics": {
      "seasons_count": 1,
      "active_seasons_count": 1,
      "seasons_with_expected_yield_count": 1,
      "season_expected_yield_total_kg": "10000.00",
      "active_harvest_listings_count": 1,
      "listed_harvest_quantity_total_kg": "4000.00",
      "committed_harvest_quantity_total_kg": "0.00",
      "reserved_harvest_quantity_total_kg": "0.00",
      "double_counting_prevented": true,
      "accounting_rule": "crop_seasons.expected_yield_kg (ước tính toàn vụ) và harvest_listings.expected_quantity_kg (tổng sản lượng các đợt đã đăng hỗ trợ đầu ra) là hai chỉ số tách biệt, tuyệt đối không cộng gộp."
    }
  }
  ```

#### 3.2 `GET /api/farmer/seasons/statistics` `[EXISTING_CODE] [TESTED]`
- **Phân quyền:** Role `FARMER` đang hoạt động.
- **Query Params:** `production_area_id` (optional), `status` (optional).
- **Mô tả:** Trả về khối `data` cùng cấu trúc như `yield_statistics` nêu trên, đảm bảo tách biệt `season_expected_yield_total_kg` với `listed_harvest_quantity_total_kg`.

#### 3.3 `POST /api/farmer/seasons` `[EXISTING_CODE] [TESTED]`
- **Phân quyền:** Role `FARMER` đang hoạt động; `production_area_id` bắt buộc thuộc quyền sở hữu của Farmer (IDOR trả về HTTP `403`).
- **Body JSON:**
  ```json
  {
    "production_area_id": 1,
    "crop_id": 1,
    "season_name": "Vụ Nghịch 2026-2027",
    "crop_name": "Xoài Cát Hòa Lộc",
    "variety": "Ghép cành",
    "category": "fruit",
    "expected_yield_kg": "10000.00",
    "start_date": "2026-11-15",
    "expected_harvest_start": "2027-03-20",
    "expected_harvest_end": "2027-04-05",
    "status": "PLANNING"
  }
  ```
- **Ràng buộc kiểm tra (Validation & Integrity):**
  - `crop_id`: optional/nullable. Nếu truyền lên, phải là cây trồng đã vượt Publication Gate trong bảng `crops` (nếu chưa duyệt hoặc không tồn tại trả về HTTP `422`). Có thể truyền `null` cho cây chưa có trong thư viện.
  - `crop_name`, `category`: bắt buộc nếu `crop_id` là `null`; nếu có `crop_id` và bỏ trống thì hệ thống tự lấy giá trị chuẩn từ thư viện.
  - `expected_yield_kg`: optional/nullable, nếu có phải là số dương `> 0.00`, tối đa 2 chữ số thập phân (`CHECK chk_season_expected_yield_positive`).
  - `expected_harvest_start >= start_date` và `expected_harvest_end >= expected_harvest_start` (`CHECK chk_season_dates`, vi phạm trả về HTTP `422`).

#### 3.4 `GET / PUT / PATCH / DELETE /api/farmer/seasons/{id}` `[EXISTING_CODE] [TESTED]`
- **Phân quyền:** Role `FARMER` sở hữu vùng trồng của mùa vụ (người khác trả về `403`, không tồn tại trả về `404`).
- `DELETE`: Chặn xóa với HTTP `422` nếu mùa vụ đã có `harvest_listings` liên kết (`ON DELETE RESTRICT`).

---

### MODULE 4: NHẬT KÝ CANH TÁC & CÔNG VIỆC (TASKS & LOGS)

> [!NOTE]
> Bảng CSDL `farming_logs` và `farming_log_photos` đã có migration `000007` & `000008`. Endpoint dưới đây là đề xuất cho pha **F3**.

#### 4.1 `GET /api/farmer/seasons/{season_id}/tasks` `[PROPOSED]`
- **Phân quyền:** Role `FARMER` (sở hữu mùa vụ).
- **Phản hồi đề xuất (HTTP 200):**
  ```json
  {
    "data": [
      {
        "id": 1,
        "crop_season_id": 1,
        "title": "Bón phân hữu cơ đợt 1",
        "task_type": "FERTILIZING",
        "due_date": "2026-11-20",
        "status": "PENDING",
        "priority": "HIGH"
      }
    ]
  }
  ```

#### 4.2 `PATCH /api/farmer/tasks/{id}/toggle` `[PROPOSED]`
- **Chức năng:** Đánh dấu hoàn thành công việc $\to$ Tự động gợi ý chuyển thành nhật ký canh tác.

#### 4.3 `GET /api/farmer/seasons/{season_id}/logs` `[PROPOSED]`
- **Phân quyền:** Role `FARMER`.
- **Phản hồi đề xuất (HTTP 200):**
  ```json
  {
    "data": [
      {
        "id": 1,
        "crop_season_id": 1,
        "log_date": "2026-11-20",
        "activity_type": "FERTILIZING",
        "title": "Hoàn thành bón phân hữu cơ gốc",
        "description": "Bón 5kg phân hữu cơ vi sinh mỗi gốc, kết hợp xới nhẹ xung quanh tán.",
        "photos": [
          {
            "id": 1,
            "photo_url": "photos/logs/1_fert_1.jpg",
            "caption": "Bón phân hữu cơ gốc cây xoài"
          }
        ]
      }
    ]
  }
  ```

---

### MODULE 5: THỐNG KÊ (DASHBOARD STATISTICS)

> [!NOTE]
> Thống kê được tính toán bằng truy vấn động (dynamic aggregation) từ số liệu thực của nông dân. **Tuyệt đối không lưu dữ liệu thống kê tĩnh**. Đề xuất cho pha **F4**.

#### 5.1 `GET /api/farmer/dashboard/stats` `[PROPOSED]`
- **Phân quyền:** Role `FARMER`.
- **Phản hồi đề xuất (HTTP 200):**
  ```json
  {
    "data": {
      "total_production_areas": 2,
      "total_active_seasons": 1,
      "total_pending_tasks": 3,
      "completed_tasks_rate_percent": 65,
      "recent_logs_count_30d": 8,
      "upcoming_harvests_count": 1
    },
    "scope": "SOUTHERN_VIETNAM_ONLY"
  }
  ```

---

## IV. NGUYÊN TẮC BẢO MẬT & PHÂN QUYỀN TRUY CẬP

1. **Phân quyền dựa trên Cookie Session (Sanctum SPA):**
   - Header bắt buộc: `X-XSRF-TOKEN`, `Accept: application/json`.
   - Cấu hình Axios: `withCredentials: true`.
2. **Chống IDOR (Insecure Direct Object Reference):**
   - Mọi truy vấn Vườn (`production_areas`), Mùa vụ (`crop_seasons`), Công việc (`season_tasks`), Nhật ký (`farming_logs`) đều được Backend kiểm tra quyền sở hữu:
     `$user->id === $record->farmer_id` (hoặc thông qua quan hệ với `production_area.farmer_id`).
   - Nếu vi phạm: Trả về HTTP `403 Forbidden` hoặc HTTP `404 Not Found`.
3. **Phân biệt rạch ròi Khách và Nông dân tại Frontend:**
   - Khách (chưa đăng nhập): Chỉ gọi các endpoint thuộc Module 1 (`/api/crop-categories`, `/api/crops`).
   - Nông dân (đã đăng nhập role `FARMER`): Được phép gọi Module 2 (`/api/farmer/production-areas`), Module 3 (`/api/farmer/seasons`, `/api/farmer/seasons/statistics`), Module 6 (`/api/farmer/buyer-demands`, `/api/farmer/output-matches`) và các module cá nhân tiếp theo khi được kích hoạt.
   - Đối tác thu mua (`BUYER`): Được phép quản lý `/api/buyer/demands`, xem nguồn cung đã duyệt qua `/api/buyer/approved-supplies` (không lộ `crop_seasons` hay GPS riêng tư).

---

### MODULE 6: NHU CẦU THU MUA & ĐỐI CHIẾU ĐẦU RA (BUYER DEMANDS & OUTPUT MATCHING)

> [!NOTE]
> Triển khai ở Giai đoạn 3 qua migration `2026_11_21_000004_create_buyer_demands_and_moderation_updates.php`, `BuyerDemandController`, `FarmerOutputController`, `AdminModerationController`, `OutputMatchingService` và test `BuyerDemandAndMatchingTest.php`.

- **Buyer CRUD (`/api/buyer/demands`):** Tin mới mặc định `status = OPEN` và `moderation_status = PENDING`. Sửa nội dung chính trên tin đã `APPROVED`/`REJECTED` tự động đặt lại `PENDING`. Buyer chỉ thao tác trên nhu cầu của chính mình (`BuyerDemandPolicy`, IDOR `403`).
- **Admin Moderation (`/api/admin/buyer-demands`, `/approve`, `/reject`):** Duyệt công bố (`APPROVED`, gán `published_at`) hoặc từ chối (`REJECTED` bắt buộc có lý do, giữ `published_at = NULL`) và ghi `moderation_logs` (`target_type = BUYER_DEMAND`).
- **Farmer Discovery & Output Matching (`/api/farmer/buyer-demands`, `/api/farmer/output-matches`):** Chỉ trả về nhu cầu đã `APPROVED`, `OPEN`, còn hạn (`needed_to_date >= today`). Thuật toán đối chiếu chỉ chạy trên mùa vụ thuộc quyền sở hữu của Farmer đăng nhập; chấm điểm `0..100` theo cây trồng (`40`), khu vực (`20`), thời gian thu hoạch (`20`), sản lượng dự kiến mùa vụ (`20`), trả kèm `is_transaction = false` và khuyến cáo tham khảo (không phải sàn TMĐT).
- **Buyer Supply Discovery (`/api/buyer/approved-supplies`):** Trả về duy nhất các `harvest_listings` đã `APPROVED` + `published_at IS NOT NULL` + `status != CANCELLED`, tuân thủ BR-033b (không lộ GPS khi `is_gps_public = false`) và BR-037 (không lộ SĐT/Zalo/email hoặc sản lượng mùa vụ nội bộ của Nông dân).

---

### MODULE 7: BẢN ĐỒ NÔNG NGHIỆP CÔNG KHAI (`/api/public/map/*`)

> [!NOTE]
> Triển khai ở Giai đoạn 4 qua migration `2026_11_21_000005_add_public_stats_consent_and_map_indexes.php`, `PublicMapStatsRequest`, `PublicMapStatsService`, `PublicMapController` và test `PublicMapApiTest.php`. Giao diện `/map` Frontend giữ nguyên phạm vi thiết kế lại ở giai đoạn tiếp theo.

- **`GET /api/public/map/options` `[EXISTING_CODE] [TESTED]`:** Trả về danh mục 8 tỉnh/thành Nam Bộ chuẩn QĐ 19/2025/QĐ-TTg, 6 nhóm cây trồng và danh sách cây trồng đã vượt Publication Safety Gate (`Crop::published()`). Tọa độ tâm giữ `null` (`coordinates_verified: false`) nếu chưa có nguồn GIS chính thức.
- **`GET /api/public/map/stats` `[EXISTING_CODE] [TESTED]`:**
  - **Query params:** `province_code` (chỉ nhận 8 mã Nam Bộ `75, 79, 80, 82, 86, 91, 92, 96`), `category`, `crop_id` (đã duyệt công bố), `crop` (tối thiểu 2 ký tự), `harvest_month` (`YYYY-MM`) hoặc `harvest_from` / `harvest_to` (tự động chuẩn hóa về ranh giới tháng `MONTH`). Chặn (`422`) các tham số `commune_code`, `farmer_id`, `production_area_id`.
  - **Ngưỡng ẩn danh & Quyền đồng ý:** Vùng trồng (`production_areas.is_stats_public`) và mùa vụ (`crop_seasons.is_stats_public`) mặc định `false`, tách biệt hoàn toàn với `is_gps_public`. Mỗi nhóm thống kê (`area_stats`, `season_stats`, `published_supply_stats`, `crop_breakdown`, `harvest_month_breakdown`) chỉ công bố khi có **>= 3 Farmer `ACTIVE` độc lập** và thỏa điều kiện phần bù (`complement == 0 || complement >= 3`).
  - **Tách bạch đại lượng & Empty State:** Trả về 3 khối số liệu độc lập (diện tích quy đổi `ha`, `expected_yield_kg` của mùa vụ đang triển khai, và sản lượng nguồn cung `harvest_listings` đã `APPROVED`), không cộng gộp hay nhân bản khi JOIN; không lộ GPS chính xác, danh tính hay số điện thoại; trả `data.provinces = []`, `data.summary = null`, `meta.has_sufficient_data = false` khi chưa đủ ngưỡng.

---

## V. CHIẾN LƯỢC CHUYỂN ĐỔI FRONTEND (FE-002 HANDOFF)

1. **Giai đoạn FE-001 (Hiện tại):**
   - Frontend hiển thị 5 module chức năng và liên kết thực `/farmer/production-areas` khi đã đăng nhập.
   - Thư viện cây trồng đọc từ Publication Gate cục bộ (`publicDataset.ts`) để bảo vệ 100% dữ liệu khi backend chưa kết nối live.
2. **Giai đoạn FE-002 (Khi được Owner phê duyệt kết nối API):**
   - Khởi tạo `frontend/src/features/farming/services/cropService.ts`.
   - Kết nối `GET /api/crops` và `GET /api/crop-categories`.
   - Cung cấp Graceful Fallback: Nếu API gặp lỗi hoặc chưa có bài nào xuất bản, tiếp tục hiển thị thông báo "Đang cập nhật kiến thức" thân thiện.


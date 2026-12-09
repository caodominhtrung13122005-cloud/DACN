# MEKAGREEN — Tài liệu Quy ước Cấu trúc Phản hồi API (P3-03)

- **Phạm vi:** Rà soát hiện trạng JSON response envelope trên các API đang hoạt động tại `backend/routes/api.php` và đề xuất quy ước thống nhất cho API mới.
- **Trạng thái tái cấu trúc API cũ:** **`DEFERRED_REFACTOR`** — **không** thay đổi response contract, key JSON hoặc cấu trúc API đang hoạt động ở Phase 3 để bảo toàn 100% tương thích với Frontend và bộ kiểm thử PHPUnit.

---

## 1. Hiện trạng các mẫu Response Envelope đang tồn tại

| Nhóm Endpoint | Cấu trúc JSON thành công hiện tại | Quy ước đặt tên key | Ghi chú không nhất quán |
| :--- | :--- | :--- | :--- |
| **Resource Collection (Phân trang chuẩn Laravel)** (`/api/crops`, `/api/farmer/production-areas`, `/api/farmer/seasons`, `/api/farmer/harvest-listings`, `/api/buyer/approved-supplies`, `/api/admin/users`, `/api/admin/proposals`, `/api/admin/agreements`) | `{ "data": [...], "links": {...}, "meta": {...} }` | `snake_case` | Một số endpoint gắn thêm key cấp gốc (`saved_listing_ids`, `summary`). |
| **Resource Đơn lẻ / CRUD** (`/api/farmer/production-areas/{id}`, `/api/farmer/reminders`, `/api/agreements/{id}`) | `{ "data": {...} }` hoặc `{ "message": "...", "data": {...} }` | `snake_case` | Một số mutation trả thêm `deduplicated: bool`, một số chỉ trả `data`, một số trả kèm `agreement` ngang cấp `data` (vd: accept proposal). |
| **Meka AI** (`/api/farming/ai-assistant`, `/api/farming/ai-conversations*`) | `{ "success": true, "data": {...}, "meta": {...} }` / lỗi: `{ "success": false, "message": "..." }` | `camelCase` (`conversationId`, `currentPage`, `hasMore`) | Khác với toàn bộ API còn lại vốn không dùng cờ `success` và dùng `snake_case`. |
| **Bản đồ công khai & Tổng quan** (`/api/public/map/options`, `/api/public/map/stats`, `/api/buyer/supply-map-summary`) | `/options`: `{ "provinces": [...], "categories": [...], "crops": [...], "meta": {...} }`; `/stats`: `{ "data": { "provinces": [...], "summary": {...} }, "meta": {...} }` | `snake_case` | `/options` đặt trực tiếp ở root thay vì bọc trong `data`. |
| **Xác thực & Hồ sơ** (`/api/login`, `/api/register`, `/api/me`, `/api/profile`) | `{ "message": "...", "user": {...} }` hoặc `{ "user": {...}, "is_profile_completed": bool }` | `snake_case` | Dùng key domain (`user`, `profile`) ở root thay vì `data`. |
| **Lỗi Validation & Exception** | Laravel mặc định `{ "message": "...", "errors": { "field": ["..."] } }`; riêng Meka AI `{ "success": false, "message": "..." }` | `snake_case` | Không có mã lỗi máy đọc (`error_code`) thống nhất. |

---

## 2. Điểm chưa nhất quán cần ghi nhận (`DEFERRED_REFACTOR`)

1. **Pha trộn `camelCase` và `snake_case`:** Nhóm Meka AI dùng `camelCase`, trong khi toàn bộ Farmer/Buyer/Admin/Public Map dùng `snake_case`.
2. **Trộn lẫn envelope `data` và key domain ở root:** `/api/me` trả `user`, `/api/public/map/options` trả thẳng mảng ở root, `accept proposal` trả kèm `agreement` ở root.
3. **Cờ `success` chỉ xuất hiện ở Meka AI:** Các endpoint còn lại dựa thuần vào HTTP status code (`2xx` / `4xx` / `5xx`).
4. **Thiếu `error_code` ổn định:** Client đôi khi phải dựa vào HTTP status hoặc thông điệp tiếng Việt để phân biệt lỗi nghiệp vụ (409/422).

---

## 3. Quy ước đề xuất cho API mới trong tương lai (v2 / tính năng mới)

1. **Đặt tên trường:** Thống nhất **`snake_case`** cho toàn bộ payload request/response Backend (chuyển đổi sang `camelCase` nếu cần chỉ thực hiện tại tầng Frontend mapper).
2. **Envelope thành công:**
   - Đối tượng đơn lẻ: `{ "data": { ... }, "message": "..." }` (`message` tuỳ chọn cho mutation).
   - Danh sách phân trang: `{ "data": [ ... ], "meta": { "current_page", "per_page", "total", "last_page" }, "links": { ... } }`.
   - Không thêm cờ `success: true/false` dư thừa khi đã có chuẩn HTTP status code (`200`, `201`, `204`, `4xx`, `5xx`).
3. **Envelope lỗi chuẩn:**
   - `{ "message": "Thông báo tiếng Việt thân thiện cho người dùng.", "error_code": "DOMAIN_ERROR_CODE", "errors": { "field": ["..."] } }` (`errors` chỉ xuất hiện ở HTTP `422`).
4. **Nguyên tắc an toàn triển khai:** Chỉ áp dụng quy ước này cho **endpoint mới** hoặc **phiên bản `/api/v2/*`**; không sửa phá vỡ các endpoint `/api/*` đang chạy ở đồ án hiện tại (`DEFERRED_REFACTOR`).

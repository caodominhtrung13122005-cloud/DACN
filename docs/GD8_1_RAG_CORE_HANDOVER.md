# MEKAGREEN — Tài liệu Bàn giao GĐ8.1 & Cải tiến Vận hành Meka AI (GĐ8.1b)

**Ngày chốt GĐ8.1:** `2026-12-14`  
**Checkpoint GĐ8.0:** `main @ 17d879d` (`checkpoint/gd8-0-rag-baseline-20261213`)  
**Checkpoint GĐ8.1:** `main @ ec994fc` (`checkpoint/gd8-1-rag-core-v2-20261214`) — **HOÀN TẤT & BẢO TOÀN NGUYÊN VẸN**

---

## 1. Trạng thái hoàn tất GĐ8.1 — Lõi Structured Chunk RAG V2

Toàn bộ lõi RAG V2 đã được chốt tại `ec994fc` và **không thay đổi** thuật toán chia chunk, Retrieval, Slot C, Scoring, Recall hay Hazard Intact trong đợt GĐ8.1b:

| Chỉ số (Bộ 200 câu Golden — giữ nguyên 100% kỳ vọng GĐ8.0) | Baseline GĐ8.0 | Sau GĐ8.1 (`ec994fc`) |
| :--- | :---: | :---: |
| Domain Routing Accuracy | `198/200` (`99.0%`) | **`200/200` (`100.0%`)** |
| Greeting Fast-Path Accuracy | `15/15` (`100.0%`) | **`15/15` (`100.0%`)** |
| Nhận diện thực thể 10 cây MySQL | `124/124` (`100.0%`) | **`124/124` (`100.0%`)** |
| Intent Detection Accuracy | `106/120` (`88.33%`) | **`120/120` (`100.0%`)** |
| Content Recall (`must_contain`) | `97/100` (`97.0%`) | **`100/100` (`100.0%`)** |
| Hazard Intact Rate (không cắt cụt) | `9/20` (`45.0%`) | **`20/20` (`100.0%`)** |
| Chunk Truncation Rate | `26/181` (`14.36%`) | **`0/181` (`0.0%`)** |
| Irrelevant Source Leak Rate | `8/8` (`100.0%`) | **`0/8` (`0.0%`)** |
| Zero-Fake-Source Honesty | `25/25` (`100.0%`) | **`25/25` (`100.0%`)** |
| Backend PHPUnit (`checkpoint/gd8-1-rag-core-v2-20261214`) | `271/271` | **`279/279 PASS`** |

---

## 2. Xác minh Model thực tế & Dữ kiện Benchmark

### 2.1. Luồng cấu hình & gọi API trong mã nguồn MEKAGREEN
- **Cấu hình ứng dụng (`config/services.php` → `services.meka_ai.model`):** giá trị thực tế đang nạp là **`gemini-3.5-flash`** (mặc định `'gemini-3.5-flash'` từ `MEKA_AI_MODEL`).
- **Base URL cấu hình (`services.meka_ai.base_url`):** `https://generativelanguage.googleapis.com/v1beta/openai` → `MekaAiService::callWithFallback()` nhận diện Google AI Studio và gọi endpoint native:  
  `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash:generateContent`.
- **Fallback models (`MekaAiService::QUALITY_FALLBACK_MODELS`):** `[]` (**rỗng** — chính sách single-model nghiêm ngặt, không có model fallback ẩn và không hạ cấp sang Flash-Lite).

### 2.2. Đối chiếu quan sát `gemini-3.5-flash` vs `gemini-3.6-flash`
- **Model gửi đi trong request URL thực tế:** `gemini-3.5-flash`.
- **Model xuất hiện trong JSON lỗi HTTP 429 trả về từ Google AI Studio (`2026-12-14 04:41 UTC`):**
  - `error.details[1].violations[0].quotaDimensions.model`: **`gemini-3.6-flash`**
  - `quotaId`: `GenerateRequestsPerDayPerProjectPerModel-FreeTier`
  - `quotaMetric`: `generativelanguage.googleapis.com/generate_content_free_tier_requests`
  - `quotaValue`: `"20"`
  - `retryDelay`: `"11872s"`
- **Kết luận trung thực:** Mã nguồn MEKAGREEN gửi đúng `gemini-3.5-flash` và không có fallback. Phía Google AI Studio trả về `quotaDimensions.model = "gemini-3.6-flash"` trong lỗi `429`. **Không kết luận** hai tên model là alias chính thức vì chưa có tài liệu công bố xác nhận từ Google; cả hai chuỗi được ghi nhận nguyên văn đúng như quan sát.

### 2.3. Ghi nhận độ trễ & giới hạn Free Tier
- **Thời gian RAG MySQL cục bộ:** `5–60 ms` (không phải điểm nghẽn độ trễ).
- **Độ trễ phản hồi Gemini quan sát được:** dao động khoảng **`3,9 – 13,9 giây`** (ví dụ: câu `"React là gì"` với `0` ký tự RAG mất `13,9s`; câu Tier 2 với `227` ký tự mất `3,9s`; câu 3 chunks Bưởi da xanh `promptTokenCount = 1.188`, `candidatesTokenCount = 517`, `thoughtsTokenCount = 0` mất `12,8s`).
- **Lỗi `429` và `504` (timeout 22s)** trong quá trình kiểm thử chịu ảnh hưởng trực tiếp từ giới hạn và độ ổn định hạ tầng **Google AI Studio Free Tier** (không có SLA).
- **Mốc `20 RPD/model`** là giới hạn được quan sát trên cấu hình & project benchmark hiện tại, **không mặc định áp dụng cho mọi model hoặc mọi Google Cloud project**.
- **Chưa đủ bằng chứng kết luận số lượng chunks (`3` vs `8`) là nguyên nhân chính gây chậm.** Không thay đổi lõi RAG chỉ để tối ưu độ trễ khi chưa có benchmark A/B đủ mẫu và đủ tin cậy.

---

## 3. Các cải tiến vận hành Meka AI đã triển khai trong GĐ8.1b

1. **Phân loại lỗi & đọc `Retry-After` / `retryDelay` thực tế (`MekaAiErrorClassifier.php` & `MekaAiService.php`):**
   - Đọc đồng thời **HTTP response header `Retry-After`** (qua `CURLOPT_HEADERFUNCTION`, hỗ trợ cả delta-seconds lẫn HTTP-date RFC 7231) và **JSON `error.details[].retryDelay`** (`RetryInfo`) + `QuotaFailure.violations`, kèm fallback chuỗi `retry in ...`.
   - Quy tắc ưu tiên rõ ràng: nếu cả HTTP `Retry-After` và JSON `RetryInfo` đều hợp lệ thì chọn `max(jsonDelay, headerDelay)` để an toàn cho cả cổng HTTP lẫn RPC; nếu chỉ có 1 nguồn thì dùng nguồn đó.
   - Phân loại rõ 5 nhóm:
     - `429 RPD`: hết lượt trong ngày → **tuyệt đối không auto-retry** (kể cả khi header `Retry-After` nhỏ), lưu cooldown theo `retryDelay`, hiển thị thông báo tiếng Việt thân thiện kèm thời gian ước tính thử lại (theo giờ Việt Nam).
     - `429 RPM`: vượt giới hạn/phút → chỉ auto-retry tối đa **1 lần** nếu `retryDelay <= 5s` và còn budget thời gian; ngược lại trả `retryAfterSeconds` đúng theo thời gian chờ thực tế, không retry vô hạn và không retry trùng lặp ở lớp HTTP client.
     - `504`: Gateway/transport timeout → báo hệ thống phản hồi chậm, cho phép bấm Thử lại.
     - `500 / 503`: lỗi dịch vụ hoặc quá tải tạm thời → báo thân thiện, không lộ thông tin nội bộ/API key.
     - Lỗi khác (`401/403`, `404`, `502`, mất mạng, JSON hỏng): fallback an toàn.
2. **Cache câu trả lời an toàn (`MekaAiResponseCache.php`):**
   - Tận dụng Laravel `Cache` (`file` driver tại `backend/storage/framework/cache/data`, TTL mặc định `6 giờ`, cấu hình qua `services.meka_ai.cache_ttl_seconds`).
   - Khóa cache đầy đủ: `normalized_question + crop_id/crop_slug/crop_name + category_key + growth_stage + preferred_style + coverage_tier + model + sha256(systemPrompt) + chunk_version`.
   - Tự vô hiệu hóa xác định (`deterministic auto-invalidation`): `chunk_version` tính SHA-256 trên toàn bộ tuple `(id, version, verification_status, is_active, content_hash, md5(content), archived_at, updated_at)` của các chunk liên quan — phát hiện ngay khi **thêm, xóa, hoặc sửa nội dung/trạng thái kể cả trong cùng 1 giây**, kèm `MekaAiResponseCache::invalidateAll()` (epoch bump).
   - **Khóa bảo mật & riêng tư:** Bỏ qua cache hoàn toàn (BYPASS) khi có dữ liệu cá nhân Farmer/Buyer (`$farmerContext`, `$buyerContext`, `production_area_id`, `crop_season_id`, `buyer_demand_id`), `workspace_context` (3 công cụ), ảnh/tệp đính kèm, hoặc `conversation_history` (hội thoại nhiều lượt). Không bao giờ cache lỗi `429`/`504`/`500`/`503` hoặc câu trả lời thất bại.
3. **Theo dõi RPD nội bộ phía server chống race condition (`MekaAiUsageTracker.php`):**
   - Đếm theo `(model, pacific_date)` sử dụng múi giờ **`America/Los_Angeles`** (tự xử lý PST/PDT theo DST, không mặc định UTC hay giờ Việt Nam).
   - **Chống lost update không cần migration:** Do `FileLock` của Laravel trên `file` cache dùng `FileStore::add()` (không atomic đa tiến trình), `MekaAiUsageTracker` sử dụng khóa kernel hệ điều hành **`flock(LOCK_EX)`** theo từng tệp `(model, pacific_date)` cho `file`/`array` cache, và `Cache::lock()->block()` cho các store phân tán (`redis`, `database`, `memcached`). Đã kiểm thử thực tế 8 tiến trình PHP song song (40 lượt cộng đồng thời, 0 mất số đếm).
   - Tách bạch: `success`, `failed_429_rpd`, `failed_429_rpm`, `failed_504`, `failed_500_503`, `failed_other`, `cache_hit`, `greeting_fast_path`.
   - Ghi `Log::warning` một lần/ngày PT khi ước lượng đạt `≥ 80%` ngưỡng tham chiếu (`services.meka_ai.rpd_reference_limit`, mặc định `20`), kèm ghi chú tường minh rằng đây chỉ là **ước lượng nội bộ (lưu trên cache file nên reset nếu xóa cache), không phải số liệu quota chính thức từ Google**.

---

## 4. Phạm vi tách riêng cho các đợt sau (chưa triển khai trong GĐ8.1 / GĐ8.1b)

- **GĐ8.2 (theo Master Plan V2):** Module Quản lý tri thức Meka AI trong Admin Portal (`/admin/ai-knowledge`: CRUD, non-destructive versioning, import chống trùng, RAG Dry-Run Inspector).
- **Nhánh tối ưu Retrieval & Benchmark A/B riêng (chạy khi có quota/billing ổn định):**
  - Dynamic Cap cho Slot C (giảm nhiễu và tiết kiệm input token, giữ cứng ràng buộc bảo toàn chunk hazard/safety).
  - Benchmark A/B xen kẽ giữa `3` và `8` chunks (đủ 5–10 vòng, ghi `usageMetadata`, trung vị và p95).
  - Bắt buộc chạy lại đầy đủ bộ kiểm thử 200 câu Golden (Content Recall, Hazard Intact, Truncation, Source Leak) trước khi nghiệm thu bất kỳ thay đổi Retrieval nào.

# MEKAGREEN — FARMING WORKSPACE UX BLUEPRINT
## BẢN THIẾT KẾ TRẢI NGHIỆM NGƯỜI DÙNG & KIẾN TRÚC GIAO DIỆN NĂM PHÂN HỆ CANH TÁC

**Mã tài liệu:** `MEKAGREEN-DOC-UX-BLUEPRINT-001`  
**Dự án:** MEKAGREEN — Nền tảng Quản lý Canh tác Số Nam Bộ  
**Phạm vi địa lý:** `SOUTHERN_VIETNAM_ONLY` (Đồng bằng sông Cửu Long & Đông Nam Bộ)  
**Mục tiêu áp dụng:** Định hướng triển khai giao diện Frontend (React / TypeScript / Tailwind CSS) cho 5 phân hệ lõi  
**Trạng thái:** DỰ THẢO THIẾT KẾ (DESIGN SPECIFICATION — CHƯA TRIỂN KHAI CODE BACKEND/DB)

---

## 1. NGUYÊN TẮC THIẾT KẾ WORKSPACE (APPLICATION DESIGN PRINCIPLES)

1. **Farmer-First (Lấy nhà nông làm trung tâm):** Giao diện thiết kế theo ngôn ngữ làm vườn thực địa tại Nam Bộ, dùng từ ngữ mộc mạc, chuẩn xác về nông học (xuống giống, tỉa cành, bao trái, xổ nhụy, mặn xâm nhập, mùa nước nổi). Không sử dụng thuật ngữ công nghệ phức tạp hoặc biệt ngữ AI sáo rỗng.
2. **Workspace Mentality (Tư duy không gian làm việc số):** Loại bỏ tư duy Landing Page / Hero Banner quảng cáo hào nhoáng. Tập trung tối đa vào hiệu quả xử lý nghiệp vụ: tra cứu nhanh, ghi chép nhật ký tức thời, theo dõi lịch vụ việc trong ngày, thao tác một chạm trên điện thoại di động ngoài vườn.
3. **Truthful & Transparent (Trung thực dữ liệu):** Phân định rạch ròi giữa tính năng **Đang hoạt động**, **Đang thẩm định tài liệu**, và **Lộ trình kế tiếp**. Tuyệt đối không tạo dữ liệu giả, không gắn nhãn "Đã xong" cho module chưa tích hợp.
4. **Touch & Outdoor Usability (Khả dụng ngoài trời):** Độ tương phản cao (High Contrast AA/AAA), kích thước nút bấm tối thiểu 44x44px trên thiết bị di động, thao tác dễ dàng khi tay dính đất hoặc đeo găng tay làm vườn.

---

## 2. PHÂN HỆ 1: THƯ VIỆN CÂY TRỒNG (CROP KNOWLEDGE LIBRARY)

### 2.1. Mục đích người dùng
Giúp nông dân, cán bộ kỹ thuật và người trồng tìm kiếm nhanh quy trình canh tác chuẩn hóa, nhận diện sớm sâu bệnh hại và áp dụng các biện pháp phòng trừ an toàn sinh học theo khuyến cáo của Viện Cây ăn quả miền Nam (SOFRI) và Trung tâm Khuyến nông các tỉnh Nam Bộ.

### 2.2. Các màn hình chính (Screens)
1. **Screen 1.1 — Danh mục & Tra cứu cây trồng (`/farming-solutions/crops`):**
   - **Mục đích:** Khám phá theo 6 nhóm cây chủ lực Nam Bộ, tìm kiếm theo tên hoặc đặc tính đất đai.
   - **UI Sections:**
     - Bộ lọc 6 nhóm (Cây ăn trái, Cây lương thực, Rau màu, Cây công nghiệp, Cây họ đậu, Hoa & cây cảnh).
     - Bộ lọc thổ nhưỡng (Đất phù sa ngọt, đất phèn cải tạo, đất xám Đông Nam Bộ, đất cát giồng).
     - Lưới thẻ cây trồng (Crop Grid) hiển thị ảnh đại diện, tên phổ thông, tên khoa học, thời gian sinh trưởng và đơn vị thẩm định tài liệu.
   - **Actions:** Chọn nhóm cây, tìm kiếm từ khóa, nhấp vào thẻ để xem chi tiết.
   - **States:**
     - *Loading:* Skeleton cards (4 cards hàng ngang).
     - *Empty:* Trạng thái rỗng với hình ảnh mầm non + thông báo tài liệu nhóm đang được đối chiếu.
     - *Error:* Thẻ báo lỗi tải dữ liệu với nút "Thử lại".
   - **Mobile Behavior:** Lưới 2 cột chuyển thành 1 cột trên màn hình < 640px, bộ lọc dạng ngang vuốt trượt (horizontal scroll).
   - **Guest vs Farmer:** Khách vãng lai và Nông dân đều xem được toàn bộ nội dung công bố.

2. **Screen 1.2 — Chi tiết hồ sơ cây trồng (`/farming-solutions/crops/:slug`):**
   - **Mục đích:** Cung cấp toàn bộ cẩm nang canh tác của một loại cây từ chuẩn bị đất đến thu hoạch.
   - **UI Sections:**
     - *Header:* Tên cây, tên khoa học, xuất xứ vùng trồng Nam Bộ, ảnh trực quan.
     - *Infobar:* Loại đất thích hợp, độ pH (5.5 - 6.5), nhu cầu nước, độ mặn tối đa chịu đựng (ví dụ xoài chịu mặn < 1‰).
     - *Giai đoạn sinh trưởng (Growth Stages Timeline):* Chuỗi mốc thời gian (Kiến thiết cơ bản → Phân hóa mầm hoa → Ra hoa / Đậu trái → Nuôi trái → Thu hoạch).
     - *Sâu bệnh hại liên quan (Related Issues):* Danh thiếp các bệnh hại thường gặp ở từng giai đoạn (ví dụ thán thư giai đoạn ra bông).
     - *Nguồn tài liệu đối chiếu (Citations):* Tên quy trình SOFRI/Khuyến nông, số quyết định ban hành, đường dẫn xác thực.
   - **Actions:** Tải tài liệu PDF tóm tắt (nếu có), lưu vào sổ tay canh tác (yêu cầu đăng nhập), quay lại danh mục.

---

## 3. PHÂN HỆ 2: VƯỜN CỦA TÔI (MY GARDENS & PRODUCTION AREAS)

### 3.1. Mục đích người dùng
Giúp nhà nông định danh các mảnh vườn/lô đất canh tác của hộ gia đình hoặc hợp tác xã, lưu trữ tọa độ ranh giới, diện tích, loại đất, giống cây đang trồng và tiêu chuẩn sản xuất (VietGAP/GlobalGAP) phục vụ liên kết tiêu thụ và truy xuất nguồn gốc.

### 3.2. Các màn hình chính (Screens)
1. **Screen 2.1 — Tổng quan danh sách vườn (`/farmer/production-areas`):**
   - **Mục đích:** Xem toàn bộ các thửa vườn đang quản lý, diện tích tổng, số lượng cây và mùa vụ hiện tại.
   - **UI Sections:**
     - *Thanh thống kê nhanh (Metric strip):* Tổng số vườn, tổng diện tích (ha/công), số giống cây đang canh tác.
     - *Lưới danh sách vườn (Garden cards):* Mỗi thẻ hiển thị: Tên vườn (ví dụ: Vườn xoài Cát Chu Lô 1), vị trí địa lý (Xã/Huyện/Tỉnh), diện tích (m² hoặc công Nam Bộ), giống cây chủ lực, mã số vùng trồng (nếu có), trạng thái mùa vụ.
     - *Nút tạo vườn mới:* Nổi bật ở góc phải trên.
   - **Actions:** Tạo vườn mới, lọc theo tỉnh/huyện, xem chi tiết vườn, chỉnh sửa ranh giới.
   - **States:**
     - *No-garden onboarding:* Minh họa mảnh đất sẵn sàng gieo hạt, lời dẫn thân thiện: "Bà con chưa thiết lập vườn canh tác nào. Hãy bắt đầu bằng cách thêm thửa vườn đầu tiên để quản lý mùa vụ hiệu quả." + Nút "Thêm vườn ngay".
   - **Mobile Behavior:** Thẻ vườn bố trí dạng thẻ dọc đơn cột, nút "Thêm vườn" cố định nổi ở góc dưới màn hình (FAB).
   - **Guest vs Farmer:** Bắt buộc đăng nhập tài khoản Nông dân (role `FARMER`). Khách vãng lai hiển thị thông báo chuyển hướng sang màn hình đăng nhập.

2. **Screen 2.2 — Thiết lập vườn mới (`/farmer/production-areas/create`):**
   - **Mục đích:** Điền thông tin cơ bản về mảnh đất và cây trồng chính.
   - **UI Sections:**
     - Tên định danh vườn.
     - Địa chỉ hành chính (Tỉnh/Thành phố, Quận/Huyện, Xã/Phường Nam Bộ).
     - Diện tích canh tác (số liệu thực tế m²).
     - Nhóm cây và giống cây chủ lực.
     - Nguồn nước tưới chính (Sông rạch tự nhiên, giếng khoan, kênh thủy lợi nội đồng).
   - **Actions:** "Lưu thông tin vườn", "Hủy bỏ".

---

## 4. PHÂN HỆ 3: LỊCH MÙA VỤ (CROP SEASON CALENDAR)

### 4.1. Mục đích người dùng
Giúp nông dân lập kế hoạch thời vụ theo chu kỳ sinh học của từng giống cây và đặc thù mùa mưa - mùa khô, xâm nhập mặn của Nam Bộ; nhắc nhở các công việc quan trọng (xiết nước, tỉa cành, xử lý ra hoa nghịch vụ, bao trái, cách ly thuốc BVTV trước thu hoạch).

### 4.2. Các màn hình chính (Screens)
1. **Screen 3.1 — Lịch mùa vụ tổng thể (`/farmer/seasons`):**
   - **Mục đích:** Hiển thị trực quan tiến trình các vụ mùa theo tháng trong năm.
   - **UI Sections:**
     - *Thanh chọn thửa vườn (Garden selector tabs):* Chuyển đổi giữa các vườn đang có.
     - *Dòng thời gian mùa vụ (Gantt-style timeline):* Hiển thị vạch tiến độ mùa vụ hiện tại (ví dụ: Vụ xoài nghịch 2026: Tháng 8 âm lịch đến Tháng 1 âm lịch).
     - *Lịch tháng/tuần (Calendar view):* Đánh dấu các ngày có công việc quan trọng cần làm.
     - *Bảng công việc sắp tới (Upcoming tasks panel):* Danh sách việc trong 7 ngày tới (Tưới nước giữ ẩm, phun ngừa thán thư đợt 2, bón đón hoa).
   - **Actions:** Thêm mùa vụ mới, thêm công việc vào lịch, đánh dấu hoàn thành việc.
   - **States:**
     - *Empty:* "Chưa có mùa vụ nào được kích hoạt cho vườn này. Chọn giống cây để áp dụng lịch vụ mẫu theo khuyến nông Nam Bộ."
   - **Mobile Behavior:** Chuyển từ giao diện tháng sang giao diện danh sách cuộn (Agenda list view) dễ chạm vuốt.

2. **Screen 3.2 — Chi tiết & Thao tác công việc (Task Drawer / Modal):**
   - **Mục đích:** Xem hướng dẫn kỹ thuật chi tiết của công việc trong ngày và xác nhận hoàn tất.
   - **UI Sections:** Tên công việc, ngày dự kiến, hướng dẫn kỹ thuật chi tiết từ tài liệu khuyến nông, vật tư cần chuẩn bị (phân bón, bao trái).
   - **Actions:** "Đánh dấu đã hoàn thành", "Dời ngày làm", "Ghi vào nhật ký ngay".

---

## 5. PHÂN HỆ 4: NHẬT KÝ CANH TÁC (FARMING JOURNAL & FIELD LOGS)

### 5.1. Mục đích người dùng
Cung cấp công cụ ghi chép thực địa nhanh cho nhà nông: ghi lại các đợt bón phân, xịt thuốc, tỉa cành, thu hoạch kèm hình ảnh minh chứng. Dữ liệu này là nền tảng để đối soát chi phí và xuất hồ sơ kiểm tra mã số vùng trồng xuất khẩu.

### 5.2. Các màn hình chính (Screens)
1. **Screen 4.1 — Dòng thời gian nhật ký (`/farmer/journal`):**
   - **Mục đích:** Theo dõi toàn bộ lịch sử hoạt động canh tác theo thứ tự thời gian đảo ngược (mới nhất ở trên).
   - **UI Sections:**
     - *Bộ lọc nhật ký:* Lọc theo loại hoạt động (Làm đất, Bón phân, Tưới tiêu, Phòng trừ sâu bệnh, Tỉa cành, Thu hoạch), lọc theo thửa vườn, lọc theo khoảng ngày.
     - *Dòng nhật ký thực địa (Timeline entries):* Mỗi bản ghi gồm: Thời gian thực hiện, loại hoạt động (badge màu), nội dung chi tiết (ví dụ: Bón phân hữu cơ vi sinh 2kg/cây), hình ảnh chụp ngoài vườn, tên người thực hiện.
     - *Nút "Ghi chép mới" (Floating Action Button trên mobile):* Nổi bật để ghi chép ngay tại vườn.
   - **Actions:** Tạo ghi chép mới, lọc danh sách, chỉnh sửa bản ghi trong vòng 24h, xuất báo cáo nhật ký (PDF/Excel).
   - **States:**
     - *Empty:* "Chưa có ghi chép canh tác nào. Hãy ghi lại công việc hôm nay để lưu giữ lịch sử chăm sóc cây trồng."
   - **Mobile Behavior:** Tối ưu hóa tải ảnh thực tế ngoài đồng, nút bấm to, form ghi chép rút gọn hỗ trợ giọng nói / chạm nhanh.

2. **Screen 4.2 — Form ghi chép thực địa nhanh (Create Log Modal):**
   - **Mục đích:** Nhập nhật ký trong vòng dưới 60 giây.
   - **UI Sections:**
     - Chọn vườn và mùa vụ.
     - Chọn loại công việc (icon dễ nhận biết: giọt nước cho tưới, mầm cây cho bón phân, khiên bảo vệ cho xử lý bệnh).
     - Chi tiết hoạt động và liều lượng vật tư.
     - Đính kèm ảnh chụp thực địa từ camera điện thoại.
   - **Actions:** "Lưu nhật ký", "Hủy".

---

## 6. PHÂN HỆ 5: THỐNG KÊ CANH TÁC (FARMING ANALYTICS & DASHBOARD)

### 6.1. Mục đích người dùng
Tổng hợp số liệu quản trị sản xuất cho nhà nông và ban quản trị HTX: diện tích đang cho thu hoạch, tỷ lệ tuân thủ lịch mùa vụ, chi phí vật tư ước tính và sản lượng dự kiến qua các mùa.

### 6.2. Các màn hình chính (Screens)
1. **Screen 5.1 — Bảng điều khiển hiệu quả sản xuất (`/farmer/analytics`):**
   - **Mục đích:** Nắm bắt tổng quan tình hình canh tác trong một màn hình duy nhất.
   - **UI Sections:**
     - *Thẻ chỉ số chính (KPI Cards):*
       - Tổng diện tích đang canh tác (ha).
       - Tỷ lệ công việc hoàn thành đúng lịch vụ (%).
       - Số đợt xử lý sâu bệnh hại trong mùa vụ hiện tại.
       - Sản lượng dự kiến thu hoạch (tấn).
     - *Tiến độ mùa vụ (Season Progress bar):* Tỷ lệ % từ lúc ra hoa đến ngày thu hoạch ước tính.
     - *Biểu đồ phân bổ hoạt động (Activity Distribution Chart):* Tỷ lệ các công việc (tưới tiêu, bón phân, phòng trừ sâu bệnh) theo tuần.
     - *Khuyến cáo thời tiết nông vụ Nam Bộ:* Nhắc nhở hạn mặn, đỉnh triều cường hoặc đợt nắng gắt kéo dài.
   - **Actions:** Chọn khoảng thời gian (Vụ này / Cả năm), chọn thửa vườn so sánh, xuất bản in báo cáo.
   - **States:**
     - *No-data dashboard:* Hiển thị các ô chỉ số mờ kèm thông điệp: "Số liệu thống kê sẽ tự động tổng hợp khi bà con cập nhật lịch mùa vụ và nhật ký canh tác."
   - **Mobile Behavior:** Các thẻ chỉ số xếp 2 cột trên điện thoại, biểu đồ tự động chuyển sang dạng bảng tóm tắt dễ đọc trên màn hình nhỏ.

---

## 7. ĐẶC TẢ MA TRẬN PHÂN QUYỀN & MÔ HÌNH DỮ LIỆU TƯƠNG LAI

| Phân hệ | Khách vãng lai (Guest) | Nhà nông đã đăng nhập (Farmer) | Mô hình dữ liệu dự kiến |
| :--- | :--- | :--- | :--- |
| **1. Thư viện cây trồng** | Xem toàn bộ hồ sơ công bố | Xem & Lưu vào danh mục vườn | `crops`, `crop_categories`, `plant_issues`, `growth_stages` |
| **2. Vườn của tôi** | Chuyển hướng sang Đăng nhập | Toàn quyền tạo, sửa, quản lý vườn | `production_areas`, `gardens`, `parcels` |
| **3. Lịch mùa vụ** | Xem mẫu quy trình chuẩn | Quản lý lịch riêng, nhận thông báo vụ | `crop_seasons`, `season_tasks`, `calendar_events` |
| **4. Nhật ký canh tác** | Chuyển hướng sang Đăng nhập | Ghi chép, đính kèm ảnh, tra cứu lịch sử | `farming_logs`, `log_activities`, `log_attachments` |
| **5. Thống kê** | Xem số liệu tổng quan hệ sinh thái | Xem bảng điều khiển chi tiết của vườn mình | `farm_metrics`, `season_analytics`, `yield_forecasts` |

---

## 8. LỘ TRÌNH TRIỂN KHAI FRONTEND ĐỀ XUẤT (NEXT ROADMAP)

1. **Giai đoạn UI-R02:** Hoàn thiện Component Library dùng chung cho Workspace (PageHeader, SearchBar, StatusIndicator, FormDrawer, EmptyState).
2. **Giai đoạn UI-R03:** Triển khai Prototype tương tác cho Phân hệ 2 (Vườn của tôi) và Phân hệ 3 (Lịch mùa vụ) bằng Mock State độc lập trên Frontend.
3. **Giai đoạn UI-R04:** Triển khai Prototype tương tác cho Phân hệ 4 (Nhật ký canh tác) và Phân hệ 5 (Thống kê sản xuất).
4. **Giai đoạn Tích hợp Backend (F1/F2/F3/F4):** Kết nối API thực tế khi Backend Laravel tương ứng được Human Owner phê duyệt triển khai.


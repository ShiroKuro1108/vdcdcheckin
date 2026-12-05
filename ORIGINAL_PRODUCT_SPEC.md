# ĐẶC TẢ SẢN PHẨM HỆ THỐNG CHẤM CÔNG ĐA NỀN TẢNG (WEB & MOBILE)

> **Mục đích tài liệu:** Tài liệu này xác định đặc tả nghiệp vụ và yêu cầu sản phẩm độc lập để thiết kế và xây dựng mới hoàn toàn một hệ thống quản lý chấm công, nghỉ phép, ca làm và tính lương cho **một doanh nghiệp duy nhất** trên nền tảng Web Quản trị, **Mobile App** và **Mobile Web (trình duyệt di động)**. Tài liệu hoàn toàn độc lập về công nghệ, kiến trúc cài đặt và giao diện so với các hệ thống tham chiếu.

---

## 1. YÊU CẦU NGHIỆP VỤ TỔNG QUÁT

### 1.1. Bối cảnh và mục tiêu sản phẩm
Hệ thống giải quyết bài toán ghi nhận thời gian làm việc chính xác, minh bạch và chống gian lận cho **một doanh nghiệp duy nhất** có thể vận hành nhiều chi nhánh, nhiều phòng ban và ba hình thức làm việc (tại văn phòng/chi nhánh cố định, làm việc tại hiện trường/ngoài văn phòng và làm việc từ xa có phê duyệt). Sản phẩm giúp tự động hóa trọn vẹn từ khâu điểm danh vào ca (Check-in) và ra ca (Check-out), theo dõi tác nghiệp hiện trường, quản lý đơn từ nghỉ phép đến tổng hợp công, tính lương và cho phép nhân viên xem, xuất bảng lương trực tiếp trên ứng dụng di động.

### 1.2. Phạm vi và nguyên tắc nghiệp vụ cốt lõi
- **Kiến trúc dành riêng cho một doanh nghiệp (Single-Tenant):** Toàn bộ hệ thống phục vụ độc quyền cho một doanh nghiệp duy nhất. Không tồn tại chức năng khởi tạo mới, chuyển đổi hay tạm ngưng nhiều doanh nghiệp; dữ liệu nội bộ được phân tách quyền truy cập theo **chi nhánh, phòng ban và vai trò người dùng**.
- **Hỗ trợ đa chi nhánh và điểm hiện trường trong cùng doanh nghiệp:** Doanh nghiệp có thể thiết lập nhiều chi nhánh/văn phòng với tọa độ địa lý, bán kính cho phép và múi giờ áp dụng (mặc định theo múi giờ chuẩn của doanh nghiệp hoặc tùy chỉnh theo chi nhánh), đồng thời cho phép nhân sự được phân công thực hiện điểm danh tại các địa điểm hiện trường (khách hàng, công trình, tuyến thị trường).
- **Chấm công tinh gọn theo phiên vào – ra (Check-in / Check-out):** Mỗi phiên làm việc chỉ ghi nhận thời điểm bắt đầu ca (Check-in) và kết thúc ca (Check-out), không theo dõi tách riêng trạng thái nghỉ giữa ca.
- **Định danh theo mô hình cấp phát nội bộ:** Hệ thống không cho phép người dùng tự đăng ký tài khoản công khai. Tài khoản nhân sự chỉ được tạo bởi quản trị viên có thẩm quyền và cấp quyền truy cập ban đầu kèm yêu cầu đổi mật khẩu ngay lần đăng nhập đầu tiên.
- **Tính minh bạch và bất biến dữ liệu gốc:** Dữ liệu chấm công gốc (thời gian vào/ra, tọa độ, ảnh chụp thực địa có đóng dấu địa điểm và thời gian từ GPS, hình thức làm việc) phải được lưu giữ nguyên vẹn; mọi điều chỉnh thủ công của quản lý phải đi kèm lý do, thông tin người duyệt và dấu vết kiểm toán không thể sửa hoặc xóa.
- **Vận hành liên thông Web – Mobile App – Mobile Web:**
  - **Ứng dụng Mobile (Native App) và Mobile Web (trình duyệt di động / PWA)** cùng phục vụ nhân viên thực hiện Check-in/Check-out, chụp ảnh đóng dấu địa điểm GPS, gửi đơn nghỉ phép/giải trình, theo dõi lịch sử công và **xem, xuất bảng lương chi tiết theo dữ liệu công**, nhận thông báo; đồng thời cho phép cấp quản lý duyệt nhanh các yêu cầu trong phạm vi phụ trách. Hỗ trợ Mobile Web giúp nhân viên có thể chấm công ngay trên trình duyệt điện thoại (iOS/Android) trong trường hợp chưa cài đặt ứng dụng hoặc dùng thiết bị dự phòng.
  - **Cổng Web Quản trị** phục vụ quản trị hệ thống, thiết lập chính sách doanh nghiệp (bao gồm bật/tắt quyền cho phép chấm công qua Mobile Web), quản lý cơ cấu chi nhánh/phòng ban/nhân sự, phê duyệt nghiệp vụ tập trung, theo dõi bảng điều khiển thời gian thực, chốt kỳ lương và xuất báo cáo toàn doanh nghiệp.

---

## 2. CHỨC NĂNG CẦN XÂY DỰNG

### 2.1. Thiết lập thông tin và chính sách Doanh nghiệp
- Quản lý hồ sơ định danh của doanh nghiệp (tên công ty, mã số doanh nghiệp, biểu trưng thương hiệu, múi giờ chuẩn, đơn vị tiền tệ).
- Cấu hình bộ chính sách vận hành thống nhất: giờ làm việc chuẩn mặc định, thời gian ân hạn đi muộn, ngưỡng giờ tối thiểu tính nửa ngày công, quy định bắt buộc ảnh chân dung/GPS khi chấm công, **chính sách cho phép hay giới hạn chấm công qua Mobile Web**, quy tắc nghỉ phép và công thức tính lương.
- Không bao gồm các chức năng khởi tạo tổ chức mới, chuyển đổi giữa nhiều doanh nghiệp hay tạm ngưng hoạt động doanh nghiệp.

### 2.2. Quản lý cơ cấu tổ chức, Chi nhánh và Ca làm việc
- **Chi nhánh / Địa điểm làm việc:**
  - Khai báo nhiều địa điểm làm việc của doanh nghiệp kèm địa chỉ, vĩ độ, kinh độ, bán kính hàng rào địa lý cho phép (tính bằng mét) và trạng thái hoạt động (bật/tắt sử dụng địa điểm mà không làm mất lịch sử chấm công cũ).
- **Phòng ban & Chức danh:**
  - Tạo lập, cập nhật cây phòng ban và gán trưởng bộ phận phụ trách phê duyệt nghiệp vụ trong phạm vi phòng ban.
- **Ca làm việc & Lịch làm việc:**
  - Định nghĩa nhiều mẫu ca làm việc (ca hành chính, ca sáng, ca chiều, ca tối, ca qua đêm) với giờ bắt đầu, giờ kết thúc, thời gian ân hạn đi muộn và ngưỡng giờ tối thiểu để tính nửa ngày công.
  - Thiết lập ngày nghỉ cố định hằng tuần linh hoạt theo chính sách doanh nghiệp hoặc từng nhóm nhân sự (ví dụ: nghỉ Chủ nhật, nghỉ Thứ bảy – Chủ nhật, hoặc xoay ca).
  - Gán ca làm việc mặc định hoặc phân lịch ca theo ngày/tuần cho từng nhân viên và từng chi nhánh.
- **Lịch ngày lễ:**
  - Quản lý danh mục ngày nghỉ lễ quốc gia và ngày nghỉ riêng của doanh nghiệp theo từng năm, làm căn cứ loại trừ khỏi ngày công yêu cầu và áp dụng quy tắc tính phép.

### 2.3. Quản lý hồ sơ nhân sự và Tài khoản
- Tạo mới, cập nhật, khóa tạm thời hoặc cho nghỉ việc nhân sự với đầy đủ thông tin: mã nhân viên tự động hoặc theo quy tắc doanh nghiệp, họ tên, thông tin liên hệ, chi nhánh chính (và danh sách chi nhánh được phép chấm công), phòng ban, chức danh, quản lý trực tiếp, ca làm việc, quyền chấm công hiện trường, quyền làm việc từ xa (WFH), ngày vào làm.
- Quản lý thông tin lương cơ bản, phụ cấp cố định, chu kỳ trả lương và thông tin tài khoản nhận lương (được phân quyền tách biệt, chỉ hiển thị cho chính nhân viên và bộ phận nhân sự/kế toán có thẩm quyền).
- Quản lý kho tài liệu cá nhân của nhân viên (hợp đồng, hồ sơ định danh, chứng chỉ) kèm kiểm soát kích thước và quyền truy cập riêng tư.
- Quản lý trạng thái tài khoản: kích hoạt, khóa tạm thời (ngay lập tức thu hồi phiên đăng nhập hiện hành), yêu cầu đổi mật khẩu và xử lý yêu cầu cấp lại mật khẩu.

### 2.4. Chấm công Check-in / Check-out và Theo dõi thời gian làm việc
- **Chấm công đa kênh (Mobile App & Mobile Web):** Toàn bộ các thao tác Check-in (tại chi nhánh, hiện trường, WFH) và Check-out đều hỗ trợ thực hiện trên cả **Ứng dụng Mobile** lẫn **Mobile Web** (khi chính sách doanh nghiệp cho phép); hệ thống tự động ghi nhận nguồn kênh thực hiện (`Ứng dụng Mobile` hoặc `Mobile Web`) phục vụ đối soát.
- **Chấm công vào ca (Check-in):** Áp dụng **ba phương thức hợp lệ**:
  - **Phương thức Định vị GPS + Ảnh chân dung thực địa tại chi nhánh:** Yêu cầu xác định vị trí thời gian thực, đối chiếu khoảng cách tới một hoặc nhiều chi nhánh hợp lệ của nhân viên và chụp ảnh trực tiếp từ camera thiết bị (không cho phép chọn ảnh từ thư viện).
  - **Phương thức Check-in hiện trường (Field Check-in):**
    - Dành cho nhân sự được cấp quyền làm việc ngoài văn phòng cố định hoặc có lịch công tác/nhiệm vụ hiện trường (gặp khách hàng, khảo sát công trình, đi thị trường, giao nhận).
    - Không ràng buộc vào bán kính hàng rào địa lý của chi nhánh cố định (hoặc đối chiếu theo danh mục điểm dự án/khách hàng nếu doanh nghiệp khai báo sẵn).
    - Bắt buộc thu thập: **tọa độ GPS thời gian thực**, **địa chỉ thực địa quy đổi**, **ảnh chụp trực tiếp từ camera tại hiện trường** (không cho phép lấy ảnh từ thư viện) và **thông tin nhiệm vụ/tên khách hàng/ghi chú hiện trường**.
    - Hỗ trợ ghi nhận trạng thái chờ quản lý rà soát/hậu kiểm (hoặc tự động hợp lệ đối với nhân sự hiện trường thường trực theo chính sách doanh nghiệp); tùy cấu hình có thể hỗ trợ điểm danh bổ sung nhiều chặng ghé thăm hiện trường trong cùng ngày gắn với một phiên công chính.
  - **Phương thức Làm việc từ xa (WFH):** Chỉ khả dụng cho nhân viên đã được cấp quyền làm việc từ xa hoặc có đơn đăng ký làm việc từ xa được phê duyệt cho ngày hôm đó; vẫn yêu cầu chụp ảnh chân dung xác thực và ghi nhận tọa độ tương đối/địa chỉ vùng theo chính sách bảo mật.
  - **Đóng dấu thông tin địa điểm GPS và thời gian lên ảnh chấm công (Photo Watermark):**
    - Mọi ảnh chụp khi Check-in (tại chi nhánh, hiện trường, WFH) và ảnh chụp khi Check-out (nếu cấu hình bật) đều tự động gắn lớp thông tin trực tiếp lên khung ảnh trước khi lưu trữ, gồm: **tên địa điểm / địa chỉ chi tiết quy đổi từ tọa độ GPS**, **ngày giờ chấm công**, **tọa độ địa lý (vĩ độ, kinh độ)** và tùy chọn **tên/mã nhân viên, tên chi nhánh**.
    - Giúp bộ phận Hành chính – Nhân sự quan sát nhanh bối cảnh thực tế ngay trên ảnh mà không cần tra cứu chéo nhiều màn hình, rút ngắn thời gian đối soát và xử lý giải trình chấm công.
    - Trường hợp dịch vụ quy đổi địa chỉ phản hồi chậm hoặc ngoại tuyến tại vùng sóng yếu, hệ thống vẫn đóng dấu tọa độ GPS + thời gian lên ảnh (và bổ sung địa chỉ quy đổi vào bản ghi khi đồng bộ lên máy chủ).
  - **Chống chấm công trùng:** Mỗi nhân viên chỉ được thực hiện một phiên làm việc mở tại một thời điểm (hoặc theo quy tắc phân ca hợp lệ nếu làm nhiều ca tách biệt), chặn tuyệt đối các yêu cầu gửi song song tạo bản ghi trùng lặp.
- **Chấm công ra ca (Check-out):**
  - Ghi nhận thời điểm kết thúc ca làm việc; đối với phiên làm việc tại hiện trường hoặc theo cấu hình doanh nghiệp, hệ thống thu thập tọa độ GPS (và tùy chọn ảnh thực địa, ghi chú kết quả công việc) tại thời điểm ra ca.
  - Tự động tính tổng thời gian làm việc thực tế = `Giờ ra ca - Giờ vào ca`, xác định số phút đi muộn, về sớm, làm thêm giờ, thời gian thiếu hụt và phân loại trạng thái ngày công (Đủ công, Đi muộn, Nửa ngày công, Vắng mặt).
- **Tự động đóng ca cuối ngày (Auto Check-out):**
  - Hệ thống định kỳ quét các phiên chấm công còn mở quá thời điểm chốt ngày theo múi giờ doanh nghiệp để tự động đóng ca, đánh dấu trạng thái cần rà soát và gửi thông báo cho nhân viên/quản lý.
- **Giải trình và Chỉnh sửa công thủ công:**
  - Nhân viên có thể gửi yêu cầu giải trình quên Check-in/Check-out hoặc sai lệch tọa độ; quản lý xem xét phê duyệt hoặc chỉnh sửa bản ghi công kèm bắt buộc nhập lý do.

### 2.5. Quản lý nghỉ phép và Thời gian vắng mặt
- Cấu hình các loại hình nghỉ phép (Phép năm, Nghỉ ốm, Nghỉ việc riêng, Nghỉ không lương, Nghỉ bù, Nghỉ chế độ) và hạn mức phép mặc định theo tháng/năm.
- Hỗ trợ đăng ký nghỉ **Cả ngày**, **Nửa ngày (Sáng/Chiều)** và **Nghỉ khẩn cấp/Đột xuất**.
- Tự động tính số ngày công thực tế bị trừ dựa trên ngày nghỉ cuối tuần và lịch nghỉ lễ của doanh nghiệp.
- **Quy tắc gộp ngày nghỉ xen kẽ (Sandwich Rule - bật/tắt theo cấu hình doanh nghiệp):** Nếu chính sách doanh nghiệp áp dụng, khi nhân viên nghỉ phép liên tiếp kẹp giữa ngày cuối tuần hoặc ngày lễ, hệ thống tự động tính toán và ghi nhận bản ghi ngày nghỉ gộp tương ứng, đồng thời tự động đồng bộ hoặc thu hồi nếu đơn nghỉ phép bị hủy/điều chỉnh.
- Kiểm tra tự động trước khi nộp đơn: phát hiện trùng khoảng thời gian với đơn đã duyệt/đang chờ duyệt, cảnh báo hoặc chặn khi vượt quá số dư phép còn lại (trừ loại nghỉ không lương hoặc cấu hình cho phép ứng phép).
- Quy trình duyệt đơn một cấp hoặc nhiều cấp theo cơ cấu phòng ban/chi nhánh, bắt buộc nhập lý do khi từ chối, cho phép nhân viên rút đơn khi chưa được xử lý hoặc gửi yêu cầu hủy đơn đã duyệt.

### 2.6. Đánh giá công, Tính lương và Xuất bảng lương trên App & Web
- **Động cơ tính công & bù trừ thời gian:**
  - Xác định số phút đi muộn sau thời gian ân hạn và số phút về sớm trước giờ kết thúc ca dựa trên dữ liệu Check-in / Check-out.
  - Hỗ trợ quy tắc bù trừ giờ làm thêm trong cùng ngày hoặc tách riêng quỹ giờ làm thêm (cần phê duyệt) theo cấu hình doanh nghiệp.
  - Áp dụng ngưỡng giờ làm thực tế để phân loại ngày nửa công hoặc không tính công.
- **Tổng hợp công & Tính lương theo kỳ:**
  - Tính công chuẩn theo số ngày lịch hoặc số ngày làm việc thực tế trong tháng (tùy chọn cấu hình).
  - Tự động tổng hợp từ bảng công: số ngày đủ công, nửa công, công hiện trường (cùng phụ cấp công tác hiện trường nếu cấu hình), đi làm từ xa, nghỉ phép có lương, nghỉ không lương, nghỉ lễ, tổng giờ tăng ca, tổng thời gian đi muộn/vắng mặt và tính các khoản thu nhập, khấu trừ, thực lĩnh theo kỳ.
  - Quy trình chốt bảng lương theo trạng thái: **Bản nháp (Draft) -> Đã duyệt (Approved) -> Đã thanh toán & Khóa sổ (Paid/Locked)**. Khi kỳ lương đã khóa sổ, mọi điều chỉnh công phát sinh phải hạch toán sang kỳ sau hoặc qua quy trình mở khóa có kiểm toán.
- **Xuất bảng lương của nhân viên dựa trên công trực tiếp trên App và Web:**
  - **Trên ứng dụng Mobile & Mobile Web (Nhân viên):** Cho phép nhân viên xem bảng đối chiếu công – lương chi tiết theo từng kỳ (liệt kê rõ từng ngày công, giờ Check-in/Check-out, nghỉ phép, tăng ca, khoản cộng/khấu trừ và thực lĩnh) và **xuất/tải xuống bảng lương (phiếu lương) định dạng PDF, Excel (XLSX) hoặc CSV** trực tiếp trên điện thoại (qua Mobile App hoặc trình duyệt Mobile Web) để lưu trữ, đối soát hoặc chia sẻ qua các ứng dụng hệ thống.
  - **Trên ứng dụng Mobile (Quản lý/Quản trị viên nếu được phân quyền) & Cổng Web:** Cho phép tổng hợp và xuất tệp bảng lương (XLSX/CSV/PDF) dựa trên dữ liệu chấm công theo từng nhân viên, theo phòng ban, theo chi nhánh hoặc toàn doanh nghiệp kèm bộ lọc kỳ lương và trạng thái chốt sổ.

### 2.7. Báo cáo, Phân tích và Kết xuất dữ liệu
- Bảng điều khiển trực quan theo thời gian thực: tỷ lệ nhân sự đúng giờ, đi muộn, đang làm việc tại chi nhánh, **đang tác nghiệp hiện trường**, làm việc từ xa, đang nghỉ phép và vắng mặt theo từng chi nhánh/phòng ban.
- Báo cáo chấm công chi tiết theo ngày/tuần/tháng, báo cáo chuyên cần, **báo cáo Check-in/Check-out hiện trường (kèm địa chỉ, tọa độ GPS, ảnh thực địa đã đóng dấu địa điểm – thời gian và trạng thái phê duyệt)**, báo cáo làm việc từ xa, báo cáo quỹ phép năm và báo cáo tổng hợp lương. Giao diện kiểm tra ảnh của Hành chính hiển thị rõ ảnh có dấu địa điểm/thời gian song song với dữ liệu GPS gốc và lịch sử giải trình.
- Kết xuất dữ liệu định dạng bảng tính chuẩn (CSV an toàn công thức, XLSX) và PDF với bộ lọc theo khoảng thời gian, chi nhánh, phòng ban và trạng thái nhân sự.

### 2.8. Trung tâm Thông báo đa kênh
- Thông báo thời gian thực trong ứng dụng (Web & Mobile) và **thông báo đẩy nền (Push Notification qua dịch vụ hệ điều hành thiết bị)** khi ứng dụng đóng hoặc chạy nền.
- Các sự kiện kích hoạt thông báo: nhắc giờ Check-in/Check-out, xác nhận chấm công thành công hoặc tự động đóng ca cuối ngày, có đơn nghỉ phép, giải trình hoặc **bản ghi Check-in hiện trường cần rà soát** gửi tới người duyệt, kết quả duyệt/từ chối gửi tới nhân viên, **thông báo phát hành bảng lương để xem và xuất trên app**, và cảnh báo bảo mật tài khoản.
- Cho phép người dùng xem lịch sử thông báo, đánh dấu đã đọc từng mục hoặc toàn bộ và tùy chỉnh cấu hình nhận thông báo.

---

## 3. CÁC VAI TRÒ NGƯỜI DÙNG

Hệ thống phục vụ một doanh nghiệp duy nhất với **3 vai trò** phân quyền theo chức năng và phạm vi dữ liệu (RBAC + Scope theo Chi nhánh/Phòng ban):

| Vai trò | Phạm vi dữ liệu | Trách nhiệm và Quyền hạn chính |
| :--- | :--- | :--- |
| **Quản trị viên Doanh nghiệp (Admin / HR Admin)** | Toàn bộ dữ liệu của doanh nghiệp | Cấu hình thông tin, chính sách chấm công, ca làm việc, ngày nghỉ lễ, loại nghỉ phép và công thức tính lương của doanh nghiệp; quản lý toàn bộ chi nhánh, phòng ban và hồ sơ nhân sự; cấp phát tài khoản và xử lý yêu cầu đặt lại mật khẩu; phê duyệt đơn nghỉ phép/giải trình công; vận hành, duyệt và chốt bảng lương; xuất báo cáo và bảng lương toàn doanh nghiệp; xem nhật ký kiểm toán. |
| **Quản lý Bộ phận / Chi nhánh (Branch / Department Manager)** | Nhân sự thuộc chi nhánh hoặc phòng ban được phân công | Theo dõi trạng thái Check-in/Check-out trực tiếp của đội ngũ phụ trách (gồm chi nhánh, hiện trường và WFH); duyệt/từ chối đơn nghỉ phép, đăng ký làm việc từ xa, **bản ghi Check-in hiện trường** và giải trình công trong phạm vi quản lý; rà soát bảng công bộ phận; xuất báo cáo chấm công và bảng lương trong phạm vi đội ngũ (nếu được cấp quyền xem lương bộ phận). Không được thay đổi chính sách cấp doanh nghiệp hoặc xem dữ liệu bộ phận khác. |
| **Nhân viên (Employee)** | Dữ liệu cá nhân của chính mình | Thực hiện Check-in/Check-out trên **Mobile App hoặc Mobile Web** (qua GPS tại chi nhánh, **Check-in hiện trường** hoặc WFH được duyệt); xem lịch làm việc và lịch sử chấm công cá nhân; gửi đơn nghỉ phép, đăng ký WFH, giải trình công; xem số dư phép năm và tài liệu cá nhân; **xem và xuất bảng lương dựa trên công của bản thân trên Mobile App / Mobile Web**; quản lý thông báo và đổi mật khẩu cá nhân. |

> **Nguyên tắc kiểm soát quyền hạn:** Mọi quyền hạn trong bảng trên phải được cưỡng chế tại tầng máy chủ/dữ liệu. Tài khoản quản trị không thể tự hạ quyền của chính mình nếu khiến doanh nghiệp không còn Quản trị viên hợp lệ nào hoạt động.

---

## 4. QUY TRÌNH HOẠT ĐỘNG

### 4.1. Quy trình Cấp tài khoản và Kích hoạt Nhân viên mới
```mermaid
sequenceDiagram
    actor Admin as "Quản trị viên Doanh nghiệp"
    participant System as "Hệ thống Nghiệp vụ"
    actor Emp as "Nhân viên mới"

    Admin->>System: "Tạo hồ sơ nhân sự (thông tin, chi nhánh, phòng ban, ca làm, mức lương, vai trò)"
    System->>System: "Kiểm tra tính duy nhất email và mã nhân viên trong doanh nghiệp"
    System->>System: "Sinh tài khoản đăng nhập + mật khẩu tạm / liên kết kích hoạt"
    System->>System: "Ghi nhật ký kiểm toán tạo tài khoản"
    System-->>Emp: "Gửi thông tin kích hoạt qua kênh bảo mật"
    Emp->>System: "Đăng nhập lần đầu trên Mobile hoặc Web"
    System-->>Emp: "Bắt buộc thiết lập mật khẩu mới đủ độ mạnh"
    Emp->>System: "Xác nhận đổi mật khẩu và hoàn tất kích hoạt"
```

### 4.2. Quy trình Đăng nhập và Quản lý Phiên
1. Người dùng nhập thông tin xác thực trên Web hoặc Mobile; nếu chính sách doanh nghiệp bật xác thực hai yếu tố (2FA) cho cấp quản trị, hệ thống yêu cầu bước xác nhận bổ sung.
2. Hệ thống kiểm tra trạng thái hoạt động của tài khoản và hồ sơ nhân sự; từ chối truy cập nếu nhân sự đã bị khóa hoặc nghỉ việc.
3. Nếu phát hiện cờ bắt buộc đổi mật khẩu, hệ thống điều hướng sang luồng cập nhật mật khẩu trước khi cấp quyền vào màn hình nghiệp vụ.
4. Hệ thống cấp phiên làm việc ngắn hạn kèm cơ chế làm mới phiên an toàn; đăng nhập thất bại vượt ngưỡng sẽ bị tạm khóa theo chính sách chống dò mật khẩu.
5. **Quy trình quên mật khẩu an toàn:** Hệ thống gửi mã xác thực hoặc liên kết đặt lại mật khẩu một lần qua email đã xác minh (không trả trạng thái tồn tại tài khoản hay dữ liệu nhạy cảm qua API công khai); trường hợp nhân viên không có email cá nhân, yêu cầu được chuyển tới Quản trị viên Doanh nghiệp để xác minh danh tính và cấp mật khẩu tạm thời có thời hạn hiệu lực ngắn, kèm nhật ký kiểm toán.

### 4.3. Quy trình Chấm công vào ca (Check-in)
```mermaid
flowchart TD
    Start["Nhân viên mở màn hình Check-in (Mobile App / Mobile Web)"] --> CheckDup{"Đã có phiên mở trong ngày?"}
    CheckDup -- "Có" --> BlockDup["Hiển thị phiên đang làm việc, chặn tạo trùng"]
    CheckDup -- "Không" --> Mode{"Chọn hình thức hợp lệ"}

    Mode -- "GPS tại chi nhánh" --> VerifyDevice["Kiểm tra tính toàn vẹn thiết bị và vị trí giả lập"]
    VerifyDevice -- "Nghi ngờ giả mạo" --> Reject["Từ chối và ghi cảnh báo kiểm toán"]
    VerifyDevice -- "Hợp lệ" --> GeoCheck["Máy chủ tính khoảng cách tới danh sách chi nhánh hợp lệ"]
    GeoCheck -- "Ngoài bán kính" --> RejectRange["Thông báo ngoài phạm vi chi nhánh"]
    GeoCheck -- "Trong bán kính" --> CaptureSelfie["Chụp ảnh chân dung trực tiếp từ camera"]

    Mode -- "Check-in hiện trường" --> CheckFieldPerm{"Có quyền hiện trường hoặc lịch công tác?"}
    CheckFieldPerm -- "Không" --> RejectField["Từ chối quyền chấm công hiện trường"]
    CheckFieldPerm -- "Có" --> VerifyDeviceField["Kiểm tra thiết bị, vị trí giả lập và tốc độ di chuyển"]
    VerifyDeviceField -- "Nghi ngờ giả mạo" --> Reject
    VerifyDeviceField -- "Hợp lệ" --> InputFieldNote["Ghi địa chỉ quy đổi và nhập thông tin nhiệm vụ/khách hàng"]
    InputFieldNote --> CaptureSelfie

    Mode -- "Làm việc từ xa (WFH)" --> CheckWFH{"Được cấp quyền WFH hoặc có đơn duyệt?"}
    CheckWFH -- "Không" --> RejectWFH["Từ chối quyền chấm công WFH"]
    CheckWFH -- "Có" --> VerifyDeviceWFH["Kiểm tra thiết bị và tọa độ tương đối"]
    VerifyDeviceWFH --> CaptureSelfie

    CaptureSelfie --> GeoLabel["Quy đổi tọa độ GPS thành tên địa điểm / địa chỉ"]
    GeoLabel --> Watermark["Đóng dấu tên địa điểm, ngày giờ và tọa độ lên ảnh"]
    Watermark --> UploadImg["Tải ảnh đã đóng dấu vào vùng lưu trữ riêng tư"]
    UploadImg --> Commit["Ghi nhận bản ghi Check-in trên máy chủ (gắn trạng thái duyệt nếu hiện trường)"]
    Commit --> CalcIn["Tính trạng thái đúng giờ / đi muộn theo ca và múi giờ"]
    CalcIn --> Done["Hoàn tất và cập nhật giao diện thời gian thực"]
```

### 4.4. Quy trình Chấm công ra ca (Check-out) và Tự động đóng ca
1. **Chấm công ra ca (Check-out) chủ động:**
   - Khi nhân viên đang ở trạng thái đã Check-in và chưa Check-out, nhân viên chọn thao tác "Check-out" trên ứng dụng Mobile hoặc Mobile Web.
   - Tùy chính sách doanh nghiệp (và bắt buộc đối với phiên **Check-in hiện trường**), hệ thống thu thập tọa độ GPS tại thời điểm ra ca; nếu cấu hình yêu cầu ảnh xác thực lúc ra ca, ứng dụng tiếp tục chụp ảnh trực tiếp và đóng dấu tên địa điểm GPS + thời gian lên ảnh kèm ghi chú kết quả công việc hiện trường nếu có.
   - Máy chủ tính tổng thời gian làm việc thực tế = `Giờ ra ca - Giờ vào ca`, đối chiếu với khung giờ chuẩn của ca được gán để tính: số phút về sớm, thời gian thiếu hụt, giờ làm thêm, bù trừ cùng ngày (nếu bật) và phân loại trạng thái ngày công (Đủ công / Nửa ngày / Chưa đạt ngưỡng).
2. **Chấm công ra ca tự động (Auto Check-out):**
   - Cuối ngày theo múi giờ doanh nghiệp, tác vụ nền tự động rà soát các phiên Check-in chưa có Check-out, thực hiện đóng ca theo giờ quy định, đánh dấu cờ "Tự động đóng ca" để nhân viên/quản lý rà soát hoặc gửi giải trình điều chỉnh giờ ra thực tế.

### 4.5. Quy trình Quản lý Ca làm việc
1. Quản trị viên Doanh nghiệp định nghĩa các mẫu ca chuẩn (giờ vào, giờ ra, thời gian ân hạn đi muộn, ngưỡng nửa công).
2. Phân công ca mặc định cho chi nhánh/phòng ban hoặc gán ca riêng cho từng nhân viên (bao gồm lịch phân ca xoay vòng theo ngày/tuần).
3. Mọi thay đổi ca làm việc chỉ áp dụng từ ngày hiệu lực trở về sau, không làm sai lệch dữ liệu công đã khóa sổ của các kỳ trước.

### 4.6. Quy trình Đăng ký và Duyệt Nghỉ phép
1. Nhân viên chọn loại phép, khoảng ngày nghỉ (`Từ ngày` – `Đến ngày`), hình thức (`Cả ngày` hoặc `Nửa ngày`) và nhập lý do (có thể đính kèm chứng từ với phép ốm/đặc biệt).
2. Hệ thống hiển thị trước số ngày công dự kiến bị trừ (đã loại trừ ngày nghỉ tuần và ngày lễ theo lịch doanh nghiệp) và cảnh báo nếu kích hoạt quy tắc gộp ngày nghỉ xen kẽ (Sandwich Rule).
3. Khi gửi đơn, máy chủ kiểm tra đồng thời: không trùng thời gian với đơn khác của cùng nhân viên, tài khoản đang hoạt động, loại phép hợp lệ và số dư phép đáp ứng điều kiện.
4. Đơn chuyển sang trạng thái `Chờ duyệt`; hệ thống gửi thông báo đẩy và thông báo trong ứng dụng tới Quản lý trực tiếp hoặc Quản trị viên.
5. Người duyệt xem xét số dư phép, lịch nhân sự cùng bộ phận trong cùng thời gian để chọn **Phê duyệt** hoặc **Từ chối** (bắt buộc ghi lý do từ chối).
6. Khi **Phê duyệt**: máy chủ khóa các trường ngày nghỉ/số ngày trên đơn, cập nhật đồng bộ bảng công/ngày nghỉ gộp (nếu áp dụng Sandwich Rule), ghi nhật ký kiểm toán và thông báo ngay cho nhân viên.

### 4.7. Quy trình Quản lý Nhiều Chi nhánh
1. Quản trị viên tạo danh sách chi nhánh của doanh nghiệp kèm tọa độ trung tâm, bán kính hàng rào địa lý phù hợp mặt bằng thực tế và trạng thái hoạt động.
2. Nhân viên được gán một chi nhánh chính và có thể được cấu hình danh sách chi nhánh liên kết được phép chấm công (đối với nhân sự đi công tác hoặc luân chuyển).
3. Khi Check-in qua GPS, hệ thống tự động đối chiếu nhân viên với tập hợp chi nhánh được phép và ghi nhận chính xác chi nhánh nơi nhân viên thực tế điểm danh để phục vụ thống kê nhân lực và xuất báo cáo theo chi nhánh.

### 4.8. Quy trình Tổng hợp Công, Tính Lương và Xuất Bảng lương trên App & Web
```mermaid
sequenceDiagram
    actor Admin as "Quản trị viên / Kế toán"
    participant Engine as "Hệ thống Tính công & Lương"
    actor Emp as "Nhân viên (Mobile App)"

    Admin->>Engine: "Khởi tạo kỳ tính lương theo tháng/chu kỳ"
    Engine->>Engine: "Tổng hợp ngày công Check-in/Check-out, đi muộn, về sớm, OT, nghỉ phép, ngày lễ"
    Engine->>Engine: "Áp dụng công thức lương cấu hình -> Sinh bảng lương nháp"
    Admin->>Engine: "Rà soát, điều chỉnh phụ cấp/khấu trừ (kèm ghi chú) và Duyệt bảng lương"
    Engine-->>Emp: "Gửi Push Notification thông báo có bảng lương mới"
    Emp->>Engine: "Mở app Mobile xem chi tiết công & lương đối chiếu"
    Emp->>Engine: "Chọn Xuất bảng lương (PDF / XLSX / CSV)"
    Engine-->>Emp: "Trả tệp bảng lương cá nhân đã xác thực về thiết bị để lưu/chia sẻ"
    Admin->>Engine: "Chốt Thanh toán & Khóa sổ kỳ lương (đóng băng dữ liệu công kỳ đó)"
    Admin->>Engine: "Xuất bảng lương tổng hợp toàn doanh nghiệp / chi nhánh trên Web"
```

---

## 5. CÁC YÊU CẦU BẢO MẬT

### 5.1. Xác thực, Quản lý phiên và Phân quyền
- **Cưỡng chế phân quyền theo vai trò và phạm vi tại tầng dữ liệu:** Mọi truy vấn đọc/ghi đều phải được lọc bắt buộc theo vai trò người dùng, chủ sở hữu dữ liệu và phạm vi chi nhánh/phòng ban tại lớp bảo vệ dữ liệu trung tâm, tuyệt đối không chỉ dựa vào kiểm tra ở giao diện người dùng.
- **Bảo mật phiên đăng nhập:** Mã truy cập có thời hạn ngắn, áp dụng xoay vòng mã làm mới và thu hồi tức thời khi người dùng đổi mật khẩu, bị khóa tài khoản hoặc bị thay đổi vai trò.
- **Kênh truyền an toàn bắt buộc:** Không truyền mã phiên nhạy cảm qua tham số đường dẫn URL hoặc lưu trữ thiếu mã hóa; mọi giao tiếp mạng bắt buộc sử dụng kênh mã hóa TLS/HTTPS, nghiêm cấm kết nối văn bản thuần (Cleartext HTTP) trên bản dựng phát hành.
- **Bảo vệ luồng đặt lại mật khẩu:** Yêu cầu đặt lại mật khẩu phải xác thực danh tính người gửi (qua phiên hợp lệ hoặc mã xác nhận gửi về kênh riêng tư); tuyệt đối không cung cấp giao diện tra cứu công khai tình trạng tài khoản cho người chưa xác thực.

### 5.2. Bảo vệ toàn vẹn Chấm công và Chống giả mạo
- **Chống bỏ qua quy trình máy chủ:** Mọi bản ghi Check-in (tại chi nhánh, hiện trường, WFH) và Check-out hợp lệ chỉ được tạo thông qua nghiệp vụ xác thực tập trung phía máy chủ; không cho phép ứng dụng khách tự chèn bản ghi chấm công hoặc tự truyền cờ hợp lệ mà không qua xác minh.
- **Chống giả mạo vị trí GPS, ảnh thực địa và kiểm soát kênh Mobile Web (Anti-Spoofing):**
  - Tích hợp kiểm tra cờ vị trí giả lập ở tầng hệ điều hành thiết bị trên Mobile App (cả lúc Check-in và Check-out nếu có thu thập tọa độ).
  - Phát hiện thiết bị đã can thiệp hệ thống (Root/Jailbreak) hoặc môi trường giả lập (Emulator/Simulator) trên Mobile App theo chính sách bảo mật doanh nghiệp.
  - Phân tích tính bất thường về tốc độ di chuyển giữa các lần chấm công gần nhau (đặc biệt giữa các điểm Check-in/Check-out hiện trường) hoặc sai lệch bất thường độ chính xác GPS.
  - **Kiểm soát đặc thù cho kênh Mobile Web:**
    - Bắt buộc truy cập qua **HTTPS** (ngữ cảnh bảo mật trình duyệt) để cấp quyền GPS và Camera; chặn tuyệt đối giao thức không mã hóa.
    - Mở luồng camera trực tiếp trên trình duyệt thay vì bộ chọn tệp hệ thống nhằm ngăn tải lên ảnh có sẵn từ thư viện máy.
    - Gắn nhãn nguồn kênh (`Mobile Web`) vào bản ghi chấm công và cho phép Quản trị viên cấu hình chính sách (cho phép toàn bộ, chỉ cho phép tại chi nhánh cố định, hoặc yêu cầu hậu kiểm với trường hợp hiện trường) do trình duyệt web bị hạn chế khả năng đọc cờ giả lập GPS tầng hệ điều hành.
  - Đối với **Check-in hiện trường** và ảnh có **đóng dấu địa điểm – thời gian**, bắt buộc chụp ảnh trực tiếp từ camera tại thời điểm điểm danh (cấm chọn ảnh từ thư viện hay ảnh đã chỉnh sửa/gắn nhãn từ ứng dụng bên thứ ba).
  - Máy chủ lưu song song **tọa độ GPS gốc, địa chỉ đối chiếu và dấu thời gian chuẩn của máy chủ** tách biệt với lớp ảnh đã đóng dấu, cho phép bộ phận Hành chính – Nhân sự đối chiếu phát hiện ngay nếu ảnh bị can thiệp hoặc sai lệch thời gian/địa điểm khi kiểm tra giải trình.
- **Chống chấm công trùng và tranh chấp đồng thời:** Áp dụng khóa giao dịch và ràng buộc duy nhất tại tầng cơ sở dữ liệu nhằm loại bỏ hoàn toàn tình trạng hai yêu cầu song song tạo hai bản ghi Check-in trong cùng một phiên làm việc.

### 5.3. Bảo mật Hình ảnh, Tài liệu, Dữ liệu Lương và Xuất Bảng lương
- **Kiểm soát truy cập lưu trữ riêng tư:** Ảnh chân dung chấm công và tài liệu nhân sự (hợp đồng, giấy tờ tùy thân) phải được đặt trong vùng lưu trữ riêng tư, chỉ cấp đường dẫn tải tạm thời có chữ ký hết hạn ngắn (Signed URL).
- **Cách ly theo chủ sở hữu:** Nhân viên chỉ có quyền xem ảnh chấm công và tài liệu của chính mình, tuyệt đối không thể xem, ghi đè hoặc xóa ảnh của đồng nghiệp.
- **Bảo vệ dữ liệu thu nhập và xuất bảng lương trên App:**
  - Thông tin mức lương, ngân hàng và chi tiết bảng lương chỉ cho phép chính chủ nhân viên đó và các vai trò Quản trị viên/Kế toán (hoặc Quản lý được ủy quyền phạm vi) truy cập.
  - Khi nhân viên thực hiện **xuất bảng lương trên ứng dụng Mobile**, máy chủ bắt buộc kiểm tra lại phiên đăng nhập và quyền sở hữu trước khi tạo/ký tệp trả về, không lưu trữ tệp bảng lương ở thư mục công khai trên thiết bị hoặc đường dẫn chia sẻ không hết hạn.
  - Tách riêng luồng truy vấn danh bạ nhân viên chung khỏi thông tin tài chính cá nhân.

### 5.4. Chống gian lận Nghỉ phép, Bảng lương và Nhật ký Kiểm toán
- **Khóa dữ liệu sau phê duyệt:** Sau khi đơn nghỉ phép được duyệt hoặc từ chối, toàn bộ trường cốt lõi (ngày bắt đầu, ngày kết thúc, số ngày nghỉ, loại phép, trạng thái) phải bị khóa bất biến, chỉ thay đổi được thông qua quy trình hủy đơn có kiểm soát. Sau khi kỳ lương đã khóa sổ, mọi bản ghi chấm công và nghỉ phép trong kỳ tương ứng bị khóa chỉnh sửa trực tiếp.
- **Chống công thức độc hại khi xuất tệp (CSV/Excel Formula Injection):** Mọi dữ liệu văn bản do người dùng nhập (tên, lý do, ghi chú) khi xuất sang CSV/XLSX ở cả bảng lương (trên App/Web) và báo cáo đều phải được làm sạch ký tự điều khiển công thức tại tầng kết xuất máy chủ.
- **Nhật ký kiểm toán bất biến (Immutable Audit Log):** Ghi nhận đầy đủ các thao tác trọng yếu (tạo/khóa tài khoản, đổi vai trò, chỉnh sửa công thủ công, duyệt/hủy đơn nghỉ phép, đặt lại mật khẩu, thay đổi chính sách doanh nghiệp/bảo mật, chốt bảng lương, **xuất bảng lương và báo cáo**) gồm: người thực hiện, thời điểm, đối tượng tác động, giá trị trước và sau thay đổi; không cho phép bất kỳ vai trò nào sửa hoặc xóa nhật ký.
- **Quản lý bí mật cấu hình:** Tuyệt đối không lưu khóa bí mật, mã thông báo quản trị hay địa chỉ nội bộ nhạy cảm trong mã nguồn hoặc cấu hình đóng gói công khai của ứng dụng di động.

---

## 6. YÊU CẦU HIỆU NĂNG VÀ KHẢ NĂNG MỞ RỘNG

### 6.1. Yêu cầu Hiệu năng (Performance)
- **Thời gian phản hồi giao dịch Check-in / Check-out:** Toàn bộ thao tác từ lúc người dùng xác nhận chấm công (định vị, kiểm tra geofence, quy đổi địa điểm GPS, đóng dấu thông tin lên ảnh, nén ảnh, tải ảnh, ghi nhận phiên) trên mạng di động tiêu chuẩn (4G) phải hoàn tất trong **dưới 3 giây** ở phân vị P95.
- **Tối ưu ảnh chụp thực địa:** Ứng dụng di động tự động nén và chuẩn hóa kích thước ảnh chân dung trước khi tải lên (mục tiêu dưới 300 KB/ảnh mà vẫn đảm bảo nhận diện rõ khuôn mặt và hậu cảnh), giảm băng thông và chi phí lưu trữ.
- **Khả năng chịu tải cao điểm đầu/cuối giờ làm (Peak Load):** Hệ thống phải xử lý mượt mà lưu lượng Check-in/Check-out dồn dập trong khung giờ cao điểm (ví dụ 80–90% nhân sự doanh nghiệp cùng chấm công trong cửa sổ 10–15 phút đầu giờ và tan ca) mà không gây nghẽn khóa cơ sở dữ liệu hay lỗi timeout.
- **Tốc độ xuất bảng lương và báo cáo:**
  - Việc kết xuất bảng lương cá nhân (PDF/XLSX/CSV) của nhân viên dựa trên dữ liệu công trên ứng dụng Mobile hoàn tất trong **dưới 2 giây**.
  - Các màn hình danh sách trên Web quản trị có phân trang phía máy chủ, thời gian tải trang đầu tiên **dưới 1.5 giây**.
  - Tác vụ tổng hợp và xuất bảng lương toàn doanh nghiệp hoặc báo cáo lịch sử dài hạn quy mô lớn được xử lý bất đồng bộ ở nền tảng hậu kỳ và thông báo tải về khi hoàn tất.

### 6.2. Yêu cầu Khả năng sẵn sàng và Trải nghiệm Di động
- **Độ sẵn sàng dịch vụ:** Mục tiêu thời gian hoạt động đạt từ **99.9%** trở lên trong khung giờ hành chính.
- **Xử lý mạng chập chờn tại chi nhánh/hiện trường/tầng hầm:** Giao diện Mobile phản hồi rõ ràng khi mất mạng; đặc biệt với tác vụ tại **hiện trường/vùng sóng yếu**, có thể hỗ trợ lưu tạm an toàn gói dữ liệu chấm công đã niêm phong thời gian thiết bị kèm mã chống trùng lặp (idempotency key) để tự động đồng bộ khi kết nối khôi phục (đánh dấu cờ đồng bộ trễ cho quản lý kiểm tra), tránh mất công hoặc tạo bản ghi trùng.
- **Hỗ trợ đa thiết bị, trình duyệt di động và tương thích nền tảng:** Ứng dụng Mobile tương thích ổn định với các phiên bản iOS và Android phổ biến trong vòng 4 năm gần nhất; **giao diện Mobile Web (hỗ trợ cài đặt dạng PWA)** hoạt động mượt mà trên trình duyệt di động phổ biến (Safari trên iOS, Chrome trên Android) với khả năng xin quyền Camera và GPS chuẩn xác; cổng Web Quản trị tương thích hoàn toàn trên máy tính để bàn và máy tính bảng.

### 6.3. Yêu cầu Khả năng mở rộng (Scalability)
- **Mở rộng quy mô dữ liệu theo thời gian:** Thiết kế mô hình dữ liệu và chỉ mục truy vấn tối ưu theo cặp khóa `(Chi nhánh / Nhân viên, Thời gian)` và phân vùng bảng chấm công theo năm/quý để đáp ứng doanh nghiệp tăng trưởng lên hàng chục nghìn nhân sự và hàng triệu bản ghi chấm công mỗi năm mà không suy giảm tốc độ truy vấn hoặc xuất bảng lương.
- **Tự động mở rộng tài nguyên tính toán:** Tầng API, dịch vụ xử lý ảnh, dịch vụ kết xuất PDF/XLSX bảng lương và hàng đợi gửi thông báo đẩy có khả năng tự động co giãn theo lưu lượng giờ cao điểm và kỳ chốt lương cuối tháng.
- **Chính sách lưu trữ vòng đời dữ liệu:** Hỗ trợ lưu trữ lạnh (archival) hoặc tự động dọn dẹp ảnh chân dung chấm công cũ theo chính sách lưu giữ của doanh nghiệp (ví dụ: 6 tháng, 12 tháng, 36 tháng) trong khi vẫn bảo toàn lâu dài dữ liệu công và lịch sử bảng lương.
- **Khả năng mở rộng tích hợp tương lai:** Kiến trúc tách biệt rõ tầng nghiệp vụ cốt lõi và tầng giao tiếp giúp doanh nghiệp dễ dàng tích hợp bổ sung trong tương lai: máy chấm công vật lý/vân tay, nhận diện khuôn mặt AI tự động (Face Liveness / Face Matching), đăng nhập một lần nội bộ doanh nghiệp (SSO SAML/OIDC) và kết nối API với phần mềm kế toán/ERP hoặc ngân hàng chi trả lương.

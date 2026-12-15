# Kiểm thử ứng dụng

Chạy `npm test` để kiểm tra quy tắc nghiệp vụ và `npm run build` để tạo gói static. Bảng dưới đây dùng cho tài khoản demo hoặc hai tài khoản trên Firebase.

| Ca | Thao tác | Kết quả mong đợi |
| --- | --- | --- |
| AUTH-01 | Đổi sang vai trò người đăng ký hoặc đăng nhập tài khoản thành viên. | Xem danh mục và đơn của mình. Không có thao tác duyệt, sửa danh mục hay cấp quyền. |
| AUTH-02 | Trên Firebase, đăng nhập với mật khẩu sai rồi thử lại với mật khẩu đúng. | Lỗi tiếng Việt khi sai. Hồ sơ và quyền hiển thị sau khi đăng nhập đúng. |
| ROOM-01 | Thêm rồi sửa một phòng. Thử tạo thêm phòng có cùng mã. | Bản ghi đúng được cập nhật, mã trùng bị từ chối. Tải lại vẫn còn dữ liệu. |
| EQUIP-01 | Thêm thiết bị, lọc theo mã hoặc phòng, sửa trạng thái rồi xác nhận xóa. | Tìm được đúng bản ghi, trạng thái đổi đúng và bản ghi đã xóa biến mất. |
| EQUIP-02 | Chọn ảnh hợp lệ rồi thử ảnh quá 3 MB. | Ảnh hợp lệ hiển thị, ảnh sai bị chặn. |
| BOOK-01 | Gửi đơn ở phòng hoạt động, ngày và tiết hợp lệ. | Đơn chờ duyệt và chưa giữ chỗ trong lịch. |
| BOOK-02 | Chọn tiết cuối nhỏ hơn tiết đầu, hoặc chọn ngày đã qua. | Form báo lỗi, không tạo đơn. |
| BOOK-03 | Tạo hai đơn có cùng ngày/phòng và trùng tiết. Dùng hai tab duyệt gần như cùng lúc. | Chỉ một đơn được duyệt. Đơn xung đột báo lỗi và lịch không bị ghi đè. |
| BOOK-04 | Duyệt đơn ở tiết ngay bên cạnh hai đơn trên. | Tiết liền kề còn trống vẫn được duyệt. |
| BOOK-05 | Hủy một đơn đã duyệt rồi tạo đơn mới cùng khung giờ. | Lịch nhả đúng các tiết của đơn đã hủy. |
| BOOK-06 | Từ chối đơn kèm lý do, mở chi tiết bằng tài khoản người gửi. | Hiển thị lý do, thời điểm và trạng thái đúng. |
| BLOCK-01 | Khóa một hoặc nhiều tiết, thử đăng ký và duyệt vào tiết đã khóa, sau đó mở một tiết. | Chặn đăng ký và duyệt; chỉ những tiết được mở mới sẵn sàng để đặt lại. |
| BLOCK-02 | Thử khóa giờ đã có đơn được duyệt. | Hệ thống báo xung đột và giữ nguyên đơn đã duyệt. |
| INCIDENT-01 | Thành viên báo hỏng. Quản trị tiếp nhận rồi ghi kết quả đóng phiếu. | Phiếu giữ mã thiết bị, ghi nhận tiến độ và cho người báo xem kết quả. |
| REPORT-01 | Lọc ngày và trạng thái rồi tải CSV. | Dữ liệu xuất đúng với bảng, đọc được tiếng Việt. Thành viên không có quyền xuất. |
| RT-01 | Mở lịch ở một tab, duyệt đơn ở tab khác. | Lịch cập nhật mà không cần tải lại. Với Firebase thử trên hai trình duyệt. |
| RULE-01 | Dùng tài khoản thành viên đọc đơn của tài khoản khác và ghi danh mục trong Rules Playground hoặc Emulator. | Quy tắc từ chối cả hai thao tác. |
| RULE-02 | Đăng nhập với tài khoản Firebase chưa có `roles/{uid}`, sau đó cấp và thu hồi quyền. | Danh mục, lịch, đơn và phiếu sự cố chỉ tải khi tài khoản có quyền. |
| RULE-03 | Kiểm tra thành viên chỉ đọc phiếu của mình và không thể tự nhận quyền quản trị. | Firestore từ chối việc đọc phiếu người khác, tự sửa vai trò và đóng phiếu. |
| PROD-01 | Mở URL Vercel bằng tab ẩn danh. Mở menu, tìm phòng, đăng nhập, gửi và duyệt đơn. | Tất cả thao tác ghép thành luồng hoàn chỉnh. |
| RES-01 | Kiểm tra rộng 390 px, 768 px và 1440 px bằng DevTools. | Menu hoạt động và các trang không tràn ngang toàn màn hình. Bảng được cuộn trong vùng riêng khi cần. |

Kiểm tra nhóm ca RULE và PROD trên dự án Firebase và URL Vercel thật trước khi vận hành.

## Kết quả kiểm tra cục bộ

Đã chạy 8 bài kiểm tra nghiệp vụ tự động. Trên Chrome đã kiểm tra tìm kiếm, lưu phòng qua lần tải lại, CRUD thiết bị, đổi vai trò, gửi hai đơn có cùng khung giờ và duyệt đồng thời từ hai tab. Một đơn được duyệt, đơn còn lại báo trùng. Lịch cập nhật ở tab khác và trả lại tiết trống sau khi hủy. Đã thử khóa và mở tiết, gửi và xử lý sự cố, tải CSV, và điều hướng ở chiều rộng 1440 px và 390 px.

## Kiểm tra trên Firebase thật

Đã phát hành [web trên Firebase Hosting](https://ql-phong-hoc-axhtvq.web.app). Firestore Rules biên dịch và được phát hành trên dự án `ql-phong-hoc-axhtvq`. Kiểm thử trực tiếp qua Firebase Authentication và Firestore REST xác nhận đăng nhập quản trị, đọc danh mục, tạo phòng, tạo đơn và duyệt sau khi ghi khóa tiết trong cùng giao dịch. Yêu cầu đọc danh mục không có phiên đăng nhập bị từ chối. Các bản ghi kiểm thử đã được dọn.

Ảnh thiết bị dùng Firestore và được đọc riêng theo quyền. Chrome đã nén ảnh JPEG thử từ 1.914.796 byte xuống 107.651 ký tự dữ liệu JPEG Base64 với kích thước 840 × 458 pixel. Tệp không giải mã được bị từ chối. Firestore Emulator xác nhận ghi ảnh cùng thiết bị trong một giao dịch, đọc ảnh bằng vai trò thành viên, chặn khách, chặn thành viên ghi và từ chối ảnh vượt giới hạn. Kiểm thử ảnh có xác thực chạy trên Emulator để không tạo bản ghi ảnh trong danh mục sản xuất.

## Trang đăng nhập

Đã kiểm tra đường dẫn `/dang-nhap` và chuyển hướng khách từ trang được bảo vệ bằng Firebase SDK thật. Chrome đã chạy luồng đăng nhập sai, hiện/ẩn mật khẩu, đặt lại mật khẩu, đăng nhập thành công, quay về đúng trang đã mở, chặn URL chuyển hướng ra ngoài và đăng xuất với dịch vụ xác thực giả lập. Bước đặt lại mật khẩu kiểm thử không gửi thư thật. Đã xem giao diện ở 1440 px và 390 px.

Trang `/dat-lai-mat-khau` đã được kiểm tra bằng Chrome ở kích thước điện thoại với mã Firebase giả lập. Đã kiểm tra liên kết thiếu mã, mã sai, mã còn hợp lệ nhưng thiếu tham số thao tác, nhập hai mật khẩu khác nhau và hoàn tất đặt lại. Mã được bỏ khỏi thanh địa chỉ trước khi gọi SDK. Luồng dán liên kết đã được kiểm tra với địa chỉ không thuộc dự án, địa chỉ Firebase thiếu mã và địa chỉ Firebase có mã nhưng thiếu `mode`. Không dùng mã thật hoặc gửi thư trong kiểm thử này.

## Kiểm tra các phân hệ bổ sung

- 12 ca tự động bao gồm đặt phòng, sinh viên được phép đặt phòng, tồn mượn, trả thiết bị và trạng thái phòng hiện tại.
- Firestore Emulator xác minh quản trị viên cấp quyền, chặn tự thăng quyền, sinh viên cần quyền riêng để đặt phòng, luồng duyệt–bàn giao–nhận trả cập nhật kho trong giao dịch và tài khoản khác không đọc được phiếu.
- Chrome dùng dữ liệu demo để chạy chi tiết phòng, lịch tháng, mượn–duyệt–bàn giao–nhận trả, sửa hồ sơ, mở danh sách tài khoản và tải tệp Excel. Trang thông báo được kiểm tra ở chiều rộng 390 px.

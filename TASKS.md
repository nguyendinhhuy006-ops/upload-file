# Phân công theo tính năng

## Quy trình đăng ký sử dụng phòng

1. Giảng viên hoặc sinh viên được cấp quyền chọn phòng, ngày, khoảng tiết và nhập mục đích. Sinh viên chưa có quyền vẫn có thể tra cứu lịch.
2. Hệ thống kiểm tra trạng thái phòng, các tiết đã đặt và các tiết tạm khóa. Yêu cầu hợp lệ được đưa vào danh sách chờ duyệt.
3. Quản trị viên mở **Xét duyệt phòng**. Khi duyệt, hệ thống kiểm tra lại lịch và giữ chỗ trong một giao dịch. Khi từ chối, quản trị viên nhập lý do.
4. Người đăng ký xem kết quả trong **Thông báo** và **Đăng ký sử dụng**. Người gửi có thể hủy đơn chờ. Quản trị viên có thể hủy đơn đã duyệt để mở lại các tiết.

| Người phụ trách dự kiến | Tính năng | Nhánh đề xuất | Hạng mục xác nhận |
| --- | --- | --- | --- |
| Thành viên 1 | Trang chủ, phòng học, lọc và tổng quan | `feature/rooms` | Danh mục phòng, thay đổi trạng thái, điều hướng sang lịch. |
| Thành viên 2 | Thiết bị theo phòng và ảnh | `feature/equipment` | Thêm/sửa/xóa thiết bị, tải ảnh, trạng thái thiết bị. |
| Thành viên 3 | Lịch, đăng ký, Auth và Rules | `feature/bookings` | Duyệt và hủy, chống trùng tiết, phân quyền và realtime. |
| Cả nhóm | Kiểm thử, triển khai và bảo vệ | `feature/release-checks` | TESTING, Vercel, báo cáo và demo. |

Phương án cho nhóm 5 người theo đề tài đã bổ sung:

| Người phụ trách dự kiến | Phân hệ |
| --- | --- |
| Thành viên 1 | Tài khoản, hồ sơ, đổi mật khẩu và phân quyền. |
| Thành viên 2 | Danh mục phòng, chi tiết, bộ lọc và trạng thái phòng. |
| Thành viên 3 | Thiết bị, số lượng, điều chuyển và mượn/trả. |
| Thành viên 4 | Lịch theo ngày, tuần và tháng, đăng ký và xét duyệt. |
| Thành viên 5 | Sự cố, bảo trì, thông báo, báo cáo và kiểm thử tích hợp. |

Điền tên thành viên, người review và liên kết PR khi nhóm đưa mã lên GitHub. Kiểm tra các luồng liên quan trên bản build trước khi merge.

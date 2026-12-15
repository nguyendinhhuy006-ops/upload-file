# Quản lý phòng học và thiết bị

Đồ án INF723 cho đề tài 04. Hệ thống quản lý danh mục phòng học, thiết bị theo phòng và lịch sử dụng theo ngày, tiết học.

## Bản đang triển khai

### Truy cập dành cho giảng viên

- [Mở trang đăng nhập trên Vercel](https://ql-phong-hoc-axhtvq.vercel.app/dang-nhap).
- Dùng tài khoản xem do nhóm cấp riêng để truy cập các chức năng sau khi đăng nhập.

Mở [bản mới nhất trên Vercel](https://ql-phong-hoc-axhtvq.vercel.app) để xem danh mục phòng và thiết bị, xử lý mượn trả và xem cảnh báo hạn trả.

Mở [web Quản lý phòng học và thiết bị](https://ql-phong-hoc-axhtvq.web.app). Website dùng Authentication và Cloud Firestore của [dự án ql-phong-hoc-axhtvq](https://console.firebase.google.com/project/ql-phong-hoc-axhtvq/overview). Firestore được tạo ở Singapore. Ảnh thiết bị được nén trong trình duyệt và lưu riêng trong Firestore. Quản trị viên mở **Thiết bị → Thêm hoặc Sửa thiết bị → Ảnh thiết bị** để lưu ảnh JPEG, PNG hoặc WebP tối đa 3 MB trước nén.

Mở [trang đăng nhập](https://ql-phong-hoc-axhtvq.web.app/dang-nhap) bằng email đã được cấp quyền. Nếu chưa đặt mật khẩu, [yêu cầu liên kết mới](https://ql-phong-hoc-axhtvq.web.app/dang-nhap?dat-lai=1) rồi mở email mới nhất. Nếu bấm liên kết mà Firebase báo lỗi, nhấn giữ nút trong email, sao chép địa chỉ và dán vào [trang khôi phục liên kết](https://ql-phong-hoc-axhtvq.web.app/dat-lai-mat-khau?dan-link=1). Mã đặt mật khẩu chỉ cần dán vào web của dự án. Sau khi đăng nhập, quản trị viên có thể thêm danh mục phòng và thiết bị thật.

## Chạy trên máy

Cần Node.js 22 trở lên. Trong thư mục dự án, chạy `npm start` rồi mở [http://localhost:4173](http://localhost:4173). Trên PowerShell có thể dùng `npm.cmd start`. Dự án không cần cài thêm gói npm để chạy.

Mã nguồn hiện trỏ vào Firebase thật. Chỉ chuyển `firebaseConfig` thành `null` trong bản chạy riêng nếu muốn dùng chế độ demo. Demo dùng IndexedDB với dữ liệu mẫu và cho phép đổi vai trò trong **Cài đặt tài khoản**.

## Chức năng và quyền

| Vai trò | Quyền |
| --- | --- |
| Khách | Có thể xem danh mục mẫu ở bản demo. Firebase yêu cầu đăng nhập và có hồ sơ được cấp quyền. |
| Giảng viên | Xem phòng, thiết bị và lịch. Đăng ký phòng, mượn thiết bị, hủy yêu cầu đang chờ của mình và gửi báo cáo sự cố. |
| Sinh viên | Tra cứu phòng, thiết bị và lịch, báo sự cố. Đăng ký phòng khi được quản trị viên cấp quyền riêng. |
| Nhân viên cơ sở vật chất | Quản lý thiết bị, duyệt phiếu mượn, bàn giao, nhận trả và cập nhật tiến độ xử lý sự cố. |
| Quản trị viên | Cấp và khóa quyền tài khoản, quản lý danh mục, xét duyệt phòng, khóa tiết, phân công bảo trì và xuất Excel. |

Đơn chờ duyệt chưa giữ chỗ. Khi duyệt, giao dịch đọc và cập nhật lịch của phòng trong ngày cùng với trạng thái đơn. Một lượt duyệt khác chiếm cùng tiết khiến giao dịch bị từ chối. Khi hủy đơn đã duyệt, giao dịch giải phóng các tiết của đơn. Phòng bảo trì hoặc ngừng sử dụng không nhận đơn mới. Quản trị viên có thể khóa một nhóm tiết để bảo trì hoặc dành cho sự kiện nội bộ. Các tiết đã có đơn duyệt cần được xử lý trước khi khóa. Chi tiết đơn lưu thời điểm và lý do của từng quyết định.

Trang **Quản lý tài khoản** cấp tài khoản qua Firebase Auth và gán vai trò. Người được cấp tài khoản thiết lập mật khẩu từ trang đăng nhập. Khi ngừng sử dụng, chọn vai trò **Đã khóa** để chặn quyền truy cập trong ứng dụng và giữ nguyên lịch sử. Tài khoản đang đăng nhập không tự đổi vai trò của chính mình.

Lịch ngày, tuần và tháng lấy từ cùng dữ liệu giữ chỗ. Phòng ngừng sử dụng giữ lại lịch sử. Phiếu mượn đi qua các bước chờ duyệt, chờ bàn giao, đang mượn và đã trả. Duyệt giữ số lượng ngay tại thời điểm xử lý. Hủy phiếu chờ bàn giao trả số lượng về kho. Nhận trả cần ghi tình trạng, trường hợp hư hỏng hoặc cần sửa sẽ cập nhật tình trạng thiết bị.

Phiếu sự cố ghi lại mã và tên phòng hoặc thiết bị tại thời điểm báo. Quản trị viên có thể phân công người xử lý, nhân viên cập nhật lịch và kết quả. Thông báo trong web tổng hợp kết quả yêu cầu, thiết bị đến hạn và lịch bảo trì. Báo cáo tải xuống tệp Excel `.xlsx` với các bảng đăng ký phòng, thống kê và thiết bị. Số tiết sử dụng là thời lượng theo lịch duyệt.

## Bật Firebase

1. Tạo Firebase Project riêng và đăng ký Web App. Bật Authentication Email/Password và tạo Cloud Firestore. Cloud Storage chỉ cần cho ảnh thiết bị và yêu cầu gói Blaze. Nếu chưa dùng ảnh, có thể bỏ qua Storage. [Yêu cầu của Cloud Storage](https://firebase.google.com/docs/storage/web/start)
2. Tạo tài khoản trong Firebase Authentication rồi cấp quyền bằng Firebase Console. Tạo document `roles/{uid}` có trường boolean `admin: true` cho quản trị viên hoặc `member: true` cho người đăng ký. Tài khoản đã xác thực nhưng thiếu hồ sơ quyền sẽ không tải được dữ liệu. Người được cấp quyền có thể chọn **Thiết lập hoặc quên mật khẩu** ở màn hình đăng nhập để nhận liên kết từ Firebase. Thu hồi quyền bằng cách bỏ hai cờ hoặc xóa hồ sơ quyền trong Console.
3. Chép đối tượng cấu hình ứng dụng web vào `js/firebase-config.js` thay cho `null`. Để dùng ảnh nén trên Firestore, bỏ trường `storageBucket` và đặt `equipmentThumbnails: true`. Với Cloud Storage, điền tên bucket thực tế đã tạo. Dùng cấu hình Web App, không đưa tài khoản dịch vụ hoặc mật khẩu vào repo.
4. Từ thư mục dự án, dùng Firebase CLI đã đăng nhập để chạy `firebase deploy --only firestore:rules --project MA_DU_AN`. Nếu dùng ảnh và đã có bucket, tải thêm Storage Rules bằng `firebase deploy --only storage --project MA_DU_AN`. Hoàn thành bước cấp quyền truy cập Firestore cho Storage Rules nếu Firebase yêu cầu.
5. Mở lại ứng dụng bằng HTTP, đăng nhập quản trị và thêm phòng, thiết bị. Cơ sở dữ liệu demo trên trình duyệt độc lập với Firestore.

| Collection | Nội dung |
| --- | --- |
| `rooms` | Mã, tên, tòa, loại, sức chứa và trạng thái phòng. |
| `equipment` | Mã, tên, loại, phòng, trạng thái và thông tin ảnh. |
| `equipmentImages` | Một ảnh JPEG đã nén cho mỗi thiết bị. Đọc riêng khi thẻ thiết bị xuất hiện. |
| `bookings` | Phòng, ngày, khoảng tiết, mục đích, chủ đơn và trạng thái. |
| `bookingSlots` | Document theo phòng và ngày chứa ánh xạ số tiết tới ID đơn đã duyệt và danh sách tiết tạm khóa. |
| `incidents` | Phiếu sự cố thiết bị và ghi chú xử lý. Người báo chỉ đọc phiếu của mình. |
| `loans` | Phiếu mượn thiết bị và lịch sử thay đổi trạng thái. Số đã giữ và đã bàn giao nằm trên bản ghi thiết bị. |
| `profiles` | Hồ sơ ứng dụng theo UID, dành cho chính chủ và quản trị viên. |
| `catalogCodes` | Giữ mã phòng hoặc thiết bị duy nhất khi thao tác đồng thời. |
| `roles` | Vai trò và quyền sinh viên đặt phòng theo UID. |

## Triển khai Vercel

Chạy `npm run build` để tạo website tĩnh trong `dist/`. Cấu hình Vercel đã chỉ định lệnh build và thư mục đầu ra. Kết nối repository với Vercel và đặt biến `FIREBASE_WEB_CONFIG` thành JSON cấu hình Web App cho môi trường Production. Bản build chỉ lấy các trường cấu hình web cần thiết. Nếu có môi trường chạy thử, dùng Firebase Project riêng để kiểm thử. Thêm domain triển khai vào Authorized Domains trong Firebase Authentication và triển khai Firebase Rules trước khi chạy dữ liệu thật. [Biến môi trường Vercel](https://vercel.com/docs/environment-variables)

Để cập nhật bản đang chạy trên Firebase Hosting, chạy `npm run build` rồi `firebase deploy --only hosting --project ql-phong-hoc-axhtvq` bằng tài khoản có quyền. Chỉ triển khai Rules hoặc Authentication riêng khi các cấu hình tương ứng thay đổi.

## Bàn giao vận hành

- Kiểm tra đóng/mở tiết, đơn trùng từ hai tài khoản quản trị, tài khoản chưa được cấp quyền, quyền xem đơn/phiếu của thành viên, xuất CSV và đồng bộ giữa hai thiết bị trên Firebase/Vercel. Xem danh sách ca trong [TESTING.md](TESTING.md).
- Nhập phòng và thiết bị thật bằng tài khoản quản trị. Mười tiết trong `js/model.js` đang dùng giờ mặc định của đồ án. Đối chiếu giờ từng tiết với thời khóa biểu của đơn vị trước khi nhận đăng ký.
- Giữ quyền quản lý Firebase, Vercel và repo trong tài khoản của đơn vị. Sao lưu Firestore theo quy trình của đơn vị. CSV phục vụ báo cáo đăng ký. Ảnh lưu trong Firestore yêu cầu tài khoản được cấp quyền để đọc. Nếu dùng Cloud Storage, người giữ URL tải ảnh có thể chia sẻ URL đó.

## Cấu trúc và kiểm thử

- `js/model.js` chứa ca học, dữ liệu mẫu và quy tắc chuyển trạng thái.
- `js/demo-store.js` và `js/firebase-store.js` lưu dữ liệu tương ứng trong trình duyệt và trên Firebase.
- `js/views.js` dựng các trang, `js/app.js` xử lý điều hướng, biểu mẫu và thao tác.
- `firestore.rules` và `storage.rules` kiểm soát quyền trên Firebase.
- Chạy `npm test` để kiểm tra quy tắc trùng tiết, hủy, phân quyền và validation. Xem [TESTING.md](TESTING.md) để kiểm tra giao diện, Firebase và bản triển khai.
- Xem [TASKS.md](TASKS.md) cho công việc theo dõi và phân công theo tính năng.

## Tham khảo và tài nguyên

Màu xanh than, xanh lam và nền xanh nhạt được tham khảo từ [trang học phần Thiết kế và phát triển ứng dụng web](https://hoctapdhhp.vercel.app/pages/subject?id=0PXNtNCn1tHy47vbspht).

Lịch tạm khóa và duyệt đơn tham khảo [quy trình vận hành LibreBooking](https://librebooking.readthedocs.io/en/latest/ADMINISTRATION.html) và [MRBS](https://github.com/meeting-room-booking-system/mrbs-code). Theo dõi tình trạng và lịch sử xử lý thiết bị tham khảo [Snipe-IT](https://github.com/grokability/snipe-it) và [hướng dẫn quản lý tài sản](https://snipe-it.readme.io/docs/overview). Giao diện và mã nghiệp vụ được xây cho đề tài này.

Biểu tượng dùng [Lucide](https://lucide.dev/license), chữ dùng [Be Vietnam Pro](https://github.com/bettergui/BeVietnamPro). Nguồn ảnh minh họa được lưu trong `assets/SOURCES.md`.

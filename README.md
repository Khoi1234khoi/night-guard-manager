# Hệ Thống Quản Lý Gác Đêm Cho Học Viên

Dự án Web App quản lý phân công, tự động chia ca, check-in điểm danh và đổi ca gác đêm cho học viên tại các đơn vị/trường học.

## Vị trí lưu trữ
Thư mục dự án: `E:\night-guard-manager`

## Cấu trúc thư mục
- `server/`: Backend Node.js Express + SQLite (`better-sqlite3`), thư viện xuất Excel (`xlsx`).
- `client/`: Frontend React 19 + Vite + Tailwind CSS + Lucide Icons.
- `run.bat`: Tệp batch bấm 1 phát để tự động bật cả Server và Giao diện Web.

## Các chức năng chính
1. **Lịch gác & Check-in trực ca**:
   - Hiển thị theo từng ca trong đêm (Ca 1: 21h-23h, Ca 2: 23h-01h, Ca 3: 01h-03h, Ca 4: 03h-05h,...).
   - Nút nhận ca / Điểm danh / Bàn giao ca trực tiếp.
2. **Thuật toán xếp lịch tự động công bằng**:
   - Xoay tua đều đặn theo số lần đã gác.
   - Tránh phân công người vừa gác đêm hôm trước.
   - Tự động bỏ qua học viên có trạng thái miễn gác / nghỉ ốm.
3. **Quản lý học viên**:
   - Thêm, sửa, xóa thông tin học viên, trung đội/lớp, phòng ở, số điện thoại.
   - Thiết lập trạng thái: Sẵn sàng gác, Miễn gác, Nghỉ tạm thời.
4. **Đổi ca & Bàn giao**:
   - Tạo yêu cầu đổi ca trực giữa 2 học viên kèm lý do.
   - Cán bộ/trưởng ban duyệt hoặc từ chối đề nghị.
5. **Thống kê & Xuất Excel**:
   - Thống kê tỷ lệ hoàn thành ca trực, top học viên gác nhiều nhất.
   - Nút Xuất file Excel bảng phân công gác chuẩn hóa để in dán bảng tin.

## Cách chạy ứng dụng
Chỉ cần nhấp đúp vào file `run.bat` tại `E:\night-guard-manager\run.bat` hoặc chạy lệnh:
```bash
# Bật server (Cổng 5000):
cd E:\night-guard-manager\server
node index.js

# Bật frontend (Cổng 3000):
cd E:\night-guard-manager\client
npm run dev
```
Truy cập trình duyệt: `http://localhost:3000`

# Hướng Dẫn Đưa Night Guard Manager Lên Render (Truy Cập Mọi Thiết Bị & Bật Camera HTTPS)

Tài liệu này hướng dẫn từng bước đưa hệ thống **Night Guard Manager** từ thư mục `E:\night-guard-manager` lên nền tảng **Render** để nhận đường dẫn công khai dạng:

```text
https://<ten-ung-dung>.onrender.com
```

Khi chạy trên Render, hệ thống có sẵn chứng chỉ **HTTPS hợp lệ toàn cầu**, giúp mọi điện thoại / máy tính trên **Wi-Fi, 4G, 5G hoặc mạng khác nhau** đều có thể mở web, đăng nhập và **bật Camera 24/24 / quét khuôn mặt** mượt mà mà không gặp cảnh báo bảo mật.

---

## 1. Chuẩn bị trước khi triển khai

Dự án tại `E:\night-guard-manager` đã được cấu hình sẵn cho Render gồm:
- `package.json` (ở thư mục gốc): định nghĩa `npm run build` và `npm start` (Node `>=18.0.0`).
- `render.yaml`: file cấu hình tự động (Render Blueprint) với `healthCheckPath: /api/health` và `NODE_ENV=production`.
- `.gitignore`: tự động bỏ qua `node_modules/`, `client/dist/`, `server/certs/`, file log và file tạm.
- Cơ sở dữ liệu SQLite (`server/db.js`): tự động khởi tạo đầy đủ bảng, **4 ca gác đêm (21:30 - 05:30)**, **7 vọng gác**, danh sách học viên mặc định và tài khoản quản trị **`admin` / `admin123`** ngay lần đầu chạy.

Bạn cần có sẵn:
1. Tài khoản **GitHub** (https://github.com) và đã cài **Git** trên Windows.
2. Tài khoản **Render** (https://render.com — có thể đăng nhập trực tiếp bằng tài khoản GitHub).

---

## 2. Đẩy mã nguồn `E:\night-guard-manager` lên GitHub

### Bước 1: Tạo Repository mới trên GitHub
1. Đăng nhập vào https://github.com -> bấm nút **New** (hoặc **+** -> **New repository**).
2. Đặt tên repository (ví dụ: `night-guard-manager`).
3. Chọn **Private** (khuyên dùng cho đơn vị nội bộ) hoặc **Public**.
4. **Không** tích chọn "Add a README file" hay ".gitignore" (vì dự án đã có sẵn) -> bấm **Create repository**.
5. Sao chép đường dẫn repo vừa tạo, ví dụ: `https://github.com/<username>/night-guard-manager.git`.

### Bước 2: Mở PowerShell tại `E:\night-guard-manager` và đẩy code lên GitHub
Chạy lần lượt các lệnh sau:

```powershell
cd E:\night-guard-manager

# Khởi tạo git (nếu thư mục chưa có .git)
git init

# Kiểm tra các file sẽ được đưa lên (node_modules và client/dist đã được .gitignore loại trừ)
git status

# Thêm toàn bộ mã nguồn và commit lần đầu
git add .
git commit -m "Prepare Night Guard Manager for Render deployment"

# Đổi tên nhánh chính thành main và gắn remote GitHub (thay <username> bằng tài khoản của bạn)
git branch -M main
git remote add origin https://github.com/<username>/night-guard-manager.git

# Đẩy mã nguồn lên GitHub
git push -u origin main
```

> **Lưu ý:** Nếu bạn có dữ liệu học viên/lịch gác sẵn trong file `server/night_guard.db` muốn mang lên Render luôn thì giữ nguyên; nếu muốn lên Render dùng dữ liệu sạch tự khởi tạo, không cần làm gì thêm vì `server/db.js` sẽ tự tạo mới khi chưa có DB.

---

## 3. Triển khai (Deploy) lên Render

Bạn có thể chọn **1 trong 2 cách** dưới đây (khuyên dùng **Cách 1** vì nhanh và tự động đọc sẵn cấu hình từ `render.yaml`).

### Cách 1: Deploy nhanh bằng Blueprint (`render.yaml`) — Khuyên dùng
1. Đăng nhập vào **Render Dashboard**: https://dashboard.render.com
2. Bấm **New +** -> chọn **Blueprint**.
3. Kết nối tài khoản **GitHub** (nếu chưa kết nối) và chọn repository `night-guard-manager`.
4. Render sẽ tự động nhận diện file `render.yaml` với đầy đủ thông số:
   - **Service Name:** `night-guard-manager`
   - **Runtime:** `Node`
   - **Plan:** `Free`
   - **Build Command:** `npm run build`
   - **Start Command:** `npm start`
   - **Health Check Path:** `/api/health`
   - **Env Var:** `NODE_ENV=production`
5. Đặt tên Blueprint (ví dụ: `night-guard-manager`) và bấm **Apply**.
6. Chờ khoảng **2 – 4 phút** để Render cài thư viện (`server` & `client`), build giao diện React/Vite và khởi động server.

### Cách 2: Tạo Web Service thủ công trên Render
1. Vào **Render Dashboard** -> bấm **New +** -> chọn **Web Service**.
2. Chọn repository `night-guard-manager` từ GitHub.
3. Điền các thông số sau:
   - **Name:** `night-guard-manager` (hoặc tên bạn muốn)
   - **Region:** chọn gần Việt Nam nhất (ví dụ: **Singapore**)
   - **Branch:** `main`
   - **Runtime:** `Node`
   - **Build Command:** `npm run build`
   - **Start Command:** `npm start`
   - **Instance Type:** `Free`
4. Mở mục **Environment Variables**, thêm biến:
   - `NODE_ENV` = `production`
5. Mở mục **Advanced** -> điền **Health Check Path:** `/api/health`.
6. Bấm **Create Web Service** và chờ quá trình deploy hoàn tất.

---

## 4. Kiểm tra sau khi Deploy thành công

Khi trạng thái chuyển sang **Live** (màu xanh), Render sẽ hiển thị đường dẫn công khai ở đầu trang, ví dụ:

```text
https://night-guard-manager.onrender.com
```

Hãy kiểm tra nhanh:
1. Mở `https://<app>.onrender.com/api/health` -> trả về JSON có `"status": "ok"`.
2. Mở `https://<app>.onrender.com` trên máy tính hoặc điện thoại (4G/5G/Wi-Fi):
   - Đăng nhập thử tài khoản quản trị: **`admin`** / mật khẩu **`admin123`**.
   - Kiểm tra góc trên hiển thị huy hiệu **Trực tuyến toàn cầu (HTTPS)**.
   - Vào mục **Camera trực tiếp 24/24** -> chọn vọng gác -> bật Camera -> cấp quyền Camera trên trình duyệt. Bạn có thể bấm nút **Đổi Camera (Trước/Sau)** khi đặt điện thoại làm camera cố định tại vọng gác.

---

## 5. Lưu ý quan trọng khi vận hành trên Render

### 5.1. Gói Free tự ngủ sau 15 phút không có truy cập & cách giữ web luôn thức
- Trên gói **Render Free**, nếu không có request nào trong **15 phút**, server sẽ tạm ngủ (spin down). Lần truy cập tiếp theo sẽ mất khoảng **30 – 50 giây** để khởi động lại.
- **Cách khắc phục miễn phí bằng UptimeRobot:**
  1. Tạo tài khoản miễn phí tại https://uptimerobot.com.
  2. Bấm **Add New Monitor**:
     - **Monitor Type:** `HTTP(s)`
     - **Friendly Name:** `Night Guard Manager`
     - **URL (or IP):** `https://<app>.onrender.com/api/health`
     - **Monitoring Interval:** `5 minutes` (hoặc `10 minutes`)
  3. Lưu lại. UptimeRobot sẽ tự động gọi `/api/health` định kỳ để giữ hệ thống luôn sẵn sàng 24/24.

### 5.2. Lưu trữ dữ liệu SQLite (Ephemeral vs Persistent Disk)
- **Trên gói Free (không gắn Disk):** Hệ thống file của Render là **tạm thời (ephemeral)**. Mỗi khi server redeploy (đẩy code mới) hoặc khởi động lại container, dữ liệu mới thêm vào SQLite (`night_guard.db`) có thể bị quay về trạng thái ban đầu (hệ thống sẽ tự seed lại 4 ca, 7 vọng, danh sách học viên mặc định và tài khoản `admin`).
- **Nếu cần lưu lịch gác & dữ liệu lâu dài không bị mất khi restart/redeploy:**
  1. Nâng cấp Web Service lên gói trả phí (từ **Starter**) và gắn thêm **Render Persistent Disk** (ví dụ mount tại đường dẫn `/var/data`).
  2. Trong phần **Environment Variables** của service trên Render, thêm biến:
     - `DB_PATH` = `/var/data/night_guard.db`
  3. Server đã hỗ trợ sẵn biến môi trường `DB_PATH`, sẽ tự tạo và lưu toàn bộ cơ sở dữ liệu vào ổ đĩa bền vững này.

### 5.3. Cập nhật code sau này
Mỗi khi chỉnh sửa code ở máy tính, chỉ cần đẩy lên nhánh `main` trên GitHub:

```powershell
cd E:\night-guard-manager
git add .
git commit -m "Cap nhat tinh nang"
git push
```

Render có sẵn `autoDeploy: true` nên sẽ tự động build và cập nhật bản mới trong vài phút.

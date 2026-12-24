# PORT_NOTES — chỗ đã sửa so với bản mẫu

Nguồn: `D:/wt/teacher-dashboard-new`, nhánh `feat/align-real-data` (commit `dd2e5ba`); chép nguyên `src/`, giữ cấu trúc con.
Bản mẫu ban đầu dùng dữ liệu mô phỏng trong `data/`. Bản port hiện lấy dữ liệu qua cổng `src/lib/teacherData`.

## Sửa trong `src/teacher-new/`

C3-7 thêm ngăn “Ai chưa nộp”, với CSS trong `styles/data-mode.css` giới hạn kích thước, cuộn danh sách, xuống dòng tên dài và dùng biến màu sáng/tối. Trang chủ và Sổ điểm dùng nút hiện có về kiểu. Chi tiết dữ liệu ở `DATA_MAP.md`.

EXAM-UI-6 mở rộng ngăn này thành “Danh sách học sinh”, thêm điểm vào từ Kho tài liệu và Chấm bài. Hai chế độ dùng chung hộp Giao khóa/Giao bài, ngăn danh sách, hộp xác nhận Gia hạn và Cho nộp lại. Cài đặt giờ công bố nằm trong danh sách của bài Kiểm tra chung. “Báo lỗi đề · Giao diện cũ” mở trang xử lý cũ ở chế độ thật.

EXAM-UI-10 đóng menu trước khi xác nhận rời trang Chấm bài. Hộp “Gia hạn” chỉ cảnh báo về giờ công bố, còn hộp “Cho làm lại” hiện số phút và lý do khi cần gia hạn.

| File | Sửa | Vì sao |
|---|---|---|
| `main.tsx` → bỏ | Không chép. Thay bằng `frame.tsx` (mới, 8 dòng: StrictMode + createRoot + `TeacherNewApp`) | Entry của trang riêng `/teacher-new.html` |
| `App.tsx` → `TeacherNewApp.tsx` | Đổi tên; thêm 4 dòng `import './styles/*.css'` (app, palette, responsive, compact-pages, đúng thứ tự `main.tsx` mẫu) sau dòng import katex | CSS mẫu từng nạp ở `main.tsx` |
| `utils/mathRenderer.tsx` dòng 4 | Xóa `// @ts-expect-error autoMath is a javascript module` | `tsconfig` app có `allowJs` → import hợp lệ, `tsc` báo "Unused '@ts-expect-error'" |
| `styles/app.css` dòng 97–98 và 675–676 (`.sidebar`, `.top-header`) | Đảo thứ tự: `-webkit-backdrop-filter` trước, `backdrop-filter` sau | Bản build (lightningcss) xóa dòng `backdrop-filter` đứng TRƯỚC dòng `-webkit-` → Chrome mất mờ nền thanh bên / đầu trang, chữ đổi kiểu khử răng cưa (lệch 0,2–0,9% pixel). Đảo thứ tự thì build giữ cả hai |

## Ngoài `src/teacher-new/`
- `teacher-new.html` (gốc dự án): trang HTML riêng (như `home.html`), font Be Vietnam Pro 400–800 + favicon, nạp `src/teacher-new/frame.tsx`. `vite.config.js`: thêm vào `build.rollupOptions.input` (`teacherNew`).
- `src/pages/tutor/TeacherPreview.jsx` (route `/preview/teacher/*` trong `App.jsx`, `ProtectedRoute` giáo viên + admin như `/teacher/*`; đăng ký trong `registry.js` nhưng NGOÀI `loaders` vì `prefetchPages` tải sẵn mọi trang trong `loaders.tutor`): iframe toàn màn hình tới `/teacher-new.html` + nút nổi "← Về giao diện cũ" (`data-preview-exit`, tải lại đầy đủ về `/teacher`).
- `public/sw.js`: bản `teacher-new.html` (điều hướng trong iframe) không được ghi đè bản lưu `/index.html` (giống `home.html`).
- `public/images/*.webp` (10 ảnh): chép từ `public/images` của mẫu (`/images/panda-logo.webp`...). Bản xanh rừng không dùng ảnh nền lớp học.

## Vì sao iframe mà không gắn thẳng vào cây React
Gắn thẳng (đã thử): lệch 5–21% pixel mỗi trang so với mẫu. CSS gốc của app (`index.css`/`base.css`: `*`, `body`, `h1–h3`, `a`, thanh cuộn, `:root`, `data-theme`) và `SpaceBackdrop` (đèn bàn) đè lên mẫu; ngược lại CSS mẫu đè lên giao diện cũ khi quay lại bằng Back (lệch 88–93% pixel trang giáo viên cũ). Hai bên chỉ tách hẳn khi ở hai tài liệu HTML khác nhau.

## Chưa sửa (ghi nhận)
- Mẫu dùng katex 0.19.1 (lock của mẫu), app dùng 0.16.47: KHÔNG nâng (ảnh hưởng toàn app).
- Dữ liệu mẫu có chỗ công thức hiện chữ thô (`\frac{p1}{p2}` ở bài trắc nghiệm) — lỗi dữ liệu của mẫu, giữ nguyên.
- Trang "Báo lỗi đề" mẫu có phần ngẫu nhiên (mẫu so với chính mẫu: lệch 1,35%).

## KHO-XEM

- Kho mở nội dung trong hộp đọc, giữ vị trí danh sách và bộ lọc. `LibraryReader` dùng `LessonView`, `ExerciseBody` và `Markdown` của app cũ. CSS nằm riêng ở `styles/library-reader.css`.
- Cổng `teacherData.libraryDetail` đọc học liệu và đáp án theo RLS hiện hành, kiểm phiên trước khi trả nội dung. Liên kết sửa mở app cũ cho người có quyền sửa.

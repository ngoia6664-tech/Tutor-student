import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Thư viện ngoài tách thành chunk riêng, tên cố định theo nhóm: sửa code app thì trình duyệt
// vẫn giữ cache React / Supabase, chỉ tải lại phần code đã đổi.
/** @type {[string, RegExp][]} */
const VENDORS = [
  ['react', /node_modules[\\/](react|react-dom|scheduler|react-router|react-router-dom|cookie|set-cookie-parser)[\\/]/],
  ['supabase', /node_modules[\\/](@supabase|tslib|iceberg-js)[\\/]/],
]

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      // Ba trang: app (index.html) + trang chủ công khai tĩnh (home.html, chỉ có gấu là React) + bản mẫu giao diện giáo viên mới
      // (teacher-new.html, nhúng iframe ở /preview/teacher để CSS hai bên không lẫn nhau)
      input: { main: 'index.html', home: 'home.html', teacherNew: 'teacher-new.html' },
      output: {
        manualChunks(id) {
          for (const [name, re] of VENDORS) if (re.test(id)) return name
        },
      },
    },
  },
})

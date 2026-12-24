import { NEEDS_SUPPORT_THRESHOLD } from '../../lib/teacherData'

export interface ChatbotRule {
  id: string
  keywords: string[]
  question: string
  answer: string
  actionLabel?: string
  actionTab?: string // Tab ID để chuyển trang trực tiếp
}

// Danh sách 15 luật câu hỏi & câu trả lời chuẩn sư phạm (AL-10)
// Chuẩn bị để sau chuyển sang lib/help theo schema
export const CHATBOT_RULES: ChatbotRule[] = [
  {
    id: 'rule-assign',
    keywords: ['giao bài', 'giao de', 'giao bai tap', 'tao bai tap'],
    question: 'Giao bài tập hoặc đề thi cho lớp thế nào?',
    answer:
      'Thầy/Cô vào mục "Giao bài & Trộn đề" hoặc "Kho tài liệu". Tại đây Thầy/Cô có thể chọn bài từ cây chủ đề, chọn lớp nhận bài, hẹn giờ mở đề (openAt) và bấm "Giao bài".',
    actionLabel: 'Đến trang Giao bài & Trộn đề',
    actionTab: 'exam-builder',
  },
  {
    id: 'rule-invite-code',
    keywords: ['mã mời', 'ma moi', 'link mời', 'qr', 'vao lop'],
    question: 'Mã mời lớp học và mã QR ở đâu?',
    answer:
      'Trong Lớp & Học sinh, chọn lớp rồi bấm “Mời bằng link hoặc mã”. Học sinh dùng link hoặc nhập mã để tham gia lớp.',
    actionLabel: 'Đến trang Lớp & Học sinh',
    actionTab: 'students',
  },
  {
    id: 'rule-shared-library',
    keywords: ['kho chung', 'kho của tôi', 'kho chung la gi', 'ban quyen'],
    question: 'Kho chung và Kho của tôi khác nhau thế nào?',
    answer:
      'Quản trị viên quản lý Kho chung. Kho của tôi chứa học liệu riêng của Thầy/Cô. Mở tài liệu trong Kho để xem nội dung tóm tắt và các thao tác hiện có.',
    actionLabel: 'Mở Kho tài liệu',
    actionTab: 'library',
  },
  {
    id: 'rule-lock-options',
    keywords: ['cả a và b', 'khóa đảo', 'khoa dao', 'tron de', 'dao dap an'],
    question: 'Trộn đề thế nào để không bị xáo trộn câu có "Cả A và B"?',
    answer:
      'Trong trang "Giao bài & Trộn đề", mỗi câu hỏi trắc nghiệm đều có nút toggle "Khóa đảo A-D". Khi bật nút này, thứ tự 4 đáp án A-B-C-D của câu đó sẽ được giữ nguyên ở mọi mã đề.',
    actionLabel: 'Đến trang Trộn đề',
    actionTab: 'exam-builder',
  },
  {
    id: 'rule-handwriting',
    keywords: ['chấm tự luận', 'ảnh bài làm', 'viết tay', 'phóng to', 'zoom'],
    question: 'Cách chấm bài tự luận có ảnh chụp viết tay?',
    answer:
      'Tại phòng "Chấm bài", với câu hỏi tự luận, hệ thống hiển thị ảnh thumbnail bài làm của học sinh. Thầy/Cô bấm vào ảnh để phóng to (Lightbox Zoom), xem nét chữ chi tiết và nhập điểm trực tiếp.',
    actionLabel: 'Mở phòng Chấm bài',
    actionTab: 'grading',
  },
  {
    id: 'rule-retry',
    keywords: ['làm lại', 'lam lai', 'cho làm lại', 'cấp lượt'],
    question: 'Làm sao để cho học sinh làm lại bài?',
    answer:
      'Trong màn hình chi tiết bài nộp (phòng Chấm bài), Thầy/Cô bấm nút "Cho làm lại" ở góc trên. Thầy/Cô có thể chọn số lượt cấp thêm (1, 2 lượt) kèm lời dặn dò dặn học sinh ôn kỹ.',
    actionLabel: 'Đến phòng Chấm bài',
    actionTab: 'grading',
  },
  {
    id: 'rule-versions',
    keywords: ['phiên bản', 'phien ban', 'bản mới', 'ban 2', 'nang cap'],
    question: 'Phiên bản bài tập hoạt động thế nào? Cập nhật có mất điểm cũ không?',
    answer:
      'Hệ thống bảo lưu nguyên vẹn: Khi Kho chung có Bản mới (v2), Thầy/Cô có thể vào tab "Phiên bản bài" để chọn. Nếu bấm "Cập nhật", học sinh chưa làm sẽ nhận đề mới; học sinh đã làm trước đây vẫn giữ nguyên bài làm và điểm số theo bản cũ.',
    actionLabel: 'Xem Quản lý phiên bản',
    actionTab: 'versions',
  },
  {
    id: 'rule-weak-students',
    keywords: ['kèm riêng', 'học sinh yếu', 'điểm giảm', 'hoc sinh yeu'],
    question: 'Xem danh sách học sinh cần kèm riêng ở đâu?',
    answer:
      `Trang chủ liệt kê học sinh có điểm trung bình dưới ${NEEDS_SUPPORT_THRESHOLD} ở mục “Cần kèm”. Lớp & Học sinh hiện số em cần kèm theo bộ lọc đang chọn.`,
    actionLabel: 'Xem Hồ sơ học sinh',
    actionTab: 'students',
  },
  {
    id: 'rule-weight',
    keywords: ['hệ số', 'trong so', 'he so', 'đổi hệ số', 'sổ điểm'],
    question: 'Cách đổi hệ số điểm (HS 1, HS 2, HS 3) trong Sổ điểm?',
    answer:
      'Trong "Sổ điểm" (tab Sổ điểm ma trận), Thầy/Cô chỉ cần bấm trực tiếp vào badge "HS 1" trên tiêu đề cột bài tập. Hệ thống sẽ tự động chuyển HS 1 › HS 2 › HS 3 và tính lại Điểm TB tích lũy ngay tức thì.',
    actionLabel: 'Mở Sổ điểm lớp',
    actionTab: 'students',
  },
  {
    id: 'rule-parent-report',
    keywords: ['phiếu điểm', 'báo điểm', 'phụ huynh', 'zalo', 'in phiếu'],
    question: 'Xuất phiếu báo điểm gửi Zalo phụ huynh ở đâu?',
    answer:
      'Trong hồ sơ từng học sinh hoặc cột cuối Sổ điểm, Thầy/Cô bấm "In phiếu" / "Xuất phiếu gửi phụ huynh". Hệ thống xuất ảnh PNG độ nét cao kèm điểm số, nhận xét và danh hiệu tự động.',
    actionLabel: 'Đến Sổ điểm & Hồ sơ',
    actionTab: 'students',
  },
  {
    id: 'rule-schedule-conflict',
    keywords: ['trùng giờ', 'trùng lịch', 'lich day', 'xung đột'],
    question: 'Lịch dạy báo trùng giờ thì xử lý thế nào?',
    answer:
      'Khi 2 ca dạy trong cùng ngày có khung giờ đè lên nhau, thẻ ca dạy sẽ sáng viền đỏ kèm dòng cảnh báo "Trùng X phút với Lớp Y". Thầy/Cô bấm vào thẻ để đổi giờ hoặc đổi phòng học.',
    actionLabel: 'Mở Lịch dạy',
    actionTab: 'schedule',
  },
  {
    id: 'rule-tracking',
    keywords: ['ai chưa nộp', 'nhắc nộp', 'chưa nộp bài'],
    question: 'Xem ai chưa nộp bài ở đâu?',
    answer: 'Mở “Ai chưa nộp” trên thẻ hạn nộp của bài ở Trang chủ hoặc từ Sổ điểm. Nút Nhắc nộp đang phát triển và chưa gửi được thông báo.',
    actionLabel: 'Mở Trang chủ',
    actionTab: 'overview',
  },
  {
    id: 'rule-announcements',
    keywords: ['thông báo', 'bảng tin', 'dặn dò'],
    question: 'Cách đăng thông báo dặn dò cho từng nhóm lớp?',
    answer:
      'Vào mục "Bảng tin", Thầy/Cô nhập tiêu đề, nội dung hỗ trợ Markdown, chọn nhóm lớp nhận tin (group_id), đính kèm tệp PDF/ảnh nếu có và bấm "Đăng tin & Gửi chuông". Học sinh sẽ nhận chuông ngay trên điện thoại.',
    actionLabel: 'Đến Bảng tin lớp',
    actionTab: 'community',
  },
  {
    id: 'rule-multi-teacher',
    keywords: ['nhiều giáo viên', 'thầy cô khác', 'cùng dạy', 'độc lập'],
    question: 'Một học sinh học nhiều giáo viên thì điểm số có bị lẫn không?',
    answer:
      'Hoàn toàn không. Study with Duy Anh áp dụng nguyên tắc độc lập sư phạm: Mỗi giáo viên chỉ quản lý nhóm lớp, bài tập và điểm số riêng của mình. Thầy/Cô chỉ thấy tên đồng nghiệp cùng dạy trong mục Hồ sơ để tiện phối hợp.',
    actionLabel: 'Xem Hồ sơ học sinh',
    actionTab: 'students',
  },
  {
    id: 'rule-json-import',
    keywords: ['nhập json', 'file json', 'import json'],
    question: 'Nhập đề thi hoặc bài giảng từ file JSON như thế nào?',
    answer:
      'Trong mục "Kho tài liệu", Thầy/Cô bấm nút "Nhập bài từ file". Dán mã cấu trúc đề thi vào ô và bấm "Xem trước & Nhập". Hệ thống sẽ tự động cập nhật bản mới nếu trùng mã hoặc tạo bài mới vào kho.',
    actionLabel: 'Mở Kho tài liệu',
    actionTab: 'library',
  },
  {
    id: 'rule-shortcuts',
    keywords: ['phím tắt', 'phim tat', 'chấm nhanh', 'enter'],
    question: 'Các phím tắt tăng tốc độ chấm bài và thao tác?',
    answer:
      'Trong phòng chấm: Bấm Enter để lưu điểm và tự động chuyển sang em tiếp theo; bấm ← / → để chuyển bài; bấm Ctrl + K ở bất kỳ đâu để tìm kiếm nhanh học sinh hoặc tài liệu toàn trường.',
    actionLabel: 'Đến phòng Chấm bài',
    actionTab: 'grading',
  },
]

// Hàm tìm câu trả lời theo từ khóa thông minh
export function findChatbotReply(query: string): ChatbotRule {
  const clean = query.trim().toLowerCase()

  for (const rule of CHATBOT_RULES) {
    if (rule.keywords.some((kw) => clean.includes(kw))) {
      return rule
    }
  }

  // Mặc định nếu không trùng từ khóa
  return {
    id: 'default-fallback',
    keywords: [],
    question: query,
    answer:
      'Thầy/Cô có thể tra cứu nhanh các câu hỏi thường gặp bên dưới hoặc vào mục Hỏi đáp trên thanh công cụ để xem cẩm nang thao tác đầy đủ.',
    actionLabel: 'Xem Cẩm nang giáo viên',
    actionTab: 'overview',
  }
}

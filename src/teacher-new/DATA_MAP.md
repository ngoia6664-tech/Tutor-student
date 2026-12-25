# DATA_MAP — trường giao diện mẫu → dữ liệu thật

Cổng duy nhất: `src/lib/teacherData` (`index.ts` giao diện + cờ, `mock.ts`, `supabase.ts` truy vấn, `map.ts` / `grading.ts` / `assigning.ts` xử lý thuần, `access.ts` luật vào / máy yếu).
Bật qua `/teacher-new.html?data=real`, `/preview/teacher?data=real` hoặc chọn “Dữ liệu thật” trong preview. Preview ghi lựa chọn vào URL hiện tại và chuyển cờ xuống iframe. URL thiếu cờ hoặc cờ khác `real` dùng dữ liệu mẫu, bỏ qua localStorage cũ. Chế độ chỉ theo URL hiện tại, không lưu theo phiên đăng nhập hay tài khoản. Cổng kiểm URL gốc HTTPS của project THỬ hoặc app thật (`isAppProject`) trước khi import adapter thật. Khi mất phiên hoặc đổi tài khoản, khung dỡ mọi dữ liệu cũ, bỏ kết quả đang chờ của phiên trước và kiểm lại quyền giáo viên/admin. Không có phiên hợp lệ thì chuyển về `/login` ở cửa sổ trên cùng.
Đọc dữ liệu thật, lưu chấm (C3-2) và giao học liệu trong Kho tài liệu (C3-3). RLS lọc mọi dòng (`teaches()`, `teacher_reads_*`, kho). Trường chưa có nguồn hiển thị "—" hoặc khóa 🔒 "Đang phát triển" (`components/DataMode.tsx`).
Cột "Có": ✅ có cột / tính được · 🔒 chưa có (khóa) · ⚠ suy ra (ghi cách).
Cột "Chặng 4": việc trong lộ trình sẽ thêm bảng / cột cho trường đang khóa (`data/roadmap.json`): **S4-1** Lịch dạy + Bảng tin · **S4-2** Trộn đề + hẹn giờ mở đề · **S4-3** Hệ số điểm, phụ huynh, mẫu lời phê, xuất Excel + phiếu báo điểm · **S4-4** tự đăng ký. "C3-x" = làm ở Chặng 3 (không cần cột mới). "chưa xếp" = cần Anh / đầu não xếp chặng.

## Trang chủ (`OverviewPage`, `OverviewData`)
| Trường | Nguồn thật | Có | Chặng 4 |
|---|---|---|---|
| Hôm nay | ngày máy (`todayLabel`) | ✅ | |
| Lớp dạy hôm nay, thẻ Lịch dạy, chân thẻ | chưa có bảng lịch dạy (`slotsToday = null`) | 🔒 | S4-1 |
| Chờ chấm (Trang chủ, trợ lý, Lớp & Học sinh) | cùng số lượt nộp `status='done'` có `grade_access.canGrade` (C3-6) | ✅ | |
| Báo lỗi đề (số + danh sách) | `question_reports` status `open`, `exercises!inner` như `countOpenReports`. Chuông và Trang chủ dùng chung một kết quả, tên người báo từ danh sách học sinh | ✅ | |
| Góp ý trong chuông | `feedback`, tối đa 5 dòng mới nhất đọc được | ✅ | |
| Kho chung có bản mới | RPC `my_version_updates` + `assignments/lessons.change_note` của bản hiện hành | ✅ | |
| Bản đang dùng | RPC cho biết có học sinh dùng bản cũ. Hiện “Có học sinh vẫn dùng bản cũ” | ✅ | |
| Học kỳ | chưa có nguồn cho nhãn học kỳ của khung mới, ẩn ở chế độ thật | 🔒 | chưa xếp |
| Chân thẻ Việc cần xử lý | ba số đếm Chờ chấm, Báo lỗi, Bản mới. “Đã hoàn tất” khi cả ba tải thành công và bằng 0 | ✅ | |
| Cần kèm | TB dưới 5, cùng `needsSupport` với danh sách học sinh và trợ lý. TB = điểm đã chấm trên các lượt đọc được. Ngưỡng 5 giữ theo Lớp & Học sinh trước C3-7 | ✅ | |
| Cập nhật lúc / Làm mới | Giờ máy khi tải xong Trang chủ, giữ tab hiện tại khi nạp lại dữ liệu. Khung vào Trang chủ lần đầu | ✅ | |
| Tiến độ nộp & hạn nộp | bài mình giao trực tiếp hoặc qua khóa mình giao + `assignments.due_date` (hạn 7 ngày trước → 3 ngày tới), lớp = nhóm của em nhận bài, 3 bài đầu (quá hạn trước) | ✅ | |
| Nút xử lý việc | Chấm bài mở trang đã nối. Nếu hàng chấm lỗi, nút chính có link `/teacher/assignments`. Báo lỗi và xử lý phiên bản ghi “Đang phát triển” rồi mở `/teacher/reports` và `/teacher/versions` ở cửa sổ trên cùng | ✅ | |
| Nút Giao bài nhanh | thao tác ghi chưa nối tại Trang chủ | 🔒 | chưa xếp |

Lỗi báo lỗi, bản mới, góp ý và các trang tải thất bại có “Không tải được · Thử lại”. Ba khối công việc dùng `null` khi lỗi, khác với truy vấn thành công cho số 0 hoặc danh sách rỗng. Nút thử lại nạp dữ liệu mới và giữ tab đang mở.

K08/C3-6: **Chờ chấm** là công việc mình có quyền chấm, không giới hạn theo hạn nộp. **Tiến độ nộp** giữ phạm vi các bài mình giao trực tiếp hoặc qua khóa (`myAssignmentRows`), cửa sổ hạn và tối đa 3 bài như trước. **Kết quả học tập và Sổ điểm** còn hiển thị kết quả Kho chung RLS cho đọc của học sinh mình dạy; lượt không được chấm ghi tên người giao nếu có.

## Danh sách học sinh của bài — C3-7 và EXAM-UI-6

- `assignmentTracking(id)` gọi `exam_roster`, rồi ghép theo ID học sinh với các lượt giao từ cổng Sổ điểm/Tổng quan. Bước đọc sau RPC lấy điểm và trạng thái mới nếu máy chủ vừa chốt bài. Tên và lớp theo hồ sơ trong phạm vi đang dạy. Bộ lọc dùng ID nhóm và trạng thái. Các mốc giờ hiển thị theo giờ trên thiết bị.
- Trạng thái Kiểm tra chung, giờ bắt đầu, giờ nộp, hạn từng em và số lần gia hạn lấy từ `exam_roster`. Số lượt đã nộp lấy từ `assignment_recipients.attempt_no`. Lượt mới đang làm hoặc đang chờ bắt đầu bằng số lượt đã nộp cộng một. Lượt chưa bắt đầu sau ít nhất một bài nộp hiện “Được mở lại”. Bài thường tiếp tục xét quá hạn theo `assignments.due_date`.
- Điểm chính thức hiện khi `checked`, kể cả 0. Tên người giao và quyền chấm lấy từ `grade_access`. Nguồn qua khóa lấy từ `from_course`.
- Mở từ Kho tài liệu, Chấm bài, Trang chủ hoặc Sổ điểm. Trang chủ lọc sẵn lượt mình giao, Sổ điểm lọc sẵn lớp, cả hai đều cho đổi bộ lọc. Nút Nhắc nộp hiện demo và bị khóa.
- Gia hạn gửi số phút và lý do qua `exam_extend`. Máy chủ quyết định hạn mới, chốt lượt hết giờ và từ chối sau công bố. Bài đã chốt cần “Cho nộp lại” nếu em phải làm tiếp. Khi mất kết nối lúc xác nhận Gia hạn, kiểm tra lại hạn của em trước khi xác nhận lần nữa.
- Lịch Kiểm tra chung đọc `assignments.opens_at` và `exam_settings`. Người có quyền sửa đặt hoặc sửa giờ công bố qua `set_exam_schedule`, giữ mốc mở và đóng. “Giờ đã đặt” là cấu hình. Máy chủ quyết định giờ công bố thực tế theo họ đề, gia hạn và trạng thái công bố, hiển thị cờ `exam_answers_open`.

## Lớp & Học sinh (`StudentsPage`, `Roster`)
| Trường mẫu | Nguồn thật | Có | Chặng 4 |
|---|---|---|---|
| `ClassGroup.id/name/note/inviteCode` | `student_groups` (id, name, note, join_code), lọc `teacher_id = mình` | ✅ | |
| `studentCount / avgScore / pendingCount / overdueCount / completionRate` | từ học sinh trong nhóm: `pendingCount` chỉ lượt có quyền chấm, các chỉ số kết quả dùng lượt đọc được | ✅ (TB rỗng = NaN) | |
| `ClassGroup.schedule` | chưa có cột `student_groups.schedule` | 🔒 | S4-1 |
| `ClassGroup.grade` | không có cột (để trống) | 🔒 | chưa xếp |
| `Student.id/name` | `profiles.id/full_name` qua `teacher_students` (như `fetchStudents`) | ✅ | |
| `groupId`, `className`, `groups` | Đếm, chọn, lọc và mã mời theo `teacher_students.group_id` / `student_groups.id`. Tên nhóm chỉ hiển thị | ✅ | |
| `grade` (Khối) | `profiles.grade` | ✅ | |
| `joined` | `teacher_students.joined_at` | ✅ | |
| `average` | TB điểm đã chấm `assignment_recipients.score` (status `checked`) trên lượt đọc được | ✅ | |
| `completion` | (đã nộp + đã chấm) / số bài đọc được | ✅ | |
| `streak` | `student_streaks.current_streak` (giáo viên chỉ xem) | ✅ | |
| `assignments` (Kết quả học tập) | `assignment_recipients` trên học sinh mình dạy và bài RLS cho đọc + `assignments(title,type,is_exam,due_date)` + `chapters.subject`; trạng thái `recState` | ✅ | |
| `active` (Tích cực) | chưa có tiêu chí, ẩn chấm hoạt động | 🔒 | chưa xếp |
| Cần kèm | học sinh có điểm trung bình dưới 5 trong danh sách đã lọc | ✅ | |
| `deltaMonth`, `progress30/7` (đồ thị) | chưa tính (có thể gom điểm theo `submitted_at`) | 🔒 | chưa xếp |
| `comment/commentDate` (Nhận xét) | cần bảng `teacher_student_notes` (theo giáo viên) | 🔒 | chưa xếp (gần S4-3) |
| `activities` | chưa nối | 🔒 | C3 |
| `badges` (tự xét) | suy từ average / completion; NaN → "Chưa có điểm" / "Chưa có bài" | ✅ | |
| `parent/phone` | chưa có cột (riêng tư, chờ Anh quyết) | 🔒 | S4-3 |
| `otherTeachers` | RLS `teacher_students` chỉ trả dòng của mình | 🔒 | chưa xếp |
| `studyingTopic` | `profiles.study_chapter_id`, chỉ xem | ✅ | |
| Sổ điểm theo nhóm | `gradebook(groupId)`, ma trận theo ID bài và ID học sinh | ✅ đọc | |
| Link mời | `${origin}/join/<mã>` (route thật); mã QR thật chưa vẽ | ✅ / 🔒 | C3 (thư viện `qrcode` có sẵn) |
| Tạo lớp, Thêm học sinh, Đổi mã, Bỏ khỏi nhóm, Thôi dạy, Sửa liên hệ, Nhận xét | thao tác ghi | 🔒 | C3 |
| Xuất phiếu phụ huynh | chưa có | 🔒 | S4-3 |

## Kho tài liệu (`LibraryPage`, `LibraryData`)
| Trường mẫu | Nguồn thật | Có | Chặng 4 |
|---|---|---|---|
| `Course` | `courses` (`fetchCourses`); `owner_id` null = Kho chung | ✅ | |
| Khóa giả "Chương ngoài khóa" (+ "· Kho chung") | gom `chapters.course_id is null` theo kho; không tính vào số khóa | ⚠ | |
| `Chapter.section` (Chương) / `title` (Chủ đề) | `chapters.section` (`sectionText`) / `chapters.title` (`fetchChapters`) | ✅ | |
| Chủ đề được khóa riêng trỏ tới | `course_chapters` (như `withLinked`). Học liệu đếm/lọc theo tập ID chủ đề tại nút cây, gồm liên kết | ✅ | |
| `LibraryMaterial` | `lessons` + `assignments` bản hiện hành (`superseded_at is null`) | ✅ | |
| `type` | bài giảng; `is_exam` → Đề thi thử; `classwork` → Kiểm tra; `homework` → Tự luyện | ⚠ (nhãn suy từ cột) | |
| `source` | `owner_id` null → Kho chung, có chủ → Bài tự soạn | ✅ | |
| `questionCount` | `exercises(count)`, thiếu aggregate hiện “—” | ✅ | |
| Ngày tạo (trường mẫu `updatedAt`) | `created_at` | ✅ | |
| Ẩn với học sinh | cờ `hidden` của bài giảng/bài tập | ✅ | |
| `summary` | ngăn xem nhanh hiện 160 ký tự đầu bài giảng, tiêu đề, loại và quy mô. “Xem ở app cũ” mở đúng ID học liệu ngoài iframe | ✅ | |
| `version`, `hasOlderRecipients` | `version`; bản hiện hành có ID trong `my_version_updates.current_id` ghi “Có học sinh vẫn dùng bản cũ” | ✅ | |
| Thời lượng bài giảng ("24 phút") | không có cột | 🔒 (hiện "—") | chưa xếp |
| Tạo bài, Nhập JSON, Sao chép, Sửa, Xóa | thao tác ghi | 🔒 | C3 |

## Giao bài và giao khóa trong Kho tài liệu — C3-3

Hai chế độ dùng chung `AssignLibraryDialog`, chọn cả lớp hoặc từng học sinh cho khóa, bài giảng và bài tập. Giao khóa và bài giảng gọi `addRecipients` → RPC `assign_items`, rồi đọc lại bằng `fetchRecipients` để xác nhận. Giao bài tập dùng kết quả từ `assign_items_result`. Giao thêm giữ các học sinh đã nhận. Dữ liệu mẫu lưu trong bộ nhớ của cổng.

| Trường | Nguồn thật | Có |
|---|---|---|
| Lớp / học sinh | `student_groups` / `teacher_students.group_id` + `profiles` của giáo viên; dùng mã nhóm và kiểm lại thành viên khi bấm giao | ✅ |
| Người nhận hiện tại | `fetchRecipients` đọc `lesson_recipients`, `assignment_recipients`, `course_recipients`; phần do chính mình giao trực tiếp | ✅ |
| Giao bài / giao khóa | RPC `assign_items_result` cho bài tập, `assign_items` cho bài giảng và khóa. Trigger tạo các bài đang mở trong khóa (`from_course=true`, `quiet=true`) | ✅ |
| Hạn nộp · thời lượng | `assignments.due_date` (ngày, trống là không hạn) và `time_limit_minutes` (chỉ đề thi, từ 1 đến 600 hoặc trống); áp dụng cho tất cả học sinh nhận bài. Giáo viên chỉ sửa bài đang dùng do mình sở hữu | ✅ |
| Giờ mở đề, lời dặn riêng, lộ trình theo tuần, hệ số điểm | Chưa có nguồn lưu phù hợp; giờ mở, lời dặn và lộ trình hiện khóa | 🔒 |

`myAssignmentRows` giữ phạm vi Tiến độ nộp. Quyền chấm do CSDL xác định qua `grade_access`, không suy từ những cấu hình khóa mà phiên giáo viên tình cờ đọc được. Khóa nguồn suy từ chủ đề gốc hoặc liên kết ở bản đang dùng của họ bài; dòng tự sinh không ghi mã khóa.

### Bỏ giao bài tập / khóa — C3-5

- `unassignPreview` và `unassignRecipients` chỉ ở adapter thật cho giáo viên, project THỬ; UI và cổng mặc định khóa, chỉ mở khi cấu hình `VITE_C3_5_UNASSIGN=1`. Mock không tải client và không có thao tác này. Không bật trước khi kiểm xong lỗi mất dữ liệu ở `REPORT_C3-5.md`.
- Xem trước lấy phần giáo viên giao trực tiếp, `status`, `started_at`, `submitted_at` và dấu hiệu điểm/ảnh. Với khóa, lấy chủ đề gốc và liên kết, đọc các lượt bài tập theo `source_id` kể cả khi học sinh dùng bản cũ. RLS nháp chỉ cho học sinh đọc nháp của mình; không đoán rằng `todo` là chưa có nháp.
- Sau xác nhận, cổng đọc lại phần của mình, bỏ qua lượt có dấu vết dữ liệu bất thường rồi gọi `setRecipients` → `assign_items(false)`. Cổng đọc lại trong cùng phạm vi và phiên giáo viên; lỗi đọc sau ghi không hiện số thành công. Với khóa, số mất quyền vào khóa và số lượt bài tập còn lại là hai số khác nhau, có thể gồm cùng một học sinh.

## Chấm bài (`GradingPage`, `GradingSubmission`) — C3-2, ĐỌC + GHI
Hàm: `gradingQueue()`, `gradingDetail(id)`, `saveGrade(id, score, feedback)` (`supabase.ts`); đổi kiểu `grading.ts` (test `tests/teacherGrading.test.js`, quyền ghi `tests/teacherGradingRls.test.js`).
Mã bài nộp `"<assignment_id>:<student_id>"` chỉ là địa chỉ: RLS `assignment_recipients_teacher_all` (`teaches(student)` và đọc được bài) quyết ai ghi được.
| Trường mẫu | Nguồn thật | Có | Chặng 4 |
|---|---|---|---|
| Hàng đợi (Cần chấm / Đã chấm) | `assignment_recipients` status `done` / `checked`, chỉ `grade_access.canGrade`, mới nộp trước | ✅ | |
| `studentName`, `className` | `profiles.full_name`; nhóm của em (`teacher_students` → `student_groups`) | ✅ | |
| `examTitle`, `kind`, `isThpt` | `assignments.title`, `assignmentKind`, `is_exam` | ✅ / ⚠ (nhãn loại) | |
| `submittedAt`, `durationMinutes` | `submitted_at`; `submitted_at − started_at` (như `minutesUsed`), thiếu → "—" | ✅ | |
| `attemptNumber` | `attempt_no` | ✅ | |
| `isOldVersion`, `retriesLeft` | chưa nối (ẩn) | 🔒 | C3 |
| `questions` (đề, câu trả lời, đáp án) | `fetchAssignmentFull` (tải khi mở bài, nhớ theo bài): `exercises` + `answer_keys` + `submission_answers` | ✅ | |
| Điểm máy chấm từng câu | đề thi: `submission_answers.points` (thang THPT); bài thường: câu máy chấm = 10 / số câu máy chấm nếu đúng; tự luận 0/0 | ⚠ (luật app cũ) | |
| Ô sửa điểm TỪNG CÂU | DB không có cột điểm từng câu của giáo viên → ô bị khóa, giáo viên nhập Tổng điểm | 🔒 | chưa xếp (cần cột) |
| Tổng điểm (thang 10) + "Dùng điểm máy chấm" | GHI `assignment_recipients.score`; gợi ý như GradeCard (THPT / đúng ÷ máy chấm × 10, làm tròn 0,25) | ✅ | |
| Nhận xét | GHI `assignment_recipients.feedback` | ✅ | |
| Lời phê từng câu (`teacherNote`) | ĐỌC `answer_comments`; GHI cùng `saveGrade` (`notes`) (Kiểm tra chung chỉ đọc) | ✅ đọc / ✅ ghi | C3 |
| Ảnh bài làm nộp kèm | `loadSubmissionImages(submission_path)` (link tạm 1 giờ), hiện đầu danh sách câu | ✅ | |
| Huy hiệu (Xuất sắc / Đạt / Cần rèn) | chưa có chỗ lưu (mẫu nhét "[..]" vào nhận xét: chế độ thật không làm) | 🔒 | chưa xếp |
| Câu nhận xét mẫu đã lưu của giáo viên | chỉ trong bộ nhớ trang (mất khi tải lại) | ⚠ | S4-3 (mẫu lời phê) |
| Cho nộp lại | Danh sách học sinh và Chấm bài dùng `exam_save_grade` với `action=reopen` và lượt đã xem. Máy chủ mở lại lượt, xóa điểm, gỡ liên kết ảnh của bài nộp và cất nhận xét chung của Kiểm tra chung tới giờ công bố | ✅ | |
| Xuất phiếu PDF | chưa có | 🔒 | S4-3 |

## Sổ điểm (`GradebookPage`, `Gradebook`) — C3-4, chỉ đọc

| Trường | Nguồn thật | Hiển thị |
|---|---|---|
| Nhóm, học sinh | `student_groups`, `teacher_students.group_id`, `profiles`; nhóm chọn theo ID | Giáo viên hoặc admin trong phạm vi danh sách mình dạy. Admin thử không dạy có danh sách rỗng. Học sinh bị chặn ở cổng. |
| Cột bài | ID bài có ít nhất một lượt giao hợp lệ trong nhóm, lấy tên/loại/hạn từ `assignments` | Xếp theo hạn mới trước, cùng hạn xếp theo tên rồi ID. Ngày trống hiện “—”. |
| Ô bài | `assignment_recipients.status/score`, `recState` | Chưa nộp, Quá hạn, Chờ chấm. Điểm hữu hạn chỉ lấy khi `checked` (kể cả 0). Không có lượt giao hoặc đã chấm nhưng thiếu điểm hiện “—”, có chú thích riêng. |
| ĐTB | Trung bình cộng toàn bộ điểm chính thức thuộc phạm vi sổ, làm tròn 1 chữ số như `fetchStudentStats` | Thiếu điểm chính thức hiện “—”. ĐTB giữ nguyên khi chuyển trang cột. |
| Nhập điểm, thêm cột, xuất CSV/Excel, in phiếu, hệ số, tiêu chí Đánh giá | C3-4 chỉ đọc. Hệ số chưa có cột, tiêu chí đánh giá chưa chốt | Đang phát triển |

Cổng tái dùng `rosterRows()`, đọc theo lô 500 dòng với thứ tự ổn định, rồi lọc chính xác ID nhóm và dựng các ô có lượt giao. Mỗi lần mở nhóm đọc lại danh sách của giáo viên. Ma trận máy tính hiển thị tối đa 12 cột bài mỗi trang và giữ mọi hàng của nhóm. Màn nhỏ xem theo bài hoặc theo học sinh. Học sinh chưa xếp nhóm vẫn ở Danh sách & Hồ sơ.

Bài Kho chung chỉ do B giao cho học sinh học cả A và B chỉ đóng góp điểm chính thức vào sổ B. Nếu A cũng giao cùng bài cho học sinh khác trong nhóm thì cột có thể hiện trong sổ của A, ô của học sinh chưa được A giao vẫn là “—”. Quyết định quyền chấm bài Kho chung do người khác giao nằm ngoài thay đổi chỉ đọc này.

## Trang chưa nối (chế độ thật khóa cả trang)
Giao bài & Trộn đề (mục thanh bên, trộn đề S4-2), Báo lỗi đề, Phiên bản bài, Lịch dạy (S4-1), Bảng tin (S4-1), khu Quản trị.

## Kiểm "không số giả"
`tests/teacherData.test.js` (toRoster / homeworkProgress / toLibrary: trường chưa có = NaN / rỗng), `tests/teacherGrading.test.js` (chưa tải = NaN, không câu máy chấm → không gợi ý) và `tests/teacherDataRls.test.js` ("chế độ thật không trả số giả" trên dữ liệu THỬ); ảnh các trang `data=real` không có chữ "NaN".

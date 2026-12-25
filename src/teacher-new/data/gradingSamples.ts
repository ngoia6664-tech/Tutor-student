// Bài nộp mẫu nhiều môn cho màn Chấm bài: đủ 5 loại câu, đề có Phần I/II/III, bài máy tự chấm.
import type { GradingQuestionItem, GradingSubmission } from './mockData'

type Q = Omit<GradingQuestionItem, 'no' | 'teacherNote'>
const numbered = (questions: Q[]): GradingQuestionItem[] => questions.map((q, i) => ({ ...q, no: i + 1, teacherNote: '' }))
const tex = String.raw

// So với lần chính thức của em: chỉ đổi câu trả lời, kết quả
const math = (first: Partial<Q>, fill: Partial<Q>): GradingQuestionItem[] => numbered([
  {
    type: 'Trắc nghiệm', prompt: tex`Phương trình $x^2 - 5x + 6 = 0$ có hai nghiệm $x_1, x_2$. Giá trị của $x_1^2 + x_2^2$ là`,
    options: ['A. $25$', 'B. $13$', 'C. $19$', 'D. $37$'], studentAnswer: 'B', correctAnswer: 'B', maxScore: 2, score: 2, isCorrect: true, result: 'correct',
    methodMd: tex`Theo định lý Vi-ét: $x_1 + x_2 = 5$, $x_1x_2 = 6$.

$$x_1^2 + x_2^2 = (x_1 + x_2)^2 - 2x_1x_2 = 25 - 12 = 13$$`, ...first,
  },
  {
    type: 'Đúng / Sai', prompt: tex`Cho hàm số $y = x^2 - 4x + 3$. Xét tính đúng sai của các phát biểu sau.`,
    studentAnswer: 'a) Đúng · b) Đúng · c) Đúng · d) Sai', correctAnswer: 'a) Đúng · b) Sai · c) Đúng · d) Sai', maxScore: 2, score: 1.5, isCorrect: false, result: 'partial',
    items: [
      { id: 'a', text: tex`Đồ thị cắt trục tung tại điểm $(0; 3)$.`, student: 'Đúng', correct: 'Đúng', isCorrect: true },
      { id: 'b', text: tex`Hàm số đồng biến trên $(-\infty; 2)$.`, student: 'Đúng', correct: 'Sai', isCorrect: false },
      { id: 'c', text: tex`Giá trị nhỏ nhất của hàm số là $-1$.`, student: 'Đúng', correct: 'Đúng', isCorrect: true },
      { id: 'd', text: 'Đồ thị không cắt trục hoành.', student: 'Sai', correct: 'Sai', isCorrect: true },
    ],
    methodMd: tex`Bảng biến thiên:

| $x$ | $-\infty$ | $2$ | $+\infty$ |
| --- | :---: | :---: | :---: |
| $y$ | giảm từ $+\infty$ | $-1$ | tăng tới $+\infty$ |

Hàm số **nghịch biến** trên $(-\infty; 2)$ nên ý b sai.`,
  },
  {
    type: 'Trả lời ngắn', prompt: tex`Tìm $m$ để phương trình $x^2 - 6x + m = 0$ có nghiệm kép.`,
    studentAnswer: '(Không trả lời)', correctAnswer: '9', maxScore: 2, score: 0, isCorrect: false, result: 'blank',
    methodMd: tex`Phương trình có nghiệm kép khi $\Delta' = 9 - m = 0$, suy ra $m = 9$.`,
  },
  {
    type: 'Điền khuyết', prompt: tex`Phương trình $x^2 - 7x + 10 = 0$ có tổng hai nghiệm bằng (1), tích bằng (2), nghiệm nhỏ là (3), nghiệm lớn là (4).`,
    studentAnswer: '(1) 7 · (2) 10 · (3) 2 · (4) 4', correctAnswer: '(1) 7 · (2) 10 · (3) 2 · (4) 5', maxScore: 2, score: 1.5, isCorrect: null, result: 'partial',
    items: [
      { id: '1', text: '', student: '7', correct: '7', isCorrect: true },
      { id: '2', text: '', student: '10', correct: '10', isCorrect: true },
      { id: '3', text: '', student: '2', correct: '2', isCorrect: true },
      { id: '4', text: '', student: '4', correct: '5', isCorrect: null },
    ],
    methodMd: '', ...fill,
  },
  {
    type: 'Trắc nghiệm', prompt: 'Diện tích phần tô màu trong hình là',
    options: ['A. $4$', 'B. $6$', 'C. $8$', 'D. $12$'], studentAnswer: 'D', correctAnswer: 'B', maxScore: 2, score: 0, isCorrect: false, result: 'wrong',
    methodMd: tex`Tam giác vuông có hai cạnh góc vuông $4$ và $3$ nên $S = \dfrac{1}{2} \cdot 4 \cdot 3 = 6$.

![Tam giác vuông](/images/panda-logo.webp "Hình minh họa (ảnh mẫu)")`,
  },
])

const english = (answers: [string, boolean][]): GradingQuestionItem[] => numbered([
  ['She ____ to school by bike every day.', ['A. go', 'B. goes', 'C. going', 'D. gone'], 'B', 'Chủ ngữ *she* là ngôi thứ ba số ít, có **every day** nên dùng hiện tại đơn: **goes**.'],
  ['If it rains tomorrow, we ____ at home.', ['A. stay', 'B. stayed', 'C. will stay', 'D. would stay'], 'C', 'Câu điều kiện loại 1: *If + hiện tại đơn*, mệnh đề chính dùng **will + V**.'],
  ['This is the book ____ I told you about.', ['A. who', 'B. which', 'C. where', 'D. whose'], 'B', 'Thay cho vật (*the book*) làm tân ngữ nên dùng **which**.'],
  ['He has lived here ____ 2019.', ['A. for', 'B. in', 'C. since', 'D. at'], 'C', '**Since** đi với mốc thời gian, **for** đi với khoảng thời gian.'],
].map(([prompt, options, key, methodMd], i) => ({
  type: 'Trắc nghiệm', prompt: prompt as string, options: options as string[], studentAnswer: answers[i][0] || '(Không trả lời)', correctAnswer: key as string,
  maxScore: 2.5, score: answers[i][1] ? 2.5 : 0, isCorrect: answers[i][1], result: answers[i][1] ? 'correct' : answers[i][0] ? 'wrong' : 'blank', methodMd: methodMd as string,
})))

const PARTS = {
  I: { roman: 'I', title: 'Trắc nghiệm nhiều lựa chọn' },
  II: { roman: 'II', title: 'Trắc nghiệm đúng sai' },
  III: { roman: 'III', title: 'Trả lời ngắn' },
}
const [mcq, trueFalse, short, , figure] = math({}, {})
const paper: GradingQuestionItem[] = ([
  { ...mcq, part: PARTS.I, partNo: 1 },
  { ...figure, part: PARTS.I, partNo: 2 },
  { ...trueFalse, part: PARTS.II, partNo: 1 },
  { ...short, part: PARTS.III, partNo: 1 },
  { ...short, part: PARTS.III, partNo: 2, prompt: tex`Số nghiệm nguyên của bất phương trình $x^2 < 10$ là bao nhiêu?`, studentAnswer: '7', correctAnswer: '7', score: 2, isCorrect: true, result: 'correct',
    methodMd: tex`$x^2 < 10 \Leftrightarrow -\sqrt{10} < x < \sqrt{10}$, có $7$ số nguyên từ $-3$ đến $3$.` },
] satisfies GradingQuestionItem[]).map((q, i) => ({ ...q, no: i + 1 }))

const base = { durationMinutes: 24, feedback: '', attemptNumber: 1, commonExam: false, autoSuggested: NaN } as const
const auto = { ...base, status: 'graded', autoGraded: true, kind: 'Bài tự luyện về nhà' } as const

export const GRADING_SAMPLES: GradingSubmission[] = [
  {
    ...base, id: 'sub9', studentId: 'HS0002', studentName: 'Trần Gia Hân', className: '8A', avatar: 1,
    examId: 'mau-toan', examTitle: 'Toán: Phương trình bậc hai và Vi-ét', kind: 'Bài tự luyện về nhà', submittedAt: '16/01 20:40', status: 'pending', score: null,
    questions: math({}, {}),
  },
  {
    ...base, id: 'sub10', studentId: 'HS0003', studentName: 'Lê Hoàng Nam', className: '8A', avatar: 2,
    examId: 'mau-van', examTitle: 'Ngữ văn: Đọc hiểu văn bản nghị luận', kind: 'Bài tự luyện về nhà', submittedAt: '16/01 19:05', status: 'pending', score: null,
    questions: numbered([
      {
        type: 'Trắc nghiệm', prompt: 'Phương thức biểu đạt chính của đoạn trích là gì?', options: ['A. Tự sự', 'B. Miêu tả', 'C. Nghị luận', 'D. Biểu cảm'],
        studentAnswer: 'A', correctAnswer: 'C', maxScore: 3, score: 0, isCorrect: false, result: 'wrong',
        methodMd: 'Đoạn trích nêu **ý kiến** rồi dùng lý lẽ, dẫn chứng để thuyết phục, nên phương thức chính là nghị luận.',
      },
      {
        type: 'Tự luận', prompt: 'Viết đoạn văn khoảng 150 chữ nêu suy nghĩ của em về ý nghĩa của việc đọc sách.',
        studentAnswer: 'Đọc sách giúp em hiểu thêm về cuộc sống và biết đồng cảm với người khác. Mỗi cuốn sách là một người bạn...',
        correctAnswer: 'Đúng hình thức đoạn văn, nêu được ít nhất hai ý nghĩa, có dẫn chứng.', maxScore: 7, score: 0, isCorrect: null, result: 'review',
        methodMd: '1. **Mở đoạn:** nêu vấn đề.\n2. **Thân đoạn:** mở rộng hiểu biết; bồi dưỡng tâm hồn; dẫn chứng.\n3. **Kết đoạn:** liên hệ bản thân.',
      },
    ]),
  },
  {
    ...auto, id: 'sub11', studentId: 'HS0001', studentName: 'Nguyễn Minh Khang', className: '8A', avatar: 0,
    examId: 'mau-anh', examTitle: 'Tiếng Anh: Ôn thì và mệnh đề quan hệ', submittedAt: '16/01 21:10', score: 7.5,
    questions: english([['B', true], ['C', true], ['A', false], ['C', true]]),
  },
  {
    ...auto, id: 'sub12', studentId: 'HS0002', studentName: 'Trần Gia Hân', className: '8A', avatar: 1,
    examId: 'mau-anh', examTitle: 'Tiếng Anh: Ôn thì và mệnh đề quan hệ', submittedAt: '16/01 18:30', score: 5, reviewedAt: '2026-01-16T14:00:00Z',
    questions: english([['B', true], ['', false], ['A', false], ['C', true]]),
  },
  {
    ...auto, id: 'sub13', studentId: 'HS0003', studentName: 'Lê Hoàng Nam', className: '8A', avatar: 2, reviewCount: 1,
    examId: 'mau-toan', examTitle: 'Toán: Phương trình bậc hai và Vi-ét', submittedAt: '15/01 22:05', score: 3.5,
    questions: math({}, {
      studentAnswer: '(1) bảy · (2) mười · (3) hai · (4) năm', score: 0, result: 'review',
      items: ['7', '10', '2', '5'].map((correct, i) => ({ id: String(i + 1), text: '', student: ['bảy', 'mười', 'hai', 'năm'][i], correct, isCorrect: null })),
    }),
  },
  {
    ...auto, id: 'sub14', studentId: 'HS0007', studentName: 'Bùi Quốc Bảo', className: '12A1', avatar: 3, kind: 'Đề thi thử THPT',
    examId: 'mau-de-toan', examTitle: 'Toán: Đề ôn ba phần số 02', submittedAt: '16/01 17:20', score: 5.5,
    questions: paper,
  },
]

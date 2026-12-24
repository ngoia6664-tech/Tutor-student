import type { LibraryExercise } from './index'

const graph = 'data:image/svg+xml;base64,' + btoa(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 185">
  <path fill="white" d="M0 0h360v185H0z"/>
  <path stroke="#222" stroke-width="2" d="M24 144h310M70 164V20"/>
  <path stroke="#256337" stroke-width="3" d="M30 146L305 29"/>
  <circle cx="70" cy="129" r="4" fill="#256337"/>
  <g fill="#222" font-family="sans-serif" font-size="14"><text x="316" y="160">x</text><text x="53" y="28">y</text>
  <text x="54" y="162">O</text><text x="224" y="53">y = 2x + 1</text></g>
</svg>`)

const wideTable = `| Đại lượng | Lần đo thứ nhất | Lần đo thứ hai | Lần đo thứ ba | Lần đo thứ tư | Lần đo thứ năm | Lần đo thứ sáu | Giá trị dự đoán |
| --- | --- | --- | --- | --- | --- | --- | --- |
| $x$ | $-2$ | $-1$ | $0$ | $1$ | $2$ | $3$ | $4$ |
| $y$ | $-3$ | $-1$ | $1$ | $3$ | $5$ | $7$ | |`

export const sampleLesson = String.raw`_Toán 8 · Hàm số bậc nhất_

<!-- trang -->
## Đọc bảng giá trị

Điền giá trị còn trống của hàm số $y=2x+1$. Ký hiệu trên phiếu: < > & "
Dòng tiếp theo nêu cách kiểm tra: thay $x=4$ vào biểu thức.

${wideTable}

$$
y = \underbrace{\frac{2(x+1)^2 - 2x^2 - 2}{2}}_{\text{rút gọn theo biến }x} + \underbrace{\frac{2(x+2)^2 - 2x^2 - 8}{4}}_{\text{hạng tử thứ hai}} - \underbrace{\frac{2(x+1)^2 - 2x^2 - 2}{2}}_{\text{hai hạng tử giống nhau triệt tiêu}} + 1
$$

![Đồ thị của hàm số bậc nhất](${graph} "Hình 1. Đường thẳng y = 2x + 1")

<!-- trang -->
## Tìm giao điểm với trục tung

Cho $x=0$, ta được $y=1$. Đồ thị đi qua $(0;1)$.

| Giá trị $x$ | Giá trị $y$ |
| --- | --- |
| $0$ | $1$ |
| $1$ | $3$ |

$$
\begin{cases} y=2x+1 \\ x=0 \end{cases}
$$`

export const sampleExam: LibraryExercise[] = [
  {
    id: 'kho-mau-mcq', kind: 'mcq',
    question_md: String.raw`Nhiệt nóng chảy riêng của nước đá là $3{,}34 \cdot 10^5\ \mathrm{J/kg}$. Nhiệt lượng để làm tan $0{,}1\ \mathrm{kg}$ đá ở $0^{\circ}\mathrm{C}$ là bao nhiêu?`,
    options: [
      { label: 'A', text: String.raw`$3{,}34 \cdot 10^4\ \mathrm{J}$.` },
      { label: 'B', text: '33,4 J.\nKiểm tra lại đơn vị.' },
    ],
    correct: 'A', method_md: String.raw`Chọn A vì $Q_{\text{nóng chảy}}=m\lambda$.
Loại B vì sai hệ số.`,
  },
  {
    id: 'kho-mau-tf', kind: 'true_false',
    question_md: `**Đề dẫn.** Bảng dưới đây ghi tọa độ các điểm dùng để hiệu chuẩn cảm biến.\n\n${wideTable}\n\n{{img:0}}`,
    images: [{ src: graph, caption: 'Đường hiệu chuẩn' }],
    options: [{ id: 'a', statement: 'Khi $x=1$ thì $y=3$.' }, { id: 'b', statement: 'Khi $x=4$ thì $y=8$.' }],
    correct: { a: true, b: false }, method_md: 'Thay từng giá trị vào $y=2x+1$.\nVới $x=4$, ta được $y=9$.',
  },
  {
    id: 'kho-mau-short', kind: 'short', question_md: 'Tính nhiệt lượng (kJ) để làm tan 0,5 kg nước đá trong điều kiện ở câu trắc nghiệm.',
    correct: '167', method_md: String.raw`Ta có $Q=167000\ \mathrm{J}=167\ \mathrm{kJ}$.`,
  },
  {
    id: 'kho-mau-blank', kind: 'fill_blank', question_md: 'Điền từ thích hợp. Các ký hiệu trên phiếu là < > & ".',
    options: [{ id: 'a', statement: 'Khi nước đá nóng chảy, nhiệt độ …' }],
    correct: { a: 'không đổi' },
  },
  {
    id: 'kho-mau-essay', kind: 'essay',
    question_md: String.raw`a) Tính độ lớn của $\vec{F}$ nếu $\vec{F}=\vec{F}_1+\vec{F}_2$ và hai lực cùng hướng.
b) Viết phản ứng phân rã của ${'${}^{238}_{92}\\mathrm{U}$'}. Kiểm tra $\widehat{ABC}=60^{\circ}$ và $\vert x\vert$.
c) Giải thích mũi tên trong $\mathrm{2H_2 + O_2 \xrightarrow{t^{\circ}} 2H_2O}$, $\mathrm{SO_4^{2-}}$, $\uparrow$, $\downarrow$, $\rightleftharpoons$.
d) Đọc các ký hiệu 10⁵, H₂O, ×, ·, −, Δ, λ và 25${'\u00a0'}°C.`,
    answer_md: String.raw`a) $\vert\vec{F}\vert=\vert\vec{F}_1\vert+\vert\vec{F}_2\vert$.
b) ${'${}^{238}_{92}\\mathrm{U} \\rightarrow {}^{234}_{90}\\mathrm{Th} + {}^{4}_{2}\\mathrm{He}$'}.`,
    method_md: `Cộng độ lớn khi hai lực cùng hướng. Bảo toàn số khối và điện tích trong phản ứng hạt nhân.\n\n![Hình lời giải](${graph} "Ví dụ cách đọc một đồ thị")`,
  },
]

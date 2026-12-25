// Bóng cành lá đung đưa và lá rơi của trang Đăng nhập (chỉ trang trí). Kiểu dáng: styles/login.css.
// Mỗi cành: thân là nét, lá là mảng.
const BRANCHES = [
  {
    name: 'back',
    viewBox: '0 0 520 340',
    stem: 'M518 6 C434 62 346 116 232 174 C180 200 134 218 96 232',
    leaves: 'M452 50 C416 26 378 30 366 50 C392 62 426 62 452 50ZM402 82 C416 116 402 150 378 154 C368 128 380 98 402 82ZM342 118 C306 94 270 98 256 118 C282 132 316 132 342 118ZM286 146 C296 180 280 212 254 214 C248 186 262 160 286 146ZM226 178 C192 156 156 162 144 182 C170 194 202 192 226 178ZM168 206 C172 236 154 264 130 262 C128 238 144 218 168 206ZM114 226 C84 226 60 242 58 260 C82 258 104 244 114 226Z',
  },
  {
    name: 'front',
    viewBox: '0 0 560 360',
    stem: 'M558 14 C468 48 365 86 240 120 C168 140 112 152 64 162 M542 18 C482 96 426 168 352 246 C318 282 288 308 262 328',
    leaves: 'M474 44 C446 18 408 16 392 34 C414 48 448 52 474 44ZM440 58 C456 88 446 122 422 128 C410 104 420 74 440 58ZM388 74 C360 42 322 36 304 54 C324 72 360 80 388 74ZM352 88 C362 120 344 152 318 156 C312 128 326 102 352 88ZM300 102 C270 68 232 62 214 80 C236 98 272 108 300 102ZM256 116 C262 148 242 178 216 178 C212 152 228 128 256 116ZM206 128 C176 96 138 92 122 110 C144 126 178 134 206 128ZM164 140 C166 168 146 194 122 192 C122 168 138 148 164 140ZM114 152 C84 128 50 130 38 148 C60 158 88 160 114 152ZM74 160 C46 162 22 178 18 194 C42 192 64 178 74 160ZM490 88 C524 94 548 118 542 140 C514 132 496 112 490 88ZM460 124 C426 126 400 144 404 166 C430 162 452 146 460 124ZM428 164 C462 172 482 198 472 220 C446 210 432 188 428 164ZM396 198 C362 196 336 214 338 236 C364 234 386 218 396 198ZM366 232 C394 246 408 274 396 292 C372 280 364 256 366 232ZM332 266 C300 264 276 280 278 302 C302 298 322 284 332 266ZM286 308 C258 316 240 338 244 356 C268 348 282 330 286 308Z',
  },
  {
    name: 'low',
    viewBox: '0 0 260 220',
    stem: 'M4 214 C48 176 92 144 148 112',
    leaves: 'M46 178 C40 144 56 114 78 114 C82 140 68 164 46 178ZM72 158 C104 156 132 172 130 194 C104 192 82 178 72 158ZM104 138 C100 106 118 80 140 82 C142 106 126 128 104 138ZM138 118 C164 102 194 106 202 124 C178 134 154 132 138 118Z',
  },
]

// x, drift: % bề ngang dải lá bên cạnh khối đăng nhập nên lá không bao giờ bay qua chữ
const LEAVES = [
  { x: 72, drift: -44, size: 22, dur: 13.5, sway: 4.1, delay: -2, spin: 230 },
  { x: 40, drift: 26, size: 17, dur: 15.8, sway: 4.8, delay: -7.5, spin: -210 },
  { x: 58, drift: -34, size: 25, dur: 12.2, sway: 3.7, delay: -9.8, spin: 280 },
]

const Leaf = (l) => (
  <span
    key={l.x}
    className="dn-leaf"
    style={/** @type {import('react').CSSProperties} */ ({ '--x': `${l.x}%`, '--drift': `${l.drift}cqw`, '--size': `${l.size}px`, '--dur': `${l.dur}s`, '--sway': `${l.sway}s`, '--delay': `${l.delay}s`, '--spin': `${l.spin}deg` })}
  >
    <svg viewBox="0 0 36 20" fill="currentColor">
      <path d="M2 10C10 1 24 1 34 10C24 19 10 19 2 10Z" />
    </svg>
  </span>
)

export default function LoginLeaves() {
  return (
    <div className="dn-scene" aria-hidden="true">
      {BRANCHES.map((b) => (
        <svg key={b.name} className={`dn-branch is-${b.name}`} viewBox={b.viewBox} fill="currentColor">
          <path d={b.stem} fill="none" stroke="currentColor" strokeWidth="3.3" strokeLinecap="round" />
          <path d={b.leaves} />
        </svg>
      ))}
      <div className="dn-lane is-left">{LEAVES.map(Leaf)}</div>
      <div className="dn-lane is-right">{LEAVES.map(Leaf)}</div>
    </div>
  )
}

// @ts-nocheck — nợ kiểu: xóa dòng này rồi chạy npm run typecheck để sửa
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase, unwrap } from '../../lib/supabase.js'
import { useAsync } from '../../lib/useAsync.js'
import { useRemembered } from '../../lib/navMemory.js'
import { fetchStudentChapters, subjectLabel } from '../../lib/chapters.js'
import { gradeLocal, readMastered, writeMastered } from '../../lib/practice.js'
import { myHeldRecipients } from '../../lib/examApi.js'
import { loadMyFullCreditIds } from '../../lib/questionScores.js'
import { celebrate, mascotSay } from '../../lib/celebrate.js'
import { useAuth } from '../../contexts/AuthContext.jsx'
import ErrorBox from '../../components/ErrorBox.jsx'
import Markdown from '../../components/Markdown.jsx'
import ExerciseBody, { isAnswered, KIND_LABEL } from '../../components/ExerciseBody.jsx'
import { makeUrl, matchItem, selectionLabel, useTreeSelection } from '../../components/FilterTree.jsx'
import StudyTree from '../../components/StudyTree.jsx'
import SubjectMark from '../../components/SubjectMark.jsx'
import { DailyDialog } from '../../components/StreakFlame.jsx'
import MarkHard from '../../components/MarkHard.jsx'
import HardNote from '../../components/HardNote.jsx'
import Icon from '../../components/Icon.jsx'
import CustomSelect from '../../components/CustomSelect.jsx'
import { teacherLabel, useTeacherNames } from '../../lib/teacherNames.js'
import { findStudyChapter, useStudyChapterId } from '../../lib/studyNow.js'
import { usePandaShop } from '../../contexts/PandaShopContext.jsx'

const EXERCISE_FIELDS = 'id, sort_order, kind, question_md, options, assignment:assignments(id, title, chapter_id, is_exam, chapter:chapters(title))'

// Ôn tập, 2 mục:
// - Câu sai: mọi câu máy chấm là sai trong các bài đã nộp, trừ câu thầy cô cho trọn điểm. Câu ôn lại đúng được nhớ trên máy này và ẩn đi
//   (bật "Hiện cả câu đã ôn đúng" để xem lại).
// - Câu khó: câu học sinh tự đánh dấu khi làm / xem bài; làm lại bao nhiêu lần cũng được,
//   chỉ mất khỏi danh sách khi bấm "Bỏ đánh dấu".
// Chấm ngay trên máy, không ảnh hưởng điểm.
export default function StudentMistakes() {
  const { profile } = useAuth()
  const sel = useTreeSelection()
  const [tab, setTab] = useRemembered('student-mistakes-tab', 'wrong', (v) => v === 'wrong' || v === 'hard') // 'wrong' | 'hard'
  const [teacher, setTeacher] = useState('all') // 'all' | id giáo viên
  const names = useTeacherNames()
  const [mastered, setMastered] = useState(() => readMastered(profile.id))
  const [showMastered, setShowMastered] = useState(false)
  // Câu vừa bấm đánh dấu / bỏ đánh dấu trên trang này: { exercise_id: true | false }
  const [marked, setMarkedState] = useState({})
  // Ghi chú câu khó vừa sửa trên trang này: { exercise_id: note }
  const [notes, setNotes] = useState({})

  const { data, loading, error, reload } = useAsync(async () => {
    const [rows, marks, visibleRecs, chapters, held] = await Promise.all([
      supabase
        .from('submission_answers')
        .select(`exercise_id, answer, exercise:exercises(${EXERCISE_FIELDS})`)
        .eq('student_id', profile.id)
        .eq('is_correct', false)
        .then(unwrap),
      // Bảng câu khó chưa có (chưa chạy lại schema.sql) thì coi như chưa đánh dấu câu nào
      supabase
        .from('question_marks')
        .select(`exercise_id, created_at, note, exercise:exercises(${EXERCISE_FIELDS})`)
        .eq('student_id', profile.id)
        .then(({ data, error }) => (error ? [] : data)),
      supabase.from('assignment_recipients').select('assignment_id, status, assigned_by, score, attempt_no').eq('student_id', profile.id).then(unwrap),
      fetchStudentChapters(profile.grade ?? null),
      myHeldRecipients(),
    ])
    const recs = [...held, ...visibleRecs]
    const machineWrong = rows.filter((r) => r.exercise?.assignment)
    const credited = await loadMyFullCreditIds(visibleRecs, new Map(machineWrong.map((r) => [r.exercise.assignment.id, !!r.exercise.assignment.is_exam])), profile.id)
    const wrongList = machineWrong.filter((r) => !credited.has(r.exercise_id))
    const hardList = marks.filter((r) => r.exercise?.assignment)
    const ids = [...new Set([...wrongList, ...hardList].map((r) => r.exercise_id))]
    // Chia lô 100 mã: vài trăm mã trong một câu hỏi làm địa chỉ quá dài
    const keys = (await Promise.all(Array.from({ length: Math.ceil(ids.length / 100) }, (_, i) =>
      supabase.from('answer_keys').select('exercise_id, answer_md, method_md, correct').in('exercise_id', ids.slice(i * 100, i * 100 + 100)).then(unwrap)))).flat()
    const keyById = Object.fromEntries(keys.map((k) => [k.exercise_id, k]))
    const statusOf = Object.fromEntries(recs.map((r) => [r.assignment_id, r.status]))
    const assignedByOf = Object.fromEntries(recs.map((r) => [r.assignment_id, r.assigned_by]))
    const toItem = (r) => ({
      exercise_id: r.exercise_id,
      ex: r.exercise,
      assignment: r.exercise.assignment,
      chapter_id: r.exercise.assignment.chapter_id,
      key: keyById[r.exercise_id],
      assigned_by: assignedByOf[r.exercise.assignment.id] || [],
      // Bài gốc chưa nộp: chưa có đáp án để kiểm tra (đáp án chỉ mở sau khi nộp)
      locked: statusOf[r.exercise.assignment.id] === 'todo',
      note: r.note || '',
    })
    const order = (a, b) => a.assignment.title.localeCompare(b.assignment.title, 'vi') || a.ex.sort_order - b.ex.sort_order
    return { wrong: wrongList.map(toItem).sort(order), hard: hardList.map(toItem).sort(order), chapters }
  }, [profile.id, profile.grade])

  function markMastered(id) {
    setMastered((prev) => {
      const next = new Set(prev).add(id)
      writeMastered(profile.id, next)
      return next
    })
  }

  function setMarked(id, on) {
    setMarkedState((prev) => ({ ...prev, [id]: on }))
    // Bỏ đánh dấu thì máy chủ xóa luôn ghi chú
    if (!on) setNotes((prev) => ({ ...prev, [id]: '' }))
  }

  const hardTab = tab === 'hard'
  const chapters = data?.chapters || []
  const chapterById = new Map(chapters.map((c) => [c.id, c]))
  const wrongAll = data?.wrong || []
  // Câu khó = câu đã đánh dấu lúc tải trang + câu sai vừa đánh dấu ở mục Câu sai, trừ câu vừa bỏ đánh dấu
  const hardIds = new Set((data?.hard || []).map((r) => r.exercise_id))
  const isMarked = (id) => marked[id] ?? hardIds.has(id)
  const savedNotes = new Map((data?.hard || []).map((r) => [r.exercise_id, r.note]))
  const noteOf = (id) => notes[id] ?? savedNotes.get(id) ?? ''
  const hardAll = [...(data?.hard || []), ...wrongAll.filter((r) => !hardIds.has(r.exercise_id))]
    .filter((r) => isMarked(r.exercise_id))
    .sort((a, b) => a.assignment.title.localeCompare(b.assignment.title, 'vi') || a.ex.sort_order - b.ex.sort_order)
  const allRaw = hardTab ? hardAll : wrongAll
  const all = teacher === 'all' ? allRaw : allRaw.filter((r) => r.assigned_by?.includes(teacher))
  const inSel = all.filter((r) => matchItem(r, chapterById, sel))
  const rows = hardTab || showMastered ? inSel : inSel.filter((r) => !mastered.has(r.exercise_id))
  const doneCount = hardTab ? 0 : inSel.length - inSel.filter((r) => !mastered.has(r.exercise_id)).length
  const where = selectionLabel(sel, chapterById, 'Bài khác')

  // Gom theo bài tập, giữ thứ tự đã sắp
  const groups = []
  rows.forEach((r) => {
    const last = groups.at(-1)
    if (last?.assignment.id === r.assignment.id) last.items.push(r)
    else groups.push({ assignment: r.assignment, assigned_by: r.assigned_by, items: [r] })
  })

  const wrongLeft = wrongAll.filter((r) => !mastered.has(r.exercise_id)).length

  // Số câu theo chủ đề cho cây: tab Câu sai chỉ đếm câu chưa ôn đúng; chủ đề không có câu nào thì ẩn
  const perChapter = new Map()
  let none = 0
  for (const r of all) {
    const n = hardTab || !mastered.has(r.exercise_id) ? 1 : 0
    if (chapterById.has(r.chapter_id)) perChapter.set(r.chapter_id, (perChapter.get(r.chapter_id) || 0) + n)
    else none += n
  }
  const first = hardTab || where ? [] : chapters.filter((c, i) => perChapter.get(c.id) && chapters.findIndex((x) => x.id === c.id) === i)
    .sort((a, b) => perChapter.get(b.id) - perChapter.get(a.id)).slice(0, 3)
  const now = findStudyChapter(chapters, useStudyChapterId())

  return (
    <div className="hs-trang hs-hoc">
      <h1 className="sr-only">Ôn tập</h1>
      <div className="hs-hoc-luoi">
        <StudyTree chapters={chapters.filter((c) => perChapter.has(c.id))} all={chapters} counts={perChapter} none={none} now={now} sel={sel} pending={!data}
          url={(s) => makeUrl('/student/mistakes', s)} result={`Xem ${rows.length} câu`} />
        <section className="hs-hoc-chinh">
          <DailyCard />
          <div className="hs-loc-hang">
            <div className="hs-loc" role="tablist" aria-label="Loại câu ôn tập">
              {[['wrong', 'Câu sai', wrongLeft], ['hard', 'Câu khó', hardAll.length]].map(([key, label, n]) => (
                <button key={key} type="button" role="tab" aria-selected={tab === key} className={tab === key ? 'is-on' : ''} onClick={() => setTab(key)}>
                  {label} ({data ? n : '–'})
                </button>
              ))}
              {where && <Link to="/student/mistakes" className="hs-bo-loc"><Icon name="close" size={14} /> Bỏ lọc</Link>}
            </div>
            {names.size > 1 && (
              <CustomSelect
                value={teacher}
                onChange={setTeacher}
                options={[{ value: 'all', label: 'Mọi thầy cô' }, ...[...names].map(([id, name]) => ({ value: id, label: name }))]}
                ariaLabel="Lọc câu hỏi theo thầy cô giao bài"
              />
            )}
          </div>

          {loading && <div className="hs-the hs-cho" aria-busy="true" role="status" aria-label="Đang tải" />}
          <ErrorBox message={error} onRetry={reload} />

          {!loading && !error && (
            <>
              {first.length > 0 && (
                <nav className="hs-on-truoc" aria-label="Nên ôn trước">
                  <span>Nên ôn trước</span>
                  {first.map((c) => <Link key={c.id} to={`/student/mistakes?ch=${c.id}`}>{c.title}<em>{perChapter.get(c.id)} câu</em></Link>)}
                </nav>
              )}
              <p className="hs-ghi">
                {hardTab
                  ? 'Các câu em đánh dấu "Câu khó" khi làm bài. Làm lại bao nhiêu lần cũng được, không tính điểm; bấm "Bỏ đánh dấu" khi đã chắc chắn.'
                  : 'Các câu em làm sai trong bài đã nộp. Làm lại để luyện, không tính điểm.'}
              </p>
              {doneCount > 0 && (
                <label className="hs-tich">
                  <input type="checkbox" checked={showMastered} onChange={(e) => setShowMastered(e.target.checked)} />
                  Hiện cả câu đã ôn đúng ({doneCount}/{inSel.length} câu)
                </label>
              )}

              {rows.length === 0 && (
                <div className="hs-the hs-trong">
                  {hardTab
                    ? where
                      ? 'Mục này chưa có câu khó nào.'
                      : 'Chưa có câu khó nào. Khi làm bài, bấm "Câu khó" ở câu muốn làm lại sau.'
                    : inSel.length === 0
                      ? where ? 'Mục này không có câu sai nào.' : 'Em chưa có câu sai nào. Tuyệt vời!'
                      : 'Em đã ôn đúng hết các câu sai ở mục này.'}
                </div>
              )}

              {groups.map((g) => {
                const c = chapterById.get(g.assignment.chapter_id)
                const gv = names.size > 1 && teacherLabel(g.assigned_by, names)
                return (
                  <section key={g.assignment.id} className="hs-the hs-on">
                    <header>
                      <SubjectMark subject={c?.subject} />
                      <span className="hs-giua">
                        <h2>{g.assignment.title}</h2>
                        <small>{[c && subjectLabel(c.subject), g.assignment.chapter?.title, gv].filter(Boolean).join(' · ')}</small>
                      </span>
                      <Link to={`/student/assignments/${g.assignment.id}`} className="btn btn-small" aria-label={`Bài gốc: ${g.assignment.title}`}>Bài gốc</Link>
                    </header>
                    {g.items.map((r) => (
                      <PracticeQuestion
                        key={`${tab}-${r.exercise_id}`}
                        item={r}
                        mastered={!hardTab && mastered.has(r.exercise_id)}
                        onCorrect={hardTab ? undefined : () => markMastered(r.exercise_id)}
                        mark={
                          <MarkHard
                            key={String(isMarked(r.exercise_id))}
                            exerciseId={r.exercise_id}
                            studentId={profile.id}
                            marked={isMarked(r.exercise_id)}
                            hasNote={!!noteOf(r.exercise_id)}
                            onChange={(on) => setMarked(r.exercise_id, on)}
                          />
                        }
                        note={
                          hardTab && (
                            <HardNote
                              exerciseId={r.exercise_id}
                              studentId={profile.id}
                              note={noteOf(r.exercise_id)}
                              onSaved={(text) => setNotes((prev) => ({ ...prev, [r.exercise_id]: text }))}
                            />
                          )
                        }
                      />
                    ))}
                  </section>
                )
              })}
            </>
          )}
        </section>
      </div>
    </div>
  )
}

// Thẻ "Ôn mỗi ngày": mở đúng bảng Ôn tập của ngọn lửa chuỗi
function DailyCard() {
  const shop = usePandaShop()?.data
  const [open, setOpen] = useState(false)
  if (!shop?.streak) return null
  const { done_today: done } = shop.streak
  return (
    <div className="hs-the hs-on-ngay">
      <span className="hs-giua">
        <h2>Ôn mỗi ngày</h2>
        <small>
          {done ? 'Hôm nay em đã ôn và giữ được chuỗi.' : shop.dailyAvailable ? 'Ôn xong là giữ được chuỗi hôm nay.' : 'Hôm nay chưa có câu để ôn.'}
          {shop.shields > 0 && ` Em có ${shop.shields} khiên: lỡ quên một ngày, khiên tự giữ chuỗi.`}
        </small>
      </span>
      {!done && shop.dailyAvailable && <button type="button" className="hs-vang" onClick={() => setOpen(true)}>Ôn ngay</button>}
      {open && <DailyDialog onClose={() => setOpen(false)} />}
    </div>
  )
}

const PRAISE = ['Chính xác! Lần này bạn làm đúng rồi 🎉', 'Tuyệt vời, sửa sai thành công!', 'Đúng rồi! Tiến bộ thấy rõ luôn 🚀']
const pick = (list) => list[Math.floor(Math.random() * list.length)]

// mark: nút "Câu khó" / "Bỏ đánh dấu" · note: ô ghi chú riêng (mục Câu khó)
function PracticeQuestion({ item, mastered, onCorrect, mark, note }) {
  const { ex, key: k, locked } = item
  const [value, setValue] = useState(null)
  const [result, setResult] = useState(undefined) // undefined: đang làm; true/false/null: đã kiểm tra
  const checked = result !== undefined

  function check() {
    const r = gradeLocal(ex.kind, k?.correct ?? null, value)
    setResult(r)
    if (r === true) {
      onCorrect?.()
      celebrate(pick(PRAISE))
    } else if (r === false) {
      mascotSay('Chưa đúng rồi, xem phương pháp giải rồi làm lại nhé 💪')
    }
  }

  function retry() {
    setValue(null)
    setResult(undefined)
  }

  return (
    <div className="question">
      <div className="question-label">
        <span className="badge">{KIND_LABEL[ex.kind]}</span>
        {mastered && !checked && <span className="badge badge-ok">Đã ôn đúng</span>}
        {result === true && <span className="badge badge-ok">Đúng rồi!</span>}
        {result === false && <span className="badge badge-danger">Vẫn sai</span>}
        {mark}
      </div>
      {note}

      <ExerciseBody
        ex={ex}
        mode={checked ? 'review' : 'answer'}
        name={`p-${ex.id}`}
        photoHint={false}
        value={value}
        onChange={setValue}
        correct={checked ? k?.correct ?? null : null}
      />

      {checked && ex.kind === 'essay' && k?.answer_md && (
        <div className="answer-box">
          <div className="box-label">Đáp án</div>
          <Markdown>{k.answer_md}</Markdown>
        </div>
      )}
      {checked && k?.method_md && (
        <div className="method-box">
          <div className="box-label">Phương pháp giải</div>
          <Markdown>{k.method_md}</Markdown>
        </div>
      )}
      {checked && !k && !locked && <p className="muted small">Giáo viên chưa nhập đáp án cho câu này.</p>}
      {locked && <p className="muted small">Bài gốc chưa nộp nên chưa có đáp án. Nộp bài rồi quay lại đây để kiểm tra.</p>}

      <div className="row" style={{ marginTop: '0.5rem' }}>
        {checked ? (
          <button type="button" className="btn btn-small" onClick={retry}>
            <Icon name="undo" /> Làm lại
          </button>
        ) : (
          <button
            type="button"
            className="btn btn-primary btn-small"
            onClick={check}
            disabled={locked || (ex.kind !== 'essay' && !isAnswered(ex, value))}
          >
            <Icon name="check" /> {ex.kind === 'essay' ? 'Xem đáp án' : 'Kiểm tra'}
          </button>
        )}
      </div>
    </div>
  )
}

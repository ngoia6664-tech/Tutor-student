import { useEffect, useState } from 'react'
import { draftCount, draftKey, draftSlots, fetchServerDraft, pushServerDraft, readDraft, readSlot, sameAnswers, writeDraft } from './drafts.js'
import { openTabLock } from './tabLock.js'
import { supabase } from './supabase.js'

const PUSH_DELAY_MS = 2000
// Nộp chờ lần lưu nháp đang chạy tối đa chừng này: mạng treo không được chặn việc nộp
const SUBMIT_WAIT_MS = 5000
const CHANGED = 'Bài chưa được nộp. Bài này vừa được sửa ở máy hoặc tab khác. Em xem lại rồi bấm "Nộp bài".'

// Phiên nháp của một lượt làm bài (thiết kế: AI/CLAUDE/sql_g5_fix/THIET_KE_NHAP.md).
// work = bản đang hiện trong ô: answers, at (phiên bản trên máy, 0 = chưa phải nháp), base (updated_at máy chủ mà bản này dựa vào).
// choices = các bản khác nội dung cần học sinh chọn; khi còn choices thì không đẩy, không nộp. Chỉ tab giữ khóa (tabLock.js)
// có phiên ghi được. Mọi việc mạng (đọc, đẩy, nộp) chạy nối tiếp nhau (chain) nên không có hai việc chồng lên nhau.
export function createDraftSession({ assignmentId, studentId, retry, attempt, fallback = {}, locked = false, onChange = () => {} }) {
  const [key, ...oldKeys] = draftSlots(assignmentId, studentId, retry)
  // Nháp thiếu mã lượt khi đang ở lượt 1 chắc chắn là của lượt 1
  const mine = (v) => v.attempt === attempt || (v.attempt == null && attempt === 1)
  const local = [key, ...oldKeys].map(readSlot).filter(Boolean)
  const oldAnswers = Object.fromEntries(oldKeys.map((k) => [k, readDraft(k, false)]))
  const own = local.find(mine)
  // Nháp ghi dở thiếu ":t" vẫn là nháp: cho phiên bản mới để được lưu, chuyển khóa và đẩy
  let work = own ? { answers: own.answers, at: own.at || Date.now(), base: own.key === key ? own.base : undefined } : { answers: fallback, at: 0, base: undefined }
  let choices = dedupe([item(own ? 'here' : 'start', work), ...local.filter((v) => v !== own).map((v) => item(mine(v) ? 'here' : 'old', v))])
  let status = ''
  let stopped = false // lượt đã kết thúc (nộp xong / P5002): ngừng đẩy
  let disposed = false // phiên đã bị hủy (đổi tài khoản / đăng xuất): bỏ qua mọi tác vụ còn chờ (Codex 10A Cao #1)
  let hasLock = !locked // chưa được cấp khóa tab thì không sửa, không ghi, không chuyển khóa cũ (Codex 10A Cao #2)
  let readOnly = false // tab khác đã giữ quyền sửa: không ghi, không xóa gì nữa
  let timer = null
  let submitting = false
  /** @type {any} */
  let inFlight = null // bản đang được lưu lên máy chủ
  /** @type {any} */
  let orphan = null // bản đang lưu dở khi nộp thôi chờ
  /** @type {Promise<unknown>} */
  let chain = Promise.resolve()

  function item(from, v, raw) {
    return { from, answers: v.answers, count: draftCount(v.answers), at: v.at || (raw ? Date.parse(raw) : 0), raw }
  }
  function dedupe(list) {
    const out = list.filter((v, i) => !list.slice(0, i).some((u) => sameAnswers(u.answers, v.answers)))
    return out.length > 1 ? out : []
  }
  const synced = () => work.base != null && work.at === Date.parse(work.base)
  const bump = () => Math.max(Date.now(), work.at + 1, work.base ? Date.parse(work.base) + 1 : 0)
  const emit = () => onChange()
  /** @template T @param {() => Promise<T>} fn @returns {Promise<T>} */
  const run = (fn) => {
    const p = chain.then(() => {
      if (disposed) return /** @type {any} */ (undefined)
      return fn()
    })
    chain = p.catch(() => {})
    return p
  }

  // Ghi bản đang hiện xuống máy; trả false nếu trình duyệt không lưu được.
  // Đang hỏi thì không ghi: base mới chỉ được lưu khi học sinh đã chọn, kẻo lần mở sau coi như đã chọn.
  function save() {
    if (readOnly || disposed || !hasLock || !work.at || choices.length) return true
    writeDraft(key, work.answers, attempt, work.at, work.base)
    return sameAnswers(readDraft(key, false) ?? {}, work.answers)
  }
  function settle(dropAll) {
    if (!hasLock || !save() || choices.length) return
    // Khóa cũ chỉ bị xóa khi vẫn đúng như lúc phiên đọc (tab chạy mã cũ không giữ khóa tab, có thể vừa ghi)
    for (const k of oldKeys) {
      const now = readDraft(k, false)
      if (sameAnswers(now, oldAnswers[k]) && (dropAll || sameAnswers(now, work.answers))) writeDraft(k, null)
    }
  }
  // Bản duy nhất nằm ở khóa cũ: chỉ chuyển sang khóa đang dùng khi đã thật sự có khóa
  if (hasLock && !choices.length && own && own.key !== key) settle(false)

  // So bản máy chủ S với bản đang hiện. Không bao giờ ghi đè bản mà học sinh chưa thấy.
  // Bản trống của đúng lượt cũng là một phiên bản (máy khác vừa chọn "Bài trống" hoặc xóa hết câu).
  function reconcile(S) {
    if (readOnly) return
    // Lần lưu bị thôi chờ lúc nộp vẫn tới máy chủ: đó là bản của chính trang này, không hỏi em chọn
    if (S && orphan && Date.parse(S.raw) === orphan.at && sameAnswers(S.answers, orphan.answers)) {
      work.base = S.raw
      save()
      return
    }
    const base = S ? S.raw : null
    if (S && S.raw !== work.base && !sameAnswers(S.answers, work.answers) && (draftCount(S.answers) || mine(S))) {
      if (mine(S) && !choices.length && (!work.at || synced())) {
        // Bản trên máy không có gì chưa lưu: bản máy chủ là bản mới hơn của cùng lượt
        work = { answers: S.answers, at: Date.parse(S.raw), base }
        status = 'Đã tải bài em lưu ở máy hoặc tab khác.'
      } else {
        const rest = choices.length ? choices.filter((c) => !c.raw) : [item(work.at ? 'here' : 'start', work)]
        choices = dedupe([...rest, item(mine(S) ? 'server' : 'serverOld', S, S.raw)])
      }
    } else if (S && work.at && sameAnswers(S.answers, work.answers)) {
      work.at = Date.parse(S.raw)
    }
    // "Đã đồng bộ" (at = base) chỉ đúng khi nội dung cũng trùng: giờ trên máy tình cờ bằng giờ bản máy chủ khác nội dung (N7)
    if (S && work.at === Date.parse(S.raw) && !sameAnswers(S.answers, work.answers)) work.at = bump()
    work.base = base
    save()
  }

  async function pullNow() {
    if (disposed || !hasLock) return false
    try {
      reconcile(await fetchServerDraft(assignmentId, retry, studentId))
      return true
    } catch {
      status = 'Chưa kiểm tra được bản lưu trên máy chủ. Bài em đang làm vẫn được giữ trên máy này.'
      return false
    }
  }

  function schedule() {
    clearTimeout(timer)
    timer = setTimeout(session.push, PUSH_DELAY_MS)
  }

  const session = {
    get answers() { return work.answers },
    get choices() { return choices },
    get status() { return status },
    grantLock() {
      if (disposed || readOnly) return
      hasLock = true
      if (!choices.length && own && own.key !== key) settle(false)
      emit()
    },
    edit(next) {
      if (readOnly || disposed || !hasLock) return
      work = { answers: next, at: bump(), base: work.base }
      if (!save()) status = 'Trình duyệt không cho lưu bài trên máy này. Đừng đóng trang khi chưa nộp bài.'
      schedule()
      emit()
    },
    // Học sinh chọn một bản (đã xác nhận xóa các bản còn lại); bản máy chủ bị thay ở lần đẩy kế tiếp.
    // seen = danh sách học sinh đã xem lúc xác nhận; danh sách vừa đổi (có bản mới) thì không làm gì.
    choose(index, seen = choices) {
      if (readOnly || disposed || !hasLock || seen !== choices) return Promise.resolve()
      const picked = choices[index]
      const fromServer = picked.raw && picked.raw === work.base
      work = { answers: picked.answers, at: fromServer ? Date.parse(picked.raw) : bump(), base: work.base }
      choices = []
      settle(true)
      status = ''
      emit()
      return session.push()
    },
    pull: () => run(pullNow).then(emit).then(session.push),
    push: () => run(async () => {
      if (readOnly || disposed || !hasLock || stopped || submitting || choices.length || !work.at || synced() || (!draftCount(work.answers) && work.base == null)) return
      // Phiên bản gửi phải sau bản máy chủ đang dựa vào, kẻo rào P5001 từ chối mãi (giờ hai máy lệch)
      if (work.base && work.at < Date.parse(work.base)) {
        work = { ...work, at: bump() }
        save()
      }
      const sent = work
      try {
        inFlight = sent
        const raw = await pushServerDraft(assignmentId, retry, sent.answers, sent.at, attempt, sent.base, studentId)
        if (disposed || stopped) return // đã nộp xong thì không ghi lại nháp trên máy
        if (raw == null) await pullNow() // máy chủ có bản khác: đọc lại và hỏi nếu khác nội dung
        else {
          work = { ...work, base: raw } // bản máy chủ giờ là sent; bản đang hiện (gõ tiếp) dựa trên nó
          save()
          status = 'Đã đồng bộ nháp.'
        }
      } catch (e) {
        if (stopped) return
        if (e?.code === 'P5002') {
          stopped = true
          status = 'Lượt làm bài này đã kết thúc trên máy chủ. Bài trên máy này vẫn được giữ.'
        } else status = 'Chưa đồng bộ được nháp. Bài vẫn được giữ trên máy này, có mạng lại trang sẽ tự lưu.'
      } finally {
        if (inFlight === sent) inFlight = null
      }
    }).then(emit),
    // Nộp: shown = bài trang đang hiện, chụp lúc bấm nộp. send(version) gọi RPC nộp kèm phiên bản nháp máy chủ
    // mà bài này dựa vào; máy chủ thấy dòng nháp đã đổi thì trả P5003 (THIET_KE_NHAP.md mục 3).
    submit: (shown, send) => {
      clearTimeout(timer) // hủy lần lưu đang hẹn: bài nộp đã mang theo câu trả lời
      submitting = true
      /** @type {any} */
      let giveUp
      const p = Promise.race([chain, new Promise((resolve) => { giveUp = setTimeout(resolve, SUBMIT_WAIT_MS) })]).then(async () => {
        clearTimeout(giveUp)
        orphan = inFlight
        if (disposed) return undefined // đổi tài khoản trong lúc chờ: không gửi gì
        if (readOnly) throw new Error('Bài chưa được nộp. Bài này đang mở ở tab khác.')
        if (!hasLock) throw new Error('Bài chưa được nộp. Trang đang kiểm tra quyền khóa của tab này.')
        if (choices.length || work.answers !== shown) throw new Error(CHANGED)
        let row
        try {
          row = await send(work.base ?? null)
        } catch (e) {
          if (e?.code !== 'P5003') throw e
          // Đọc lại bản máy chủ. Chỉ khác phiên bản, cùng nội dung (phản hồi lần đẩy trước bị mất) thì gửi lại một lần.
          if (!(await pullNow())) throw new Error('Bài chưa được nộp. Máy chủ đang giữ bản nháp khác mà trang chưa đọc được. Kiểm tra mạng rồi bấm "Nộp bài" lại.')
          if (choices.length || work.answers !== shown) throw new Error(CHANGED)
          row = await send(work.base ?? null)
        }
        stopped = true // máy chủ đã nhận bài: lần lưu xếp sau không được gửi nữa
        return row
      }).finally(() => {
        submitting = false
        if (!stopped && !disposed) schedule() // nộp lỗi: lưu nháp chạy lại
        emit()
      })
      chain = p.catch(() => {})
      return p
    },
    // Nộp thành công: dọn bản trên máy của đúng lượt này và trùng đúng bài đã nộp
    // (tab lượt cũ nhận phản hồi muộn không xóa nháp lượt mới dù cùng nội dung)
    submitted(payload) {
      stopped = true
      clearTimeout(timer)
      if (readOnly || disposed || !hasLock) return
      const sent = (a) => a && Object.fromEntries(Object.entries(a).filter(([, v]) => v))
      for (const k of [key, ...oldKeys]) {
        const slot = readSlot(k)
        if (slot && (slot.attempt ?? attempt) === attempt && sameAnswers(sent(slot.answers), payload)) writeDraft(k, null)
      }
    },
    // Tab khác vừa giữ quyền sửa: giữ nguyên bài đang hiện, từ giờ không ghi, không đẩy, không nộp
    stop() {
      readOnly = true
      hasLock = false
      clearTimeout(timer)
      emit()
    },
    // Đổi tài khoản / đăng xuất: hủy toàn bộ tác vụ chờ để không ghi nhầm sang tài khoản mới (Codex 10A Cao #1)
    dispose() {
      disposed = true
      stopped = true
      hasLock = false
      clearTimeout(timer)
    },
    flush() {
      if (disposed || !hasLock) return
      clearTimeout(timer)
      session.push()
    },
  }
  return session
}

// owner: null = đang hỏi quyền sửa (chưa cấp khóa: chặn sửa/ghi/nộp), true = tab này sửa, false = tab khác đang sửa (chỉ xem).
export function useDraftSync(options) {
  const [, setTick] = useState(0)
  const [hub] = useState(() => {
    const hasAsyncLocks = typeof window !== 'undefined' && Boolean(globalThis.navigator?.locks)
    const make = () => createDraftSession({ ...options, locked: hasAsyncLocks, onChange: () => setTick((t) => t + 1) })
    return { make, session: make(), owner: null, lock: null }
  })
  useEffect(() => {
    hub.lock = openTabLock(draftKey(options.assignmentId, options.studentId, options.retry), (mine) => {
      // Vừa lấy lại quyền từ tab khác: đọc lại bài tab kia đã lưu trên máy
      if (mine && hub.owner === false) hub.session = hub.make()
      if (mine) {
        hub.session.grantLock()
        hub.session.pull()
      } else {
        hub.session.stop()
      }
      hub.owner = mine
      setTick((t) => t + 1)
    })
    // Đăng xuất hoặc đổi tài khoản: hủy ngay tác vụ nháp/nộp đang chờ của tài khoản cũ (Codex 10A Cao #1)
    const authSub = typeof supabase?.auth?.onAuthStateChange === 'function'
      ? supabase.auth.onAuthStateChange((_event, session) => {
        const activeId = session?.user?.id
        if (!activeId || activeId !== options.studentId) hub.session.dispose()
      })
      : null
    // Mạng về: đọc lại máy chủ trước, rồi mới đẩy bản trên máy
    const pull = () => hub.owner && hub.session.pull()
    window.addEventListener('online', pull)
    return () => {
      window.removeEventListener('online', pull)
      authSub?.data?.subscription?.unsubscribe?.()
      hub.lock.close()
      hub.session.flush()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hub])
  return { session: hub.session, owner: hub.owner, takeOver: () => hub.lock?.take() }
}

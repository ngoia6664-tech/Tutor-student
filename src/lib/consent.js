// Xác nhận đồng ý chính sách quyền riêng tư và điều khoản (bảng consents, RPC consent_save; màn hình: components/ConsentGate.jsx)
import { supabase } from './supabase.js'

/** Phiên bản của cả hai trang trong lib/legal/. Đổi ở đây thì đổi cả v_version của consent_save (schema.sql): mọi người sẽ được hỏi lại. */
export const POLICY_VERSION = '2026-12-25'

/** @param {any} error */
function explain(error) {
  if (['PGRST202', 'PGRST205', '42P01', '42883'].includes(error.code))
    return new Error('Máy chủ chưa cài phần lưu xác nhận đồng ý nên chưa vào được. Hãy báo quản trị viên.')
  if (/Failed to fetch|NetworkError|Load failed|abort|timeout|timed out/i.test(error.message))
    return new Error('Không kết nối được máy chủ. Hãy kiểm tra mạng rồi thử lại.')
  return error
}

/** Đã đồng ý đúng phiên bản, đúng vai trò hiện tại chưa. @param {{ id: string, role: string }} profile */
export async function hasConsent(profile) {
  const { data, error } = await supabase.from('consents').select('id')
    .eq('user_id', profile.id).eq('role', profile.role).eq('version', POLICY_VERSION)
    .abortSignal(AbortSignal.timeout(15000))
  if (error) throw explain(error)
  return data.length > 0
}

/**
 * Ghi một dòng đồng ý cho chính người đang đăng nhập; máy chủ kiểm lại vai trò, phiên bản và người đại diện.
 * @param {string} role
 * @param {{ is16: boolean | null, name: string, relation: string, contact: string }} answer is16 null: giáo viên, admin
 */
export async function saveConsent(role, { is16, name, relation, contact }) {
  const { error } = await supabase.rpc('consent_save', {
    p_version: POLICY_VERSION,
    p_role: role,
    p_is_16_or_older: is16,
    ...(is16 === false && { p_guardian_name: name, p_guardian_relation: relation, p_guardian_contact: contact }),
  }).abortSignal(AbortSignal.timeout(15000))
  if (error) throw explain(error)
}

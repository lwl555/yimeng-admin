// 身份与账号映射
// 作者后台：作者账号映射到 Supabase 作者邮箱
// 客户后台：白名单邮箱，验证码发到用户填写的邮箱
export const AUTHOR_ACCOUNT = '18882632073'
export const AUTHOR_EMAIL = 'author@jimengai.com'

// 普通用户不填邮箱，用「手机号或自定义账号名」登录，
// 底层映射成合成邮箱交给 Supabase Auth。
export const PHONE_SUFFIX = '@phone.jimengai.local'
export const ACCOUNT_SUFFIX = '@id.jimengai.local'

export function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase()
}

export function isAuthorEmail(email) {
  return normalizeEmail(email) === AUTHOR_EMAIL
}

/**
 * 后台统一保护：作者账号是最高权限，任何管理员都不能操作。
 * 同时兼容行数据里只有 role、只有 email 或只有账号名的情况。
 */
export function isAuthorAccount(row) {
  if (!row) return false
  if (row.role === 'author') return true
  const email = normalizeEmail(row.email || row.account || row.target_email || '')
  if (email === AUTHOR_EMAIL) return true
  return String(row.account || '') === AUTHOR_ACCOUNT
}

/**
 * 用户看到的账号 → Supabase Auth 的邮箱
 *
 * 顺序很重要：作者账号 18882632073 本身是 11 位手机号，
 * 必须先判作者，否则会被映射成 18882632073@phone.jimengai.local 而登录失败。
 */
export function accountToEmail(account) {
  const input = String(account || '').trim()
  if (!input) return ''
  if (input.includes('@')) return input.toLowerCase()
  if (input === AUTHOR_ACCOUNT) return AUTHOR_EMAIL
  if (/^1[3-9]\d{9}$/.test(input)) return `${input}${PHONE_SUFFIX}`
  return `${input.toLowerCase()}${ACCOUNT_SUFFIX}`
}

/** 反向：邮箱 → 用户看到的账号形态 */
export function emailToAccount(email) {
  const e = normalizeEmail(email)
  if (e.endsWith(PHONE_SUFFIX)) return e.slice(0, -PHONE_SUFFIX.length)
  if (e.endsWith(ACCOUNT_SUFFIX)) return e.slice(0, -ACCOUNT_SUFFIX.length)
  return e
}

/** 这个账号形态走不走密码登录（邮箱验证码走另一条路） */
export function usesPasswordLogin(account) {
  const input = String(account || '').trim()
  return !input.includes('@')
}

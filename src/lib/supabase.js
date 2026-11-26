import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

function isValidUrl(u) {
  try {
    const p = new URL(u)
    return p.protocol === 'http:' || p.protocol === 'https:'
  } catch {
    return false
  }
}

/**
 * 配置问题检测：返回 null 表示配置有效，否则返回可读的原因。
 * 关键：createClient 遇到非法 URL 会直接抛错，且在模块顶层执行，
 * 一旦抛错整个应用白屏、连引导页都进不去。所以必须先校验再创建。
 */
export const configError = (() => {
  if (!url || !anonKey) return '未配置 VITE_SUPABASE_URL 或 VITE_SUPABASE_ANON_KEY'
  if (url.includes('你的项目') || anonKey.includes('你的')) return '当前仍是占位符配置'
  if (!isValidUrl(url)) return 'VITE_SUPABASE_URL 不是合法的 http(s) 地址'
  if (anonKey.length < 20) return 'VITE_SUPABASE_ANON_KEY 格式不正确'
  return null
})()

export const isConfigured = configError === null

let client = null
if (isConfigured) {
  try {
    client = createClient(url, anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        // 邮箱确认链接通过 hash 回跳，这里保持 false 并用登录页兜底提示
        detectSessionInUrl: false,
      },
    })
  } catch (e) {
    // 兜底：即使校验通过但底层仍拒绝，也不让整个应用崩掉
    client = null
    console.error('[supabase] 初始化失败：', e)
  }
}

export const supabase = client

/**
 * 取当前用户 id；未登录返回 null。
 * 所有写操作都应先取 uid 再判空，避免 user 为 null 时抛 TypeError。
 */
export async function getUid() {
  if (!supabase) return null
  try {
    const { data, error } = await supabase.auth.getUser()
    if (error) return null
    return data?.user?.id ?? null
  } catch {
    return null
  }
}

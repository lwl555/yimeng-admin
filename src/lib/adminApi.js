// 管理端云函数调用封装
// 所有需要 service_role 的动作（建号、改角色、封号、吊销、设备列表）都走这里，
// 浏览器端拿不到 service_role 密钥，只能凭当前登录态换结果。

import { supabase } from './supabase'

const BASE = String(import.meta.env.VITE_SUPABASE_URL || '').replace(/\/$/, '')
const ANON = import.meta.env.VITE_SUPABASE_ANON_KEY

async function callFn(name, body) {
  const {
    data: { session },
  } = await supabase.auth.getSession()
  const token = session?.access_token
  if (!token) throw new Error('登录状态已失效，请重新登录')

  const res = await fetch(`${BASE}/functions/v1/${name}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      apikey: ANON,
    },
    body: JSON.stringify(body || {}),
  })

  let json = {}
  try {
    json = await res.json()
  } catch {
    /* 非 JSON 响应（网关错误等） */
  }

  if (!res.ok || json?.ok === false) {
    const msg = json?.message || json?.error || `请求失败（HTTP ${res.status}）`
    const err = new Error(msg)
    err.code = json?.error
    err.status = res.status
    throw err
  }
  return json
}

/** 账号与权限 */
export const userAdmin = (action, payload = {}) => callFn('user-admin', { action, ...payload })

/** 模型服务 / 设备 / 吊销 */
export const modelAdmin = (action, payload = {}) => callFn('model-admin', { action, ...payload })

/** 秒 → 可读时长 */
export function fmtSeconds(seconds) {
  const s = Number(seconds) || 0
  if (s <= 0) return '不限'
  const h = Math.floor(s / 3600)
  const m = Math.round((s % 3600) / 60)
  if (h && m) return `${h} 小时 ${m} 分`
  if (h) return `${h} 小时`
  return `${m} 分钟`
}

export const ROLE_LABEL = { author: '作者', admin: '管理员', user: '普通用户' }
export const ROLE_COLOR = { author: 'gold', admin: 'blue', user: 'default' }

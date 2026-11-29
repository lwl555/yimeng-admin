// 主动退出登录的统一入口
//
// 顺序很重要：必须「先告诉服务端我退了」，再清本地会话。
// 反过来的话 token 已经没了，再调 rpc 会被 401 拒绝，
// 桌面客户端就收不到退出信号。

import { supabase } from './supabase'

/**
 * 退出登录，并通知所有已登录的桌面客户端一起退出。
 * @param {'web'|'client'} source 来源，仅用于服务端记录
 */
export async function signOutEverywhere(source = 'web') {
  try {
    await supabase.rpc('ym_signal_signout', { p_source: source })
  } catch {
    // 还没执行 schema_signout_signal.sql 时这里会失败，
    // 不影响本地退出，只是桌面端不会联动
  }
  await supabase.auth.signOut()
}

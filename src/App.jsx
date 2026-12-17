import React, { useEffect, useState } from 'react'
import { Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { Button, Spin } from 'antd'
import { supabase, isConfigured } from './lib/supabase'
import { isAuthorEmail } from './lib/roles'
import AppLayout from './components/AppLayout'
import UnifiedLogin from './pages/UnifiedLogin'
import CustomerLogin from './pages/CustomerLogin'
import AuthorLogin from './pages/AuthorLogin'
import DeviceLogin from './pages/DeviceLogin'
import AuthorDashboard from './pages/AuthorDashboard'
import ModelAdmin from './pages/ModelAdmin'
import Credits from './pages/Credits'
import Chat from './pages/Chat'
import Tasks from './pages/Tasks'
import CloudAgents from './pages/CloudAgents'
import Knowledge from './pages/Knowledge'
import AgenticSettings from './pages/AgenticSettings'
import CozeWorkflow from './pages/CozeWorkflow'
import ChatHistory from './pages/ChatHistory'
import Replay from './pages/Replay'
import Reports from './pages/Reports'
import Profile from './pages/Profile'
import Points from './pages/Points'
import Account from './pages/Account'
import Settings from './pages/Settings'
import Preferences from './pages/Preferences'
import UserProfiles from './pages/UserProfiles'
import OpenPlatform from './pages/OpenPlatform'
import Proactive from './pages/Proactive'
import Pricing from './pages/Pricing'
import ProgramStatus from './pages/ProgramStatus'
import ReplyRules from './pages/ReplyRules'
import ReplyLogs from './pages/ReplyLogs'
import MyCompute from './pages/MyCompute'
import Setup from './pages/Setup'
import OpsData from './pages/OpsData'

function Booting() {
  return (
    <div
      style={{
        height: '100vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 16,
      }}
    >
      <Spin size="large" />
      <div style={{ color: '#8a94a6', fontSize: 13 }}>正在加载…</div>
    </div>
  )
}

/** 当前登录账号的角色：author / admin / user / guest */
function useRole(session) {
  const [role, setRole] = useState(undefined) // undefined = 还没查出来
  useEffect(() => {
    if (session === undefined) return
    if (!session) {
      setRole('guest')
      return
    }
    let cancelled = false
    const resolve = async () => {
      let next = null
      try {
        const { data, error } = await supabase.rpc('ym_role')
        if (!error && typeof data === 'string' && data !== 'guest') next = data
      } catch {
        /* 未执行 schema_roles.sql */
      }
      if (!next) {
        // 回落：老数据库里只有作者邮箱这一种身份
        next = isAuthorEmail(session.user?.email) ? 'author' : 'user'
      }
      if (!cancelled) setRole(next)
    }
    resolve()
    return () => {
      cancelled = true
    }
  }, [session])
  return role
}

/** 非管理岗访问后台时显示，不再跳转（避免和 "/" 互相 Navigate 造成死循环） */
function NoAccess({ role }) {
  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: '#f5f7fa',
        padding: 24,
      }}
    >
      <div style={{ textAlign: 'center', maxWidth: 380 }}>
        <div style={{ fontSize: 18, fontWeight: 500, marginBottom: 8, color: '#1f2937' }}>
          没有后台权限
        </div>
        <div style={{ fontSize: 13, color: '#8a94a6', marginBottom: 22, lineHeight: 1.8 }}>
          后台仅限「管理员」与「作者」使用。
          <br />
          当前账号角色：{role || '未知'}
        </div>
        <Button
          type="primary"
          onClick={async () => {
            try {
              await supabase.auth.signOut()
            } catch {
              /* 忽略 */
            }
            window.location.hash = '#/login'
          }}
        >
          退出并返回登录
        </Button>
      </div>
    </div>
  )
}

function RequireStaff({ session, role, children }) {
  const loc = useLocation()
  if (!session) return <Navigate to="/login" state={{ from: loc.pathname }} replace />
  if (role === undefined) return <Booting />
  // 关键：整站只给管理员和作者。普通用户即使已登录也看不到任何页面。
  if (role !== 'author' && role !== 'admin') return <NoAccess role={role} />
  return children
}

function RequireCustomer({ session, role, children }) {
  const loc = useLocation()
  if (!session) return <Navigate to="/login" state={{ from: loc.pathname }} replace />
  if (role === undefined) return <Booting />
  if (role === 'author' || role === 'admin') return <Navigate to="/author" replace />
  return children
}

export default function App() {
  const [session, setSession] = useState(undefined)
  const role = useRole(session)

  useEffect(() => {
    if (!isConfigured) {
      setSession(null)
      return
    }
    supabase.auth
      .getSession()
      .then(({ data }) => setSession(data.session ?? null))
      .catch((e) => {
        console.error('[auth] 获取会话失败：', e)
        setSession(null)
      })
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => sub.subscription.unsubscribe()
  }, [])

  // 账号被停用后，即使本地还留着旧会话也要立即踢出
  // 注意：作者/管理员不走客户白名单，否则作者邮箱不在 ym_customers 里会被自己踢掉
  useEffect(() => {
    if (!session) return
    if (role === undefined) return
    if (role === 'author' || role === 'admin') return
    let cancelled = false
    const check = async () => {
      try {
        const { data, error } = await supabase.rpc('ym_is_customer_allowed', {
          p_email: session.user?.email,
        })
        if (cancelled || error) return
        if (data === false) {
          await supabase.auth.signOut()
          if (!cancelled) setSession(null)
        }
      } catch {
        /* 未执行权限补丁时忽略 */
      }
    }
    check()
    return () => {
      cancelled = true
    }
  }, [session, role])

  if (session === undefined) return <Booting />

  // 未配置 Supabase 时先引导填写配置
  if (!isConfigured) {
    return (
      <Routes>
        <Route path="/setup" element={<Setup />} />
        <Route path="*" element={<Navigate to="/setup" replace />} />
      </Routes>
    )
  }

  return (
    <Routes>
      <Route path="/login" element={<UnifiedLogin session={session} />} />
      <Route path="/login/email" element={<CustomerLogin session={session} />} />
      {/* 客户端跳转用的登录页，登录成功后回到 127.0.0.1 回调，不走站内跳转 */}
      <Route path="/device-login" element={<DeviceLogin />} />
      <Route path="/author/login" element={<AuthorLogin session={session} />} />
      <Route
        path="/author"
        element={
          <RequireStaff session={session} role={role}>
            <AuthorDashboard />
          </RequireStaff>
        }
      />
      {/* 作者/管理员：全网客户端运行状态 */}
      <Route
        path="/author/program-status"
        element={
          <RequireStaff session={session} role={role}>
            <ProgramStatus staff />
          </RequireStaff>
        }
      />
      {/* 模型管理：只有作者（RPC 里也二次校验 ym_is_author） */}
      <Route
        path="/author/models"
        element={
          <RequireStaff session={session} role={role}>
            <ModelAdmin />
          </RequireStaff>
        }
      />
      {/* 善力与订单：管理员可看，作者可改价 */}
      <Route
        path="/author/credits"
        element={
          <RequireStaff session={session} role={role}>
            <Credits />
          </RequireStaff>
        }
      />
      {/* 运营数据：用户选模 / 运行日志 / 算力明细（真实上报数据） */}
      <Route
        path="/author/ops-data"
        element={
          <RequireStaff session={session} role={role}>
            <OpsData />
          </RequireStaff>
        }
      />
      <Route
        path="/"
        element={
          <RequireStaff session={session} role={role}>
            <AppLayout />
          </RequireStaff>
        }
      >
        <Route index element={<Navigate to="/author" replace />} />
        <Route path="chat" element={<Chat />} />
        <Route path="my-compute" element={<MyCompute />} />
        <Route path="chat-history" element={<ChatHistory />} />
        <Route path="tasks" element={<Tasks />} />
        <Route path="cloud-agents" element={<CloudAgents />} />
        <Route path="tasks/create" element={<Tasks mode="create" />} />
        <Route path="knowledge" element={<Knowledge />} />
        <Route path="agentic-settings" element={<AgenticSettings />} />
        <Route path="coze-workflow" element={<CozeWorkflow />} />
        <Route path="replay" element={<Replay />} />
        <Route path="reports" element={<Reports />} />
        <Route path="proactive" element={<Proactive />} />
        <Route path="profile" element={<Profile />} />
        <Route path="profile/points" element={<Points />} />
        {/* 套餐与充值只对管理员开放：普通用户不参与付费，直接回工作台 */}
        <Route
          path="pricing"
          element={role === 'user' ? <Navigate to="/chat" replace /> : <Pricing />}
        />
        <Route path="account" element={<Account />} />
        <Route path="settings" element={<Settings />} />
        <Route path="preferences" element={<Preferences />} />
        <Route path="user-profiles" element={<UserProfiles />} />
        <Route path="open-platform" element={<OpenPlatform />} />
        <Route path="program-status" element={<ProgramStatus />} />
        <Route path="reply-rules" element={<ReplyRules />} />
        <Route path="reply-logs" element={<ReplyLogs />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

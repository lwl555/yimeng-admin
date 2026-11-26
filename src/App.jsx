import React, { useEffect, useState } from 'react'
import { Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { Spin } from 'antd'
import { supabase, isConfigured } from './lib/supabase'
import AppLayout from './components/AppLayout'
import Login from './pages/Login'
import Chat from './pages/Chat'
import Tasks from './pages/Tasks'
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
import Setup from './pages/Setup'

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

function RequireAuth({ session, children }) {
  const loc = useLocation()
  if (!session) {
    return <Navigate to="/login" state={{ from: loc.pathname }} replace />
  }
  return children
}

export default function App() {
  const [session, setSession] = useState(undefined)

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
      <Route path="/login" element={<Login session={session} />} />
      <Route
        path="/"
        element={
          <RequireAuth session={session}>
            <AppLayout />
          </RequireAuth>
        }
      >
        <Route index element={<Navigate to="/chat" replace />} />
        <Route path="chat" element={<Chat />} />
        <Route path="chat-history" element={<ChatHistory />} />
        <Route path="tasks" element={<Tasks />} />
        <Route path="tasks/create" element={<Tasks mode="create" />} />
        <Route path="knowledge" element={<Knowledge />} />
        <Route path="agentic-settings" element={<AgenticSettings />} />
        <Route path="coze-workflow" element={<CozeWorkflow />} />
        <Route path="replay" element={<Replay />} />
        <Route path="reports" element={<Reports />} />
        <Route path="proactive" element={<Proactive />} />
        <Route path="profile" element={<Profile />} />
        <Route path="profile/points" element={<Points />} />
        <Route path="pricing" element={<Pricing />} />
        <Route path="account" element={<Account />} />
        <Route path="settings" element={<Settings />} />
        <Route path="preferences" element={<Preferences />} />
        <Route path="user-profiles" element={<UserProfiles />} />
        <Route path="open-platform" element={<OpenPlatform />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

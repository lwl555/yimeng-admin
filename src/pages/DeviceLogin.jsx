// 浏览器登录页 —— 供本地客户端跳转过来
// 地址形如：/device-login?redirect=http://127.0.0.1:52341/callback&state=abc123
//
// 登录成功后：调 device-auth 换一次性 code → 302 回本地回调地址
// 页码不接触客户端密钥，只负责把「你是谁」告诉本地程序
import React, { useEffect, useMemo, useState } from 'react'
import { Alert, App, Button, Card, Form, Input, Space, Spin, Typography } from 'antd'
import { CheckCircleOutlined, LockOutlined, UserOutlined } from '@ant-design/icons'
import { useLocation } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { accountToEmail } from '../lib/roles'

const { Text, Title } = Typography

/** 回调地址只允许本机，防止被拼成开放重定向 */
function safeRedirect(raw) {
  if (!raw) return ''
  try {
    const u = new URL(raw)
    const okHost = ['127.0.0.1', 'localhost', '[::1]'].includes(u.hostname)
    if (u.protocol !== 'http:' || !okHost) return ''
    return u.toString()
  } catch {
    return ''
  }
}

export default function DeviceLogin() {
  const { message } = App.useApp()
  const location = useLocation()
  const [loading, setLoading] = useState(false)
  const [phase, setPhase] = useState('form') // form | done | error
  const [error, setError] = useState('')
  // 浏览器里可能已经有网页后台的登录态。直接拿它登录会让用户以为「没输密码就进去了」，
  // 所以先让用户确认一次，避免「我明明没登录」的困惑。
  const [existingAccount, setExistingAccount] = useState(null)
  const [checkingSession, setCheckingSession] = useState(true)

  // 用的是 HashRouter，query 在 hash 里（#/device-login?redirect=...），
  // 不能读 window.location.search，否则永远是空的
  const params = useMemo(() => new URLSearchParams(location.search), [location.search])
  const redirect = safeRedirect(params.get('redirect'))
  const state = params.get('state') || ''

  useEffect(() => {
    document.title = '登录集梦Ai'
    // 查一下浏览器里有没有现成的登录态，有就请用户确认，而不是默默用掉
    supabase.auth
      .getSession()
      .then(({ data }) => {
        const email = String(data.session?.user?.email || '')
        if (email) {
          const at = email.indexOf('@')
          const name = email.slice(0, at)
          // 合成邮箱还原成手机号
          setExistingAccount(name)
        }
      })
      .catch(() => {})
      .finally(() => setCheckingSession(false))
  }, [])

  const issueAndRedirect = async () => {
    const {
      data: { session },
    } = await supabase.auth.getSession()
    if (!session?.access_token) throw new Error('登录状态丢失，请重新输入账号密码')

    const base = String(import.meta.env.VITE_SUPABASE_URL || '').replace(/\/$/, '')
    const res = await fetch(`${base}/functions/v1/device-auth`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.access_token}`,
        apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
      },
      body: JSON.stringify({ action: 'issue', state }),
    })
    const json = await res.json().catch(() => ({}))
    if (!res.ok || !json?.ok) {
      throw new Error(json?.message || json?.error || `签发失败（HTTP ${res.status}）`)
    }

    const url = new URL(redirect)
    url.searchParams.set('code', json.code)
    if (state) url.searchParams.set('state', state)

    setPhase('done')
    // 留 400ms 让用户看到「登录成功」，再跳回本地程序
    setTimeout(() => {
      window.location.href = url.toString()
    }, 400)
  }

  const onFinish = async ({ account, password }) => {
    setError('')
    if (!redirect) {
      setError('回调地址不合法：只能回调到本机 127.0.0.1。请从客户端重新发起登录。')
      return
    }
    setLoading(true)
    try {
      const { error: signErr } = await supabase.auth.signInWithPassword({
        email: accountToEmail(account),
        password,
      })
      if (signErr) {
        const m = String(signErr.message || '')
        if (/invalid login credentials/i.test(m)) throw new Error('账号或密码不对')
        if (/email not confirmed/i.test(m)) throw new Error('该账号尚未激活，请联系管理员')
        throw signErr
      }
      await issueAndRedirect()
    } catch (e) {
      setError(e.message || '登录失败')
      setPhase('form')
    } finally {
      setLoading(false)
    }
  }

  if (checkingSession) {
    return (
      <div className="login-wrap">
        <Card className="login-card" variant="borderless" style={{ textAlign: 'center' }}>
          <Spin />
          <div style={{ marginTop: 12, color: '#8a94a6', fontSize: 13 }}>正在检查登录状态…</div>
        </Card>
      </div>
    )
  }

  // 浏览器里已有登录态：让用户自己确认，不做静默登录
  if (existingAccount && phase === 'form') {
    return (
      <div className="login-wrap">
        <Card className="login-card" variant="borderless">
          <div className="login-brand">
            <div
              className="login-brand-mark"
              style={{ background: 'linear-gradient(135deg, #1f2937, #527199)' }}
            >
              集
            </div>
            <div>
              <div className="login-brand-title">这个浏览器已登录</div>
              <div className="login-brand-sub">确认后直接返回桌面程序</div>
            </div>
          </div>

          <Alert
            type="info"
            showIcon
            style={{ marginBottom: 16, fontSize: 12.5 }}
            message={`当前账号：${existingAccount}`}
            description="如果你不是这个账号，或者想换一个账号登录，点下面的「换个账号」。"
          />

          <Space direction="vertical" style={{ width: '100%' }} size={10}>
            <Button
              type="primary"
              size="large"
              block
              loading={loading}
              disabled={!redirect}
              onClick={async () => {
                setLoading(true)
                try {
                  await issueAndRedirect()
                } catch (e) {
                  setError(e.message || '登录失败')
                  setLoading(false)
                }
              }}
            >
              用这个账号继续
            </Button>
            <Button
              size="large"
              block
              onClick={async () => {
                await supabase.auth.signOut()
                setExistingAccount(null)
              }}
            >
              换个账号登录
            </Button>
          </Space>

          <div className="login-foot" style={{ marginTop: 18 }}>
            登录成功后会回到集梦Ai 桌面程序
          </div>
        </Card>
      </div>
    )
  }

  if (phase === 'done') {
    return (
      <div className="login-wrap">
        <Card className="login-card" variant="borderless" style={{ textAlign: 'center' }}>
          <CheckCircleOutlined style={{ fontSize: 48, color: '#52c41a' }} />
          <Title level={4} style={{ marginTop: 16 }}>
            登录成功
          </Title>
          <Text type="secondary">正在返回集梦Ai，如果没有自动跳转，请回到程序窗口</Text>
        </Card>
      </div>
    )
  }

  return (
    <div className="login-wrap">
      <Card className="login-card" variant="borderless">
        <div className="login-brand">
          <div
            className="login-brand-mark"
            style={{ background: 'linear-gradient(135deg, #1f2937, #527199)' }}
          >
            集
          </div>
          <div>
            <div className="login-brand-title">登录集梦Ai</div>
            <div className="login-brand-sub">登录后自动返回桌面程序</div>
          </div>
        </div>

        {!redirect && (
          <Alert
            type="error"
            showIcon
            style={{ marginBottom: 16, fontSize: 12 }}
            message="这个链接无效"
            description="登录页需要由客户端发起。请打开集梦Ai，点「登录」重新开始。"
          />
        )}

        {error && (
          <Alert
            type="error"
            showIcon
            message={error}
            style={{ marginBottom: 16, fontSize: 12 }}
            closable
            onClose={() => setError('')}
          />
        )}

        <Form layout="vertical" requiredMark={false} onFinish={onFinish} size="large">
          <Form.Item
            name="account"
            rules={[{ required: true, message: '请输入账号' }]}
            extra="手机号或账号名，由管理员分配"
          >
            <Input prefix={<UserOutlined />} placeholder="手机号 / 账号名" autoComplete="username" autoFocus />
          </Form.Item>
          <Form.Item name="password" rules={[{ required: true, message: '请输入密码' }]}>
            <Input.Password
              prefix={<LockOutlined />}
              placeholder="密码"
              autoComplete="current-password"
            />
          </Form.Item>
          <Button
            type="primary"
            htmlType="submit"
            block
            loading={loading}
            disabled={!redirect}
          >
            登录并返回程序
          </Button>
        </Form>

        <div className="login-foot" style={{ marginTop: 18 }}>
          账号由管理员分配，忘记密码请联系管理员重置
          <br />© {new Date().getFullYear()} 集梦Ai
        </div>
      </Card>
    </div>
  )
}

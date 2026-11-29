// 统一登录：账号 + 密码，登录后按角色分流
//   作者 / 管理员 → /author（后台）
//   普通用户     → /chat（客户端功能）
// 老客户仍可从「邮箱验证码登录」入口进（/login/email）
import React, { useEffect, useState } from 'react'
import { Alert, App, Button, Card, Divider, Form, Input, Space } from 'antd'
import { LockOutlined, LoginOutlined, MailOutlined, UserOutlined } from '@ant-design/icons'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { accountToEmail } from '../lib/roles'

export default function UnifiedLogin({ session }) {
  const { message } = App.useApp()
  const navigate = useNavigate()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  // 已登录就直接按角色送走
  useEffect(() => {
    if (!session) return
    let cancelled = false
    const go = async () => {
      const role = await resolveRole()
      if (cancelled) return
      navigate(role === 'author' || role === 'admin' ? '/author' : '/chat', { replace: true })
    }
    go()
    return () => {
      cancelled = true
    }
  }, [session, navigate])

  const resolveRole = async () => {
    try {
      const { data, error: rpcErr } = await supabase.rpc('ym_role')
      if (!rpcErr && typeof data === 'string' && data !== 'guest') return data
    } catch {
      /* 未执行 schema_roles.sql 时忽略 */
    }
    const { data: prof } = await supabase
      .from('ym_profiles')
      .select('role, active')
      .eq('id', (await supabase.auth.getUser()).data.user?.id)
      .maybeSingle()
    if (prof?.active === false) return 'disabled'
    return prof?.role || 'user'
  }

  const onFinish = async ({ account, password }) => {
    setError('')
    const email = accountToEmail(account)
    if (!email) {
      setError('请输入账号')
      return
    }
    setLoading(true)
    try {
      const { data, error: signInErr } = await supabase.auth.signInWithPassword({ email, password })
      if (signInErr) {
        const msg = String(signInErr.message || '')
        if (/invalid login credentials/i.test(msg)) {
          throw new Error('账号或密码不对。如果这是老客户邮箱账号，请改用「邮箱验证码登录」')
        }
        if (/email not confirmed/i.test(msg)) {
          throw new Error('该账号尚未激活，请联系管理员')
        }
        throw signInErr
      }

      // 封禁判断
      const { data: allowed } = await supabase.rpc('ym_is_customer_allowed', {
        p_email: data.user?.email,
      })
      if (allowed === false) {
        await supabase.auth.signOut()
        throw new Error('该账号已被停用，请联系管理员')
      }

      const role = await resolveRole()
      if (role === 'disabled') {
        await supabase.auth.signOut()
        throw new Error('该账号已被停用，请联系管理员')
      }

      message.success('登录成功')
      navigate(role === 'author' || role === 'admin' ? '/author' : '/chat', { replace: true })
    } catch (e) {
      setError(e.message || '登录失败')
    } finally {
      setLoading(false)
    }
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
            <div className="login-brand-title">集梦Ai</div>
            <div className="login-brand-sub">用管理员分配的账号登录</div>
          </div>
        </div>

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
            <Input
              prefix={<UserOutlined />}
              placeholder="手机号 / 账号名"
              autoComplete="username"
              autoFocus
            />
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
            icon={<LoginOutlined />}
          >
            登录
          </Button>
        </Form>

        <Divider style={{ margin: '20px 0 14px' }}>
          <span style={{ fontSize: 12, color: '#8a94a6' }}>其他方式</span>
        </Divider>

        <Space direction="vertical" style={{ width: '100%' }} size={4}>
          <Link to="/login/email">
            <Button type="link" block icon={<MailOutlined />}>
              邮箱验证码登录（老客户）
            </Button>
          </Link>
          <Link to="/author/login">
            <Button type="link" block size="small" style={{ fontSize: 12 }}>
              作者专用入口
            </Button>
          </Link>
        </Space>

        <div className="login-foot" style={{ marginTop: 18 }}>
          账号由管理员统一分配，忘记密码请联系管理员重置
          <br />© {new Date().getFullYear()} 集梦Ai
        </div>
      </Card>
    </div>
  )
}

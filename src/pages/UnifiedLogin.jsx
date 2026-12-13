// 统一登录：**只有作者与管理员能进后台**
// 普通客户不再提供 Web 登录入口（客户端走本地服务），非 staff 登录会被直接登出。
import React, { useEffect, useState } from 'react'
import { Alert, App, Button, Card, Form, Input } from 'antd'
import { LockOutlined, LoginOutlined, UserOutlined } from '@ant-design/icons'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { accountToEmail } from '../lib/roles'

export default function UnifiedLogin({ session }) {
  const { message } = App.useApp()
  const navigate = useNavigate()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  // 已登录且是 staff 才送进后台；否则停在登录页
  useEffect(() => {
    if (!session) return
    let cancelled = false
    const go = async () => {
      const role = await resolveRole()
      if (cancelled) return
      if (role === 'author' || role === 'admin') {
        navigate('/author', { replace: true })
      }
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
          throw new Error('账号或密码不对')
        }
        if (/email not confirmed/i.test(msg)) {
          throw new Error('该账号尚未激活，请联系管理员')
        }
        throw signInErr
      }

      const role = await resolveRole()
      // 关键：后台只给管理员和作者。普通用户即使密码正确也不放行。
      if (role !== 'author' && role !== 'admin') {
        await supabase.auth.signOut()
        throw new Error(
          role === 'disabled'
            ? '该账号已被停用，请联系管理员'
            : '该账号没有后台权限（后台仅限管理员与作者）'
        )
      }

      message.success('登录成功')
      navigate('/author', { replace: true })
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
            <div className="login-brand-sub">管理员 / 作者登录</div>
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

        <div className="login-foot" style={{ marginTop: 18 }}>
          账号由管理员统一分配，忘记密码请联系管理员重置
          <br />© {new Date().getFullYear()} 集梦Ai
        </div>
      </Card>
    </div>
  )
}

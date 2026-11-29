import React, { useEffect, useState } from 'react'
import { Card, Form, Input, Button, App, Alert, Space } from 'antd'
import {
  MailOutlined,
  SafetyCertificateOutlined,
  LoginOutlined,
  CrownOutlined,
} from '@ant-design/icons'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { AUTHOR_EMAIL, normalizeEmail } from '../lib/roles'

export default function CustomerLogin({ session }) {
  const { message } = App.useApp()
  const navigate = useNavigate()
  const location = useLocation()
  const [form] = Form.useForm()
  const [loading, setLoading] = useState(false)
  const [sending, setSending] = useState(false)
  const [countdown, setCountdown] = useState(0)
  const [step, setStep] = useState('email')
  const [email, setEmail] = useState('')

  const from = location.state?.from || '/chat'

  useEffect(() => {
    if (!session) return
    const userEmail = normalizeEmail(session.user?.email)
    if (userEmail === AUTHOR_EMAIL) {
      navigate('/author', { replace: true })
      return
    }

    let cancelled = false
    const enter = async () => {
      try {
        const { data: allowed, error } = await supabase.rpc('ym_is_customer_allowed', {
          p_email: userEmail,
        })
        if (!error && allowed === false) {
          await supabase.auth.signOut()
          if (!cancelled) message.error('该账号已被停用，请联系客服')
          return
        }
      } catch {
        // 未执行权限补丁时忽略
      }
      if (!cancelled) navigate(from, { replace: true })
    }
    enter()
    return () => {
      cancelled = true
    }
  }, [session, navigate, from, message])

  useEffect(() => {
    if (countdown <= 0) return
    const timer = setTimeout(() => setCountdown((value) => value - 1), 1000)
    return () => clearTimeout(timer)
  }, [countdown])

  const sendCode = async () => {
    try {
      const values = await form.validateFields(['email'])
      const target = normalizeEmail(values.email)

      setSending(true)

      // 客户白名单完全由作者在后台维护（ym_customers 表）。
      // 未开通 / 已停用的邮箱一律拒绝，防止任意邮箱注册占用额度。
      try {
        const { data: allowed, error } = await supabase.rpc('ym_is_customer_allowed', {
          p_email: target,
        })
        if (error) throw error
        if (allowed !== true) {
          message.error('该邮箱未开通客户后台或已被停用，请联系客服')
          return
        }
      } catch (e) {
        if (e?.message && e.message !== 'Failed to fetch') {
          message.error('账号校验失败，请稍后重试')
        } else {
          message.error('无法连接服务器，请检查网络')
        }
        return
      }

      const { error } = await supabase.auth.signInWithOtp({
        email: target,
        options: { shouldCreateUser: true },
      })
      if (error) throw error

      setEmail(target)
      setStep('code')
      setCountdown(60)
      message.success('验证码已发送，请查收邮箱')
    } catch (error) {
      if (error?.errorFields) return
      message.error(error.message || '验证码发送失败')
    } finally {
      setSending(false)
    }
  }

  const verifyCode = async ({ code }) => {
    setLoading(true)
    try {
      const { error } = await supabase.auth.verifyOtp({
        email,
        token: code,
        type: 'email',
      })
      if (error) throw error
      message.success('登录成功')
    } catch (error) {
      message.error(error.message || '验证码错误或已过期')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="login-wrap">
      <Card className="login-card" variant="borderless">
        <div className="login-brand">
          <div className="login-brand-mark">集</div>
          <div>
            <div className="login-brand-title">集梦Ai</div>
            <div className="login-brand-sub">AI 视觉驱动 · 自动回复管理后台</div>
          </div>
        </div>

        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 18, fontSize: 12 }}
          message="客户后台仅限作者已开通的邮箱登录，验证码会发送到你填写的邮箱。"
        />

        {step === 'email' ? (
          <Form form={form} layout="vertical" requiredMark={false}>
            <Form.Item
              name="email"
              rules={[
                { required: true, message: '请输入邮箱' },
                { type: 'email', message: '邮箱格式不正确' },
              ]}
            >
              <Input
                size="large"
                prefix={<MailOutlined />}
                placeholder="请输入客户邮箱"
                autoComplete="email"
              />
            </Form.Item>
            <Button
              type="primary"
              size="large"
              block
              loading={sending}
              onClick={sendCode}
            >
              发送邮箱验证码
            </Button>
          </Form>
        ) : (
          <Form layout="vertical" requiredMark={false} onFinish={verifyCode}>
            <div style={{ marginBottom: 12, color: '#5b6475', fontSize: 13 }}>
              验证码已发送至 <strong>{email}</strong>
            </div>
            <Form.Item
              name="code"
              rules={[{ required: true, message: '请输入验证码' }]}
            >
              <Input
                size="large"
                prefix={<SafetyCertificateOutlined />}
                placeholder="6 位邮箱验证码"
                maxLength={6}
                autoComplete="one-time-code"
              />
            </Form.Item>
            <Space direction="vertical" style={{ width: '100%' }} size={10}>
              <Button
                type="primary"
                htmlType="submit"
                size="large"
                block
                loading={loading}
                icon={<LoginOutlined />}
              >
                验证并登录
              </Button>
              <Button
                size="large"
                block
                disabled={countdown > 0 || sending}
                onClick={sendCode}
              >
                {countdown > 0 ? `${countdown}s 后重新发送` : '重新发送验证码'}
              </Button>
              <Button type="link" block onClick={() => setStep('email')}>
                更换邮箱
              </Button>
            </Space>
          </Form>
        )}

        <div className="login-foot" style={{ marginTop: 22 }}>
          <Link to="/author/login">
            <CrownOutlined /> 作者后台入口
          </Link>
          <br />© {new Date().getFullYear()} 集梦Ai · 客户管理后台
        </div>
      </Card>
    </div>
  )
}

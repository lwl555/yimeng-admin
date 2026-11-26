import React, { useState, useEffect } from 'react'
import { Card, Tabs, Form, Input, Button, App, Divider, Space, Alert } from 'antd'
import {
  MobileOutlined,
  LockOutlined,
  MailOutlined,
  QrcodeOutlined,
  UserOutlined,
} from '@ant-design/icons'
import { useNavigate, useLocation } from 'react-router-dom'
import { supabase } from '../lib/supabase'

export default function Login({ session }) {
  const { message } = App.useApp()
  const navigate = useNavigate()
  const location = useLocation()
  const [tab, setTab] = useState('phone')
  const [loading, setLoading] = useState(false)
  const [countdown, setCountdown] = useState(0)
  const [phone, setPhone] = useState('')
  const [emailForm] = Form.useForm()

  const from = location.state?.from || '/chat'

  useEffect(() => {
    if (session) navigate(from, { replace: true })
  }, [session, navigate, from])

  useEffect(() => {
    if (countdown <= 0) return
    const t = setTimeout(() => setCountdown((c) => c - 1), 1000)
    return () => clearTimeout(t)
  }, [countdown])

  // 发送手机验证码（Supabase Auth 原生 OTP）
  const sendCode = async () => {
    if (!/^1[3-9]\d{9}$/.test(phone)) {
      message.warning('请输入正确的手机号')
      return
    }
    setLoading(true)
    try {
      const { error } = await supabase.auth.signInWithOtp({
        phone: `+86${phone}`,
      })
      if (error) throw error
      message.success('验证码已发送')
      setCountdown(60)
    } catch (e) {
      message.error(e.message || '发送失败，请确认 Supabase 已开通短信服务')
    } finally {
      setLoading(false)
    }
  }

  // 手机号 + 验证码登录
  const onPhoneLogin = async ({ phone: p, code }) => {
    setLoading(true)
    try {
      const { error } = await supabase.auth.verifyOtp({
        phone: `+86${p}`,
        token: code,
        type: 'sms',
      })
      if (error) throw error
      message.success('登录成功')
    } catch (e) {
      message.error(e.message || '验证码错误')
    } finally {
      setLoading(false)
    }
  }

  // 邮箱 + 密码登录
  const onEmailLogin = async ({ email, password }) => {
    setLoading(true)
    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password })
      if (error) throw error
      message.success('登录成功')
    } catch (e) {
      message.error(e.message || '邮箱或密码错误')
    } finally {
      setLoading(false)
    }
  }

  // 邮箱注册
  const onEmailRegister = async ({ email, password }) => {
    setLoading(true)
    try {
      const { error } = await supabase.auth.signUp({ email, password })
      if (error) throw error
      message.success('注册成功，请查收邮箱验证链接')
    } catch (e) {
      message.error(e.message || '注册失败')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="login-wrap">
      <Card className="login-card" variant="borderless">
        <div className="login-brand">
          <div className="login-brand-mark">伊</div>
          <div>
            <div className="login-brand-title">伊梦分身</div>
            <div className="login-brand-sub">AI 视觉驱动 · 自动回复管理后台</div>
          </div>
        </div>

        <Tabs
          activeKey={tab}
          onChange={setTab}
          items={[
            {
              key: 'phone',
              label: '手机登录',
              children: (
                <Form layout="vertical" onFinish={onPhoneLogin} requiredMark={false}>
                  <Form.Item
                    name="phone"
                    rules={[{ required: true, message: '请输入手机号' }]}
                  >
                    <Input
                      size="large"
                      prefix={<MobileOutlined />}
                      placeholder="手机号"
                      maxLength={11}
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                    />
                  </Form.Item>
                  {/* name 必须挂在 Input 上，挂在 Space.Compact 上会导致表单读不到值 */}
                  <Form.Item style={{ marginBottom: 24 }}>
                    <Space.Compact style={{ width: '100%' }}>
                      <Form.Item
                        name="code"
                        noStyle
                        rules={[{ required: true, message: '请输入验证码' }]}
                      >
                        <Input
                          size="large"
                          prefix={<LockOutlined />}
                          placeholder="短信验证码"
                          maxLength={6}
                        />
                      </Form.Item>
                      <Button
                        size="large"
                        style={{ width: 118, flex: '0 0 118px' }}
                        onClick={sendCode}
                        disabled={countdown > 0 || loading}
                      >
                        {countdown > 0 ? `${countdown}s` : '获取验证码'}
                      </Button>
                    </Space.Compact>
                  </Form.Item>
                  <Button
                    type="primary"
                    htmlType="submit"
                    size="large"
                    block
                    loading={loading}
                  >
                    登录 / 注册
                  </Button>
                </Form>
              ),
            },
            {
              key: 'email',
              label: '邮箱',
              children: (
                <Form form={emailForm} layout="vertical" requiredMark={false}>
                  <Form.Item
                    name="email"
                    rules={[
                      { required: true, message: '请输入邮箱' },
                      { type: 'email', message: '邮箱格式不正确' },
                    ]}
                  >
                    <Input size="large" prefix={<MailOutlined />} placeholder="邮箱地址" />
                  </Form.Item>
                  <Form.Item
                    name="password"
                    rules={[
                      { required: true, message: '请输入密码' },
                      { min: 6, message: '密码至少 6 位' },
                    ]}
                  >
                    <Input.Password
                      size="large"
                      prefix={<LockOutlined />}
                      placeholder="密码（至少 6 位）"
                    />
                  </Form.Item>
                  <Space direction="vertical" style={{ width: '100%' }} size={10}>
                    <Button
                      type="primary"
                      size="large"
                      block
                      loading={loading}
                      onClick={async () => {
                        try {
                          const v = await emailForm.validateFields()
                          await onEmailLogin(v)
                        } catch {
                          /* 校验失败由表单提示 */
                        }
                      }}
                    >
                      登录
                    </Button>
                    <Button
                      size="large"
                      block
                      onClick={async () => {
                        try {
                          const v = await emailForm.validateFields()
                          await onEmailRegister(v)
                        } catch {
                          /* 校验失败由表单提示 */
                        }
                      }}
                    >
                      注册新账号
                    </Button>
                  </Space>
                </Form>
              ),
            },
            {
              key: 'qr',
              label: '扫码登录',
              children: (
                <div className="qr-box">
                  <div className="qr-placeholder">
                    <div>
                      <QrcodeOutlined style={{ fontSize: 32, marginBottom: 8 }} />
                      <div>微信扫码登录</div>
                      <div style={{ marginTop: 6 }}>
                        需在 Supabase 配置微信 OAuth 后启用
                      </div>
                    </div>
                  </div>
                </div>
              ),
            },
          ]}
        />

        {tab === 'phone' && (
          <Alert
            type="info"
            showIcon
            style={{ marginTop: 14, fontSize: 12 }}
            message="手机号登录需要 Supabase 项目已配置短信服务商（如 Twilio）"
          />
        )}

        <div className="login-foot">
          登录即表示同意《服务条款》与《隐私政策》
          <br />© {new Date().getFullYear()} 伊梦分身 · 管理后台
        </div>
      </Card>
    </div>
  )
}

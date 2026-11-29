// 管理入口：作者与管理员都用这里登录，普通用户请走 /login
import React, { useEffect, useState } from 'react'
import { Alert, App, Button, Card, Form, Input, Space } from 'antd'
import {
  ArrowLeftOutlined,
  CrownOutlined,
  LockOutlined,
  UserOutlined,
} from '@ant-design/icons'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { accountToEmail } from '../lib/roles'

/** 登录后确认是不是管理岗（后台页面复用同一套服务端角色判断） */
export async function resolveStaffRole() {
  try {
    const { data, error } = await supabase.rpc('ym_role')
    if (!error && typeof data === 'string' && data !== 'guest') return data
  } catch {
    /* 未执行 schema_roles.sql 时忽略 */
  }
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return 'guest'
  const { data: prof } = await supabase
    .from('ym_profiles')
    .select('role, active')
    .eq('id', user.id)
    .maybeSingle()
  if (prof?.active === false) return 'disabled'
  return prof?.role || 'user'
}

export default function AuthorLogin({ session }) {
  const { message } = App.useApp()
  const navigate = useNavigate()
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!session) return
    let cancelled = false
    resolveStaffRole().then((role) => {
      if (!cancelled && (role === 'author' || role === 'admin')) {
        navigate('/author', { replace: true })
      }
    })
    return () => {
      cancelled = true
    }
  }, [session, navigate])

  const onFinish = async ({ account, password }) => {
    setLoading(true)
    try {
      const email = accountToEmail(account)
      const { data, error } = await supabase.auth.signInWithPassword({ email, password })
      if (error) throw error

      const role = await resolveStaffRole()
      if (role === 'disabled') {
        await supabase.auth.signOut()
        throw new Error('该账号已被停用')
      }
      if (role !== 'author' && role !== 'admin') {
        await supabase.auth.signOut()
        throw new Error('这不是管理岗账号，请从普通登录入口进入')
      }

      message.success(role === 'author' ? '作者身份校验通过' : '管理员身份校验通过')
      navigate('/author', { replace: true })
    } catch (error) {
      const msg = String(error?.message || '登录失败')
      message.error(/invalid login credentials/i.test(msg) ? '账号或密码不对' : msg)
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
            管
          </div>
          <div>
            <div className="login-brand-title">集梦Ai · 管理后台</div>
            <div className="login-brand-sub">作者与管理员入口</div>
          </div>
        </div>

        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 18, fontSize: 12 }}
          message="此入口仅限作者与管理员使用。普通用户请从首页登录。"
        />

        <Form layout="vertical" requiredMark={false} onFinish={onFinish}>
          <Form.Item name="account" rules={[{ required: true, message: '请输入账号' }]}>
            <Input
              size="large"
              prefix={<UserOutlined />}
              placeholder="账号（手机号或账号名）"
              autoComplete="username"
            />
          </Form.Item>
          <Form.Item name="password" rules={[{ required: true, message: '请输入密码' }]}>
            <Input.Password
              size="large"
              prefix={<LockOutlined />}
              placeholder="密码"
              autoComplete="current-password"
            />
          </Form.Item>
          <Space direction="vertical" style={{ width: '100%' }} size={10}>
            <Button
              type="primary"
              htmlType="submit"
              size="large"
              block
              loading={loading}
              icon={<CrownOutlined />}
            >
              进入后台
            </Button>
            <Link to="/login">
              <Button type="link" block icon={<ArrowLeftOutlined />}>
                返回普通登录
              </Button>
            </Link>
          </Space>
        </Form>

        <div className="login-foot" style={{ marginTop: 22 }}>
          作者可管理全部账号与模型密钥；管理员只能管理自己名下的普通用户
          <br />© {new Date().getFullYear()} 集梦Ai · 管理后台
        </div>
      </Card>
    </div>
  )
}

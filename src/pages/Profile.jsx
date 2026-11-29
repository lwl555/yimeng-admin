import React, { useEffect, useState } from 'react'
import { Card, Descriptions, Avatar, Tag, Button, Row, Col, Statistic, App, Divider } from 'antd'
import { UserOutlined, CrownOutlined, WalletOutlined, CalendarOutlined } from '@ant-design/icons'
import dayjs from 'dayjs'
import { supabase } from '../lib/supabase'

export default function Profile() {
  const { message } = App.useApp()
  const [user, setUser] = useState(null)
  const [profile, setProfile] = useState(null)
  const [points, setPoints] = useState(0)
  const [role, setRole] = useState('user')
  const [planActive, setPlanActive] = useState(null)

  useEffect(() => {
    ;(async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return
      setUser(user)
      const { data: p } = await supabase
        .from('ym_profiles')
        .select('*')
        .eq('id', user.id)
        .maybeSingle()
      setProfile(p)

      try {
        const { data: st } = await supabase.rpc('ym_my_status')
        const row = Array.isArray(st) ? st[0] : st
        if (row) {
          if (typeof row.role === 'string' && row.role) setRole(row.role)
          setPlanActive(row.plan_active === true)
        }
      } catch {
        /* 读取失败按普通用户处理 */
      }

      const { data: pr } = await supabase
        .from('ym_points_records')
        .select('type, amount')
        .eq('user_id', user.id)
      const bal = (pr || []).reduce((s, r) => {
        const n = Number(r.amount || 0)
        return r.type === 'consume' ? s - Math.abs(n) : s + n
      }, 0)
      setPoints(bal)
    })().catch((e) => message.error(e.message))
  }, [message])

  const isUser = role === 'user'

  const nickname =
    profile?.nickname || user?.user_metadata?.nickname || user?.email?.split('@')[0] || '用户'

  return (
    <>
      <div className="page-head">
        <div>
          <h2>个人中心</h2>
          <p>{isUser ? '账号信息与使用情况' : '账号信息、会员状态与积分概览'}</p>
        </div>
        {!isUser && (
          <Button type="primary" href="#/pricing">
            升级套餐
          </Button>
        )}
      </div>

      <Row gutter={[18, 18]}>
        <Col xs={24} lg={8}>
          <Card variant="borderless" style={{ textAlign: 'center' }}>
            <Avatar
              size={82}
              icon={<UserOutlined />}
              style={{ background: 'linear-gradient(135deg,#527199,#0c8ce9)', marginBottom: 14 }}
            />
            <div style={{ fontSize: 19, fontWeight: 650 }}>{nickname}</div>
            <div style={{ color: '#8a94a6', fontSize: 13, marginBottom: 10 }}>
              {user?.email || user?.phone || '—'}
            </div>
            {isUser ? (
              <Tag color={planActive === false ? 'red' : 'green'}>
                {planActive === false ? '服务已暂停' : '服务正常'}
              </Tag>
            ) : (
              <Tag color="gold" icon={<CrownOutlined />}>
                {profile?.vip_level && profile.vip_level !== 'none' ? profile.vip_level : '免费版'}
              </Tag>
            )}
            <Divider style={{ margin: '18px 0' }} />
            <Row>
              <Col span={12}>
                <Statistic title="积分余额" value={points} />
              </Col>
              <Col span={12}>
                <Statistic
                  title="注册时间"
                  value={user?.created_at ? dayjs(user.created_at).format('YYYY-MM-DD') : '—'}
                  valueStyle={{ fontSize: 16 }}
                />
              </Col>
            </Row>
          </Card>
        </Col>

        <Col xs={24} lg={16}>
          <Card title="账号信息" variant="borderless">
            <Descriptions column={1} labelStyle={{ width: 140 }}>
              <Descriptions.Item label="用户 ID">
                <span style={{ fontSize: 12, fontFamily: 'monospace' }}>{user?.id || '—'}</span>
              </Descriptions.Item>
              <Descriptions.Item label="邮箱">{user?.email || '未绑定'}</Descriptions.Item>
              <Descriptions.Item label="手机号">{user?.phone || '未绑定'}</Descriptions.Item>
              {!isUser && (
                <>
                  <Descriptions.Item label="会员等级">
                    {profile?.vip_level && profile.vip_level !== 'none' ? (
                      <Tag color="gold">{profile.vip_level}</Tag>
                    ) : (
                      <Tag>免费版</Tag>
                    )}
                  </Descriptions.Item>
                  <Descriptions.Item label="会员到期">
                    {profile?.vip_expire_at
                      ? dayjs(profile.vip_expire_at).format('YYYY-MM-DD')
                      : '—'}
                  </Descriptions.Item>
                </>
              )}
              {isUser && (
                <Descriptions.Item label="服务状态">
                  {planActive === false ? (
                    <Tag color="red">服务已暂停，请联系管理员</Tag>
                  ) : (
                    <Tag color="green">正常</Tag>
                  )}
                </Descriptions.Item>
              )}
              <Descriptions.Item label="最后登录">
                {user?.last_sign_in_at
                  ? dayjs(user.last_sign_in_at).format('YYYY-MM-DD HH:mm')
                  : '—'}
              </Descriptions.Item>
            </Descriptions>
          </Card>

          <Card title="快捷入口" variant="borderless" style={{ marginTop: 18 }}>
            <Row gutter={[12, 12]}>
              <Col xs={12} md={6}>
                <Button block icon={<WalletOutlined />} href="#/profile/points">
                  积分明细
                </Button>
              </Col>
              {!isUser && (
                <Col xs={12} md={6}>
                  <Button block icon={<CrownOutlined />} href="#/pricing">
                    套餐充值
                  </Button>
                </Col>
              )}
              <Col xs={12} md={6}>
                <Button block icon={<UserOutlined />} href="#/account">
                  账号绑定
                </Button>
              </Col>
              <Col xs={12} md={6}>
                <Button block icon={<CalendarOutlined />} href="#/tasks">
                  任务管理
                </Button>
              </Col>
            </Row>
          </Card>
        </Col>
      </Row>
    </>
  )
}

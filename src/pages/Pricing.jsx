import React, { useEffect, useState } from 'react'
import { Card, Row, Col, Button, Tag, Modal, App, QRCode, Space, Alert, Segmented } from 'antd'
import { CheckCircleFilled, CrownOutlined, ThunderboltOutlined } from '@ant-design/icons'
import dayjs from 'dayjs'
import { supabase } from '../lib/supabase'

// 套餐配置：存在 Supabase plans 表里，这里提供默认值
const DEFAULT_PLANS = [
  {
    id: 'basic',
    name: '基础版',
    price: 29,
    days: 30,
    points: 3000,
    features: ['3 个自动回复任务', '微信 / 企微支持', '标准视觉识别', '7×12 小时支持'],
  },
  {
    id: 'pro',
    name: '专业版',
    price: 99,
    days: 30,
    points: 12000,
    recommended: true,
    features: ['10 个自动回复任务', '全平台支持（含 WhatsApp）', '优先视觉识别队列', '知识库与工作流', '专属客服'],
  },
  {
    id: 'enterprise',
    name: '企业版',
    price: 399,
    days: 30,
    points: 60000,
    features: ['不限任务数量', '私有部署选项', '专属模型通道', '企业微信深度集成', '1 对 1 技术支持'],
  },
]

const POINT_PACKS = [
  { id: 'p1000', points: 1000, price: 9.9 },
  { id: 'p5000', points: 5000, price: 39 },
  { id: 'p12000', points: 12000, price: 79 },
  { id: 'p30000', points: 30000, price: 169 },
]

export default function Pricing() {
  const { message } = App.useApp()
  const [plans, setPlans] = useState(DEFAULT_PLANS)
  const [tab, setTab] = useState('vip')
  const [paying, setPaying] = useState(null)
  const [orderNo, setOrderNo] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    ;(async () => {
      const { data } = await supabase.from('ym_plans').select('*').eq('active', true)
      if (data && data.length) {
        setPlans(
          data.map((p) => ({
            ...p,
            features: Array.isArray(p.features) ? p.features : [],
            recommended: p.recommended,
          }))
        )
      }
    })()
  }, [])

  // 发起支付：创建订单，展示二维码
  const startPay = async (item, kind) => {
    setPaying({ item, kind })
    setOrderNo('')
    const { data: { user } } = await supabase.auth.getUser()
    const orderId = 'YM' + Date.now() + Math.floor(Math.random() * 900 + 100)
    const { error } = await supabase.from('ym_orders').insert({
      user_id: user.id,
      order_no: orderId,
      product_type: kind,
      product_id: item.id,
      product_name: item.name || `${item.points} 积分`,
      amount: item.price,
      status: 'pending',
    })
    if (error) {
      message.error('创建订单失败：' + error.message)
      setNotice('创建订单失败，请检查 Supabase orders 表是否已创建')
      return
    }
    setOrderNo(orderId)
    setNotice(
      '演示环境：真实支付需接入你的支付网关（微信支付/支付宝）生成二维码，并由服务端回调执行到账逻辑。当前可点击下方按钮模拟到账，验证积分/会员是否正确更新。'
    )
  }

  // 模拟支付到账（真实环境由服务端支付回调执行同样逻辑）
  const simulatePaid = async () => {
    if (!orderNo || !paying) return
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      message.warning('登录已过期，请重新登录')
      return
    }

    const { error: oErr } = await supabase
      .from('ym_orders')
      .update({ status: 'paid', paid_at: new Date().toISOString() })
      .eq('order_no', orderNo)
      .eq('user_id', user.id)
    if (oErr) {
      message.error('更新订单失败：' + oErr.message)
      return
    }

    if (paying.kind === 'points') {
      const { error } = await supabase.from('ym_points_records').insert({
        user_id: user.id,
        type: 'recharge',
        amount: paying.item.points,
        remark: `购买积分包 ${paying.item.points}（${orderNo}）`,
      })
      if (error) {
        message.error('发放积分失败：' + error.message)
        return
      }
    } else {
      const expire = dayjs().add(paying.item.days || 30, 'day').toISOString()
      // profile 由注册触发器创建，这里用 update（upsert 需要 insert 策略）
      const { error: pErr } = await supabase
        .from('ym_profiles')
        .update({ vip_level: paying.item.id, vip_expire_at: expire })
        .eq('id', user.id)
      if (pErr) {
        message.error('开通会员失败：' + pErr.message)
        return
      }
      if (paying.item.points) {
        await supabase.from('ym_points_records').insert({
          user_id: user.id,
          type: 'gift',
          amount: paying.item.points,
          remark: `开通${paying.item.name}赠送`,
        })
      }
    }
    message.success('支付已到账，权益已开通')
    setPaying(null)
  }

  const PlanCard = ({ p }) => (
    <Card
      className={`plan-card ${p.recommended ? 'recommended' : ''}`}
      style={{ height: '100%' }}
      title={
        <Space>
          <CrownOutlined style={{ color: '#527199' }} />
          <span>{p.name}</span>
          {p.recommended && <Tag color="gold">推荐</Tag>}
        </Space>
      }
    >
      <div className="plan-price">
        ¥{p.price}
        <small> / {p.days} 天</small>
      </div>
      <div style={{ color: '#8a94a6', fontSize: 13 }}>
        赠 {p.points} 积分
      </div>
      <ul className="plan-features">
        {(p.features || []).map((f, i) => (
          <li key={i}>
            <CheckCircleFilled style={{ color: '#52c41a', marginRight: 8 }} />
            {f}
          </li>
        ))}
      </ul>
      <Button
        type={p.recommended ? 'primary' : 'default'}
        block
        size="large"
        onClick={() => startPay(p, 'vip')}
      >
        立即开通
      </Button>
    </Card>
  )

  return (
    <>
      <div className="page-head">
        <div>
          <h2>套餐与充值</h2>
          <p>开通会员或购买积分，解锁更多自动回复能力</p>
        </div>
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { label: '会员套餐', value: 'vip' },
            { label: '积分包', value: 'points' },
          ]}
        />
      </div>

      {tab === 'vip' ? (
        <Row gutter={[18, 18]}>
          {plans.map((p) => (
            <Col xs={24} md={8} key={p.id}>
              <PlanCard p={p} />
            </Col>
          ))}
        </Row>
      ) : (
        <Row gutter={[18, 18]}>
          {POINT_PACKS.map((pk) => (
            <Col xs={24} sm={12} md={6} key={pk.id}>
              <Card className="plan-card" style={{ textAlign: 'center' }}>
                <ThunderboltOutlined style={{ fontSize: 30, color: '#527199' }} />
                <div className="plan-price">¥{pk.price}</div>
                <div style={{ color: '#4a5568', fontSize: 14, marginBottom: 16 }}>
                  {pk.points} 积分
                </div>
                <Button type="primary" block onClick={() => startPay(pk, 'points')}>
                  购买
                </Button>
              </Card>
            </Col>
          ))}
        </Row>
      )}

      <Alert
        style={{ marginTop: 20 }}
        type="info"
        showIcon
        message="关于充值"
        description="当前为复刻版管理后台，支付流程界面已完整还原。真实收款需要你在后端接入自己的微信支付/支付宝商户号，并配置支付回调自动开通会员或发放积分。"
      />

      <Modal
        title="扫码支付"
        open={!!paying}
        onCancel={() => setPaying(null)}
        footer={null}
        width={420}
      >
        <div style={{ textAlign: 'center', padding: '16px 0' }}>
          <div style={{ fontSize: 15, marginBottom: 4 }}>
            {paying?.item?.name || `${paying?.item?.points} 积分`}
          </div>
          <div style={{ fontSize: 26, fontWeight: 700, color: '#527199', marginBottom: 14 }}>
            ¥{paying?.item?.price}
          </div>
          {orderNo ? (
            <>
              <QRCode
                value={`pay://order/${orderNo}`}
                size={180}
                bordered
                style={{ padding: 8, background: '#fff' }}
              />
              <div style={{ fontSize: 12, color: '#8a94a6', marginTop: 10 }}>
                订单号：{orderNo}
              </div>
            </>
          ) : (
            <div style={{ padding: 30 }}>正在创建订单…</div>
          )}
          {notice && (
            <Alert
              style={{ marginTop: 16, textAlign: 'left', fontSize: 12 }}
              type="warning"
              message={notice}
            />
          )}
          {orderNo && (
            <Button
              type="primary"
              block
              style={{ marginTop: 14 }}
              onClick={simulatePaid}
            >
              模拟支付成功（仅演示）
            </Button>
          )}
        </div>
      </Modal>
    </>
  )
}

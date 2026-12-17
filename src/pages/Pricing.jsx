import React, { useEffect, useState } from 'react'
import { Card, Row, Col, Button, Tag, Modal, App, QRCode, Space, Alert, Segmented } from 'antd'
import { CheckCircleFilled, CrownOutlined, ThunderboltOutlined } from '@ant-design/icons'
import { supabase } from '../lib/supabase'

// 套餐配置：存在 Supabase ym_plans 表里，这里提供默认值
// 现在只有一档：每月 19.9 的服务器与模型服务费。
// 模型密钥由平台统一提供，所以不再按功能分级收费。
const DEFAULT_PLANS = [
  {
    id: 'monthly',
    name: '月度服务',
    price: 19.9,
    days: 30,
    points: 0,
    recommended: true,
    features: [
      '桌面客户端全部功能',
      '微信 / 企业微信 / 抖音 / 小红书 / 快手等平台接管',
      '平台统一提供模型服务，无需自己申请 Key',
      '按算力计费，余额与扣费明细随时可查',
      '在线设备管理与随时吊销',
      '版本更新自动提醒',
    ],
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
    setNotice('下单后请联系客服完成支付，到账由服务端确认，页面不会自动开通权益。')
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
      {p.points > 0 && (
        <div style={{ color: '#8a94a6', fontSize: 13 }}>赠 {p.points} 积分</div>
      )}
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
          <h2>服务订阅</h2>
          <p>按月订阅，包含桌面客户端全部功能与平台模型服务</p>
        </div>
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { label: '月度订阅', value: 'vip' },
            { label: '积分包', value: 'points' },
          ]}
        />
      </div>

      {tab === 'vip' ? (
        <div style={{ display: 'flex', justifyContent: 'center' }}>
          {plans.map((p) => (
            <div key={p.id} style={{ width: '100%', maxWidth: 480 }}>
              <PlanCard p={p} />
            </div>
          ))}
        </div>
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
        description="下单后请联系客服完成支付，到账由服务端确认，页面不会自动开通权益。请勿相信任何“模拟到账”的说法。"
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
        </div>
      </Modal>
    </>
  )
}

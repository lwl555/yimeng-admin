// 管理员后台的续费提醒
//
// 只对「管理员」弹，作者不弹（作者不受订阅限制）。
// 剩余 7 天内或已过期时，登录后台会弹一次。
import React, { useEffect, useState } from 'react'
import { Alert, App, Button, Modal, Progress, Space, Tag, Typography } from 'antd'
import { ClockCircleOutlined, WarningOutlined } from '@ant-design/icons'
import { supabase } from '../lib/supabase'

const { Text, Paragraph } = Typography

/** 兜底月费（元）：优先读 ym_plans 里上架的月度套餐 */
export const MONTHLY_FEE = 19.9

export default function RenewalNotice() {
  const { message } = App.useApp()
  const [open, setOpen] = useState(false)
  const [daysLeft, setDaysLeft] = useState(0)
  const [expireAt, setExpireAt] = useState(null)
  const [role, setRole] = useState(null)
  const [fee, setFee] = useState(MONTHLY_FEE)

  // 价格以定价管理里的 ym_plans 为准，改价后弹窗跟着变
  useEffect(() => {
    let cancelled = false
    supabase
      .from('ym_plans')
      .select('price, days')
      .eq('active', true)
      .order('sort', { ascending: true })
      .limit(1)
      .then(({ data }) => {
        if (cancelled) return
        const p = data && data[0]
        if (p && Number(p.price) > 0) setFee(Number(p.price))
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    supabase
      .rpc('ym_my_status')
      .then(({ data, error }) => {
        if (cancelled || error) return
        const row = Array.isArray(data) ? data[0] : data
        if (!row) return
        // 作者不受限制，不打扰
        if (row.role === 'author') return
        const days = row.plan_days_left === null ? null : Number(row.plan_days_left)
        if (days === null) return
        setRole(row.role)
        setDaysLeft(days)
        setExpireAt(row.plan_expire_at)
        if (days <= 7) setOpen(true)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  const expired = daysLeft <= 0

  return (
    <Modal
      open={open}
      onCancel={() => setOpen(false)}
      footer={[
        <Button key="ok" type="primary" onClick={() => setOpen(false)}>
          {expired ? '我知道了' : '稍后提醒'}
        </Button>,
      ]}
      width={480}
      title={
        <Space>
          {expired ? (
            <WarningOutlined style={{ color: '#cf1322' }} />
          ) : (
            <ClockCircleOutlined style={{ color: '#d48806' }} />
          )}
          <span>{expired ? '服务已到期' : '服务即将到期'}</span>
        </Space>
      }
    >
      <Space direction="vertical" size={16} style={{ width: '100%' }}>
        {expired ? (
          <Alert
            type="error"
            showIcon
            message="你的账号和名下所有用户已暂停使用"
            description="客户端无法启动引擎，员工也无法继续使用。续费后立即恢复，不需要重新安装。"
          />
        ) : (
          <Alert
            type="warning"
            showIcon
            message={`还有 ${daysLeft} 天到期`}
            description={`到期时间：${expireAt ? new Date(expireAt).toLocaleString('zh-CN') : '-'}。到期后账号和名下所有用户会同时暂停。`}
          />
        )}

        <div>
          <Text type="secondary" style={{ fontSize: 12 }}>
            本期进度
          </Text>
          <Progress
            percent={Math.max(0, Math.min(100, Math.round((daysLeft / 30) * 100)))}
            status={expired ? 'exception' : daysLeft <= 3 ? 'active' : 'normal'}
            format={() => (expired ? '已到期' : `${daysLeft} / 30 天`)}
          />
        </div>

        <div
          style={{
            padding: '14px 16px',
            borderRadius: 10,
            background: '#f6f8fb',
            border: '1px solid #e8eef6',
          }}
        >
          <Space direction="vertical" size={6} style={{ width: '100%' }}>
            <Space>
              <Text strong style={{ fontSize: 20, color: '#2f7ff0' }}>
                ¥{fee}
              </Text>
              <Text type="secondary">/ 月</Text>
              <Tag color="blue">服务器与模型服务费</Tag>
            </Space>
            <Paragraph type="secondary" style={{ margin: 0, fontSize: 12.5, lineHeight: 1.7 }}>
              {role === 'admin'
                ? '管理员续费后，名下所有普通用户自动同步延期，不需要逐个开通。'
                : '单人账号续费后立即恢复，额度从到期日往后累加。'}
            </Paragraph>
          </Space>
        </div>

        <div style={{ textAlign: 'center' }}>
          <img
            src={`${import.meta.env.BASE_URL}contact/wechat-qr.jpg`}
            alt="客服微信二维码"
            style={{
              width: 176,
              borderRadius: 12,
              border: '1px solid #e8eef6',
              display: 'block',
              margin: '0 auto 8px',
            }}
          />
          <Text type="secondary" style={{ fontSize: 12 }}>
            扫码添加客服续费，付款后立即开通
          </Text>
        </div>

        <Paragraph type="secondary" style={{ margin: 0, fontSize: 12.5, lineHeight: 1.8 }}>
          添加时请备注你的账号，方便对账。付款后无需重启程序，客户端会在几分钟内自动恢复；
          如果长时间未恢复，退出重新登录一次即可。
        </Paragraph>
      </Space>
    </Modal>
  )
}

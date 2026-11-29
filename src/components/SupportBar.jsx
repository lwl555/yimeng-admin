import React, { useEffect, useState } from 'react'
import { Alert, Space, Typography } from 'antd'
import { SafetyCertificateOutlined } from '@ant-design/icons'
import dayjs from 'dayjs'
import { supabase } from '../lib/supabase'

const { Text } = Typography

const fmt = (v) => (v ? dayjs(v).format('YYYY-MM-DD') : '—')
const days = (v) => (v ? dayjs(v).startOf('day').diff(dayjs().startOf('day'), 'day') : null)

/**
 * 管理员后台顶部的在保条：
 *   售后在保 / 服务器在保 / 服务器费到期，到期或 7 天内变红。
 * 作者不显示（作者不受限）。
 */
export default function SupportBar() {
  const [me, setMe] = useState(null)

  useEffect(() => {
    let cancelled = false
    supabase
      .rpc('ym_my_compute')
      .then(({ data }) => {
        if (cancelled) return
        const row = Array.isArray(data) ? data[0] : data
        setMe(row || null)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  if (!me || me.role !== 'admin') return null

  const supportLeft = days(me.support_until)
  const serverLeft = days(me.server_until)
  const planLeft = days(me.plan_expire_at)
  const danger =
    (supportLeft !== null && supportLeft <= 7) ||
    (serverLeft !== null && serverLeft <= 7) ||
    (planLeft !== null && planLeft <= 7)

  const label = (v, left) => {
    if (!v) return '未设置'
    if (left === null) return fmt(v)
    if (left < 0) return `${fmt(v)}（已过期 ${Math.abs(left)} 天）`
    return `${fmt(v)}（剩 ${left} 天）`
  }

  return (
    <Alert
      type={danger ? 'error' : 'info'}
      showIcon
      icon={<SafetyCertificateOutlined />}
      style={{ margin: '12px 24px 0' }}
      message={
        <Space wrap split={<span style={{ color: '#d9d9d9' }}>|</span>}>
          <span>
            售后在保：<Text strong>{label(me.support_until, supportLeft)}</Text>
          </span>
          <span>
            服务器在保：<Text strong>{label(me.server_until, serverLeft)}</Text>
          </span>
          <span>
            服务器费到期：<Text strong>{label(me.plan_expire_at, planLeft)}</Text>
          </span>
        </Space>
      }
      description={
        danger
          ? '已到期或即将到期，请联系平台续费；到期后账号和名下所有用户会一起停服。'
          : '在保期内由平台负责售后与服务器维护。'
      }
    />
  )
}

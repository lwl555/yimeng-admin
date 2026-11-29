import React, { useEffect, useState } from 'react'
import { Space, Tag, Tooltip } from 'antd'
import { UserOutlined, ClockCircleOutlined, ThunderboltOutlined } from '@ant-design/icons'
import { supabase } from '../lib/supabase'

const ROLE_LABEL = {
  author: '作者',
  admin: '管理员',
  user: '普通用户',
}

const ROLE_COLOR = {
  author: 'gold',
  admin: 'blue',
  user: 'default',
}

function formatExpire(row) {
  if (!row) return '加载中'
  if (row.role === 'author') return '不限'
  if (row.plan_active === false || row.plan_active === null) return '已到期'
  if (typeof row.plan_days_left === 'number') return `剩余 ${row.plan_days_left} 天`
  return row.plan_expire_at ? new Date(row.plan_expire_at).toLocaleDateString('zh-CN') : '未开通'
}

function formatQuota(row) {
  if (!row) return '-'
  const limit = Number(row.quota_seconds_per_day || 0)
  if (!limit) return '不限'
  const used = Number(row.used_seconds_today || 0)
  const hours = (n) => (n / 3600).toFixed(1)
  return `${hours(used)} / ${hours(limit)} 小时`
}

/**
 * 当前登录账号信息条。
 * 数据来自 Supabase Auth + ym_my_status（服务端权威），任何一项失败都不阻塞页面。
 */
export default function AccountBadge({ dark = false }) {
  const [state, setState] = useState({ email: '', row: null, error: '' })

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      try {
        const { data: auth } = await supabase.auth.getUser()
        const email = auth?.user?.email || ''
        let row = null
        let error = ''
        try {
          const { data, error: rpcError } = await supabase.rpc('ym_my_status')
          if (rpcError) error = rpcError.message
          else row = Array.isArray(data) ? data[0] : data
        } catch (e) {
          error = e?.message || String(e)
        }
        if (!cancelled) setState({ email, row, error })
      } catch (e) {
        if (!cancelled) setState({ email: '', row: null, error: e?.message || String(e) })
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [])

  const { email, row, error } = state
  const role = row?.role || 'user'
  const textColor = dark ? 'rgba(255,255,255,.82)' : '#5b6577'

  return (
    <Space size={8} wrap style={{ color: textColor, fontSize: 12 }}>
      <Space size={4}>
        <UserOutlined />
        <span style={{ fontFamily: 'monospace' }}>{email || '未登录'}</span>
      </Space>
      <Tag color={ROLE_COLOR[role] || 'default'} style={{ marginInlineEnd: 0 }}>
        {ROLE_LABEL[role] || role}
      </Tag>
      {row?.account_active === false && <Tag color="red">已停用</Tag>}
      {role === 'user' ? (
        // 普通用户不接触付费：只看服务是否正常，不显示到期日
        <Space size={4}>
          <ClockCircleOutlined />
          <span>
            {!row
              ? '加载中'
              : row.plan_active === false || row.plan_active === null
                ? '服务已暂停，联系管理员'
                : '服务正常'}
          </span>
        </Space>
      ) : (
        <Tooltip title={row?.plan_expire_at ? `到期时间：${row.plan_expire_at}` : '无到期时间'}>
          <Space size={4}>
            <ClockCircleOutlined />
            <span>{formatExpire(row)}</span>
          </Space>
        </Tooltip>
      )}
      <Tooltip title="按在线时长计算的今日配额">
        <Space size={4}>
          <ThunderboltOutlined />
          <span>{formatQuota(row)}</span>
        </Space>
      </Tooltip>
      {error && (
        <Tooltip title={`状态读取失败：${error}`}>
          <Tag color="warning">状态未知</Tag>
        </Tooltip>
      )}
    </Space>
  )
}

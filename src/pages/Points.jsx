import React, { useEffect, useState } from 'react'
import { Card, Statistic, Table, Tag, Button, Space, Empty, App } from 'antd'
import { WalletOutlined, ThunderboltOutlined, ReloadOutlined } from '@ant-design/icons'
import dayjs from 'dayjs'
import { supabase } from '../lib/supabase'

const TYPE_MAP = {
  consume: { color: 'red', text: '消耗' },
  recharge: { color: 'green', text: '充值' },
  gift: { color: 'blue', text: '赠送' },
  refund: { color: 'orange', text: '退还' },
}

export default function Points() {
  const { message } = App.useApp()
  const [records, setRecords] = useState([])
  const [loading, setLoading] = useState(true)
  const [summary, setSummary] = useState({ balance: 0, total: 0, used: 0 })

  const load = async () => {
    setLoading(true)
    try {
      const { data, error } = await supabase
        .from('ym_points_records')
        .select('*')
        .order('created_at', { ascending: false })
      if (error) message.error(error.message)
      const list = data || []
      setRecords(list)
      const recharge = list.filter((r) => r.type === 'recharge' || r.type === 'gift')
        .reduce((s, r) => s + Number(r.amount || 0), 0)
      const used = list.filter((r) => r.type === 'consume')
        .reduce((s, r) => s + Math.abs(Number(r.amount || 0)), 0)
      setSummary({ balance: recharge - used, total: recharge, used })
    } catch (e) {
      message.error('加载失败：' + (e?.message || e))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  const columns = [
    {
      title: '类型',
      dataIndex: 'type',
      width: 110,
      render: (v) => {
        const t = TYPE_MAP[v] || { color: 'default', text: v }
        return <Tag color={t.color}>{t.text}</Tag>
      },
    },
    {
      title: '变动',
      dataIndex: 'amount',
      width: 120,
      render: (v) => {
        const n = Number(v)
        return (
          <span style={{ color: n >= 0 ? '#52c41a' : '#ff4d4f', fontWeight: 600 }}>
            {n >= 0 ? '+' : ''}{n}
          </span>
        )
      },
    },
    { title: '说明', dataIndex: 'remark', render: (v) => v || '—' },
    {
      title: '时间',
      dataIndex: 'created_at',
      width: 180,
      render: (v) => (v ? dayjs(v).format('YYYY-MM-DD HH:mm') : '—'),
    },
  ]

  return (
    <>
      <div className="page-head">
        <div>
          <h2>积分明细</h2>
          <p>查看积分余额、充值与消耗记录</p>
        </div>
        <Space>
          <Button icon={<ReloadOutlined />} onClick={load}>刷新</Button>
          <Button type="primary" href="#/pricing">充值积分</Button>
        </Space>
      </div>

      <div className="points-summary">
        <Card className="stat-card">
          <Statistic
            title="当前余额"
            value={summary.balance}
            prefix={<WalletOutlined style={{ color: '#527199' }} />}
            suffix="积分"
          />
        </Card>
        <Card className="stat-card">
          <Statistic
            title="累计获得"
            value={summary.total}
            prefix={<ThunderboltOutlined style={{ color: '#52c41a' }} />}
            suffix="积分"
          />
        </Card>
        <Card className="stat-card">
          <Statistic title="累计消耗" value={summary.used} suffix="积分" />
        </Card>
      </div>

      <Card variant="borderless" styles={{ body: { padding: 0 } }}>
        <Table
          rowKey="id"
          loading={loading}
          columns={columns}
          dataSource={records}
          pagination={{ pageSize: 15, hideOnSinglePage: true }}
          locale={{ emptyText: <Empty description="暂无积分记录" /> }}
        />
      </Card>
    </>
  )
}

import React, { useEffect, useState } from 'react'
import { Card, Table, Tag, Button, Space, Select, Input, Alert, Typography, Statistic, Row, Col } from 'antd'
import { ReloadOutlined, SearchOutlined } from '@ant-design/icons'
import dayjs from 'dayjs'
import { supabase } from '../lib/supabase'

const { Text } = Typography

const PLATFORM_LABEL = { wechat: '微信', douyin: '抖音' }
const PLATFORM_COLOR = { wechat: 'green', douyin: 'magenta' }
const STATUS_LABEL = { sent: '已回复', skipped: '已跳过', error: '失败' }
const STATUS_COLOR = { sent: 'green', skipped: 'default', error: 'red' }

const PAGE_SIZE = 20

export default function ReplyLogs() {
  const [rows, setRows] = useState([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [platform, setPlatform] = useState('all')
  const [status, setStatus] = useState('all')
  const [keyword, setKeyword] = useState('')
  const [search, setSearch] = useState('')
  const [stats, setStats] = useState({ sent: 0, skipped: 0, error: 0 })

  const load = async (nextPage = page) => {
    setLoading(true)
    try {
      const {
        data: { user }
      } = await supabase.auth.getUser()
      if (!user) return

      let q = supabase
        .from('ym_reply_logs')
        .select('*', { count: 'exact' })
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })

      if (platform !== 'all') q = q.eq('platform', platform)
      if (status !== 'all') q = q.eq('status', status)
      if (search) q = q.or(`peer.ilike.%${search}%,incoming.ilike.%${search}%`)

      const from = (nextPage - 1) * PAGE_SIZE
      const { data, count, error } = await q.range(from, from + PAGE_SIZE - 1)
      if (error) throw error
      setRows(data || [])
      setTotal(count || 0)
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  const loadStats = async () => {
    try {
      const {
        data: { user }
      } = await supabase.auth.getUser()
      if (!user) return
      const since = dayjs().subtract(7, 'day').toISOString()
      const { data } = await supabase
        .from('ym_reply_logs')
        .select('status')
        .eq('user_id', user.id)
        .gte('created_at', since)
      const s = { sent: 0, skipped: 0, error: 0 }
      for (const r of data || []) {
        if (s[r.status] !== undefined) s[r.status] += 1
      }
      setStats(s)
    } catch {
      /* 统计失败不影响列表 */
    }
  }

  useEffect(() => {
    load(1)
    setPage(1)
  }, [platform, status, search])

  useEffect(() => {
    loadStats()
  }, [])

  const columns = [
    {
      title: '时间',
      dataIndex: 'created_at',
      width: 150,
      render: (v) => (v ? dayjs(v).format('MM-DD HH:mm:ss') : '-')
    },
    {
      title: '平台',
      dataIndex: 'platform',
      width: 80,
      render: (v) => (
        <Tag color={PLATFORM_COLOR[v] || 'default'}>{PLATFORM_LABEL[v] || v || '-'}</Tag>
      )
    },
    {
      title: '对方',
      dataIndex: 'peer',
      width: 120,
      ellipsis: true,
      render: (v) => v || <Text type="secondary">-</Text>
    },
    {
      title: '收到',
      dataIndex: 'incoming',
      ellipsis: true,
      render: (v) => v || <Text type="secondary">-</Text>
    },
    {
      title: '回复',
      dataIndex: 'reply',
      ellipsis: true,
      render: (v) => v || <Text type="secondary">-</Text>
    },
    {
      title: '状态',
      dataIndex: 'status',
      width: 90,
      render: (v, row) => (
        <Space direction="vertical" size={0}>
          <Tag color={STATUS_COLOR[v] || 'default'}>{STATUS_LABEL[v] || v || '-'}</Tag>
          {row.reason && (
            <Text type="secondary" style={{ fontSize: 12 }}>
              {row.reason}
            </Text>
          )}
        </Space>
      )
    }
  ]

  return (
    <div>
      <Row gutter={12} style={{ marginBottom: 16 }}>
        {[
          { key: 'sent', label: '已回复（近 7 天）', color: '#389e0d' },
          { key: 'skipped', label: '已跳过（近 7 天）', color: '#8c8c8c' },
          { key: 'error', label: '失败（近 7 天）', color: '#cf1322' }
        ].map((it) => (
          <Col xs={24} sm={8} key={it.key}>
            <Card size="small">
              <Statistic
                title={it.label}
                value={stats[it.key]}
                valueStyle={{ color: it.color, fontSize: 26 }}
              />
            </Card>
          </Col>
        ))}
      </Row>

      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        message="这里只存摘要，不是完整聊天记录"
        description="每条只保留收到和回复的前 60 字，30 天后自动清理，每人最多保留 2000 条，避免占云端空间。完整对话请直接在微信/抖音里看。"
      />

      <Card
        title="回复记录"
        extra={
          <Space wrap>
            <Select
              value={platform}
              onChange={setPlatform}
              style={{ width: 110 }}
              options={[
                { value: 'all', label: '全部平台' },
                { value: 'wechat', label: '微信' },
                { value: 'douyin', label: '抖音' }
              ]}
            />
            <Select
              value={status}
              onChange={setStatus}
              style={{ width: 120 }}
              options={[
                { value: 'all', label: '全部状态' },
                { value: 'sent', label: '已回复' },
                { value: 'skipped', label: '已跳过' },
                { value: 'error', label: '失败' }
              ]}
            />
            <Input
              allowClear
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              onPressEnter={() => setSearch(keyword.trim())}
              placeholder="搜名字或内容"
              prefix={<SearchOutlined />}
              style={{ width: 160 }}
            />
            <Button
              onClick={() => {
                setSearch(keyword.trim())
                load(1)
                setPage(1)
                loadStats()
              }}
            >
              查询
            </Button>
            <Button icon={<ReloadOutlined />} onClick={() => load(page)}>
              刷新
            </Button>
          </Space>
        }
      >
        <Table
          rowKey="id"
          size="small"
          loading={loading}
          columns={columns}
          dataSource={rows}
          pagination={{
            current: page,
            pageSize: PAGE_SIZE,
            total,
            showSizeChanger: false,
            showTotal: (t) => `共 ${t} 条`,
            onChange: (p) => {
              setPage(p)
              load(p)
            }
          }}
        />
      </Card>
    </div>
  )
}

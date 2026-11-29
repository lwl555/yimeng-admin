import React, { useEffect, useState } from 'react'
import { Card, Row, Col, Statistic, Table, Tag, Button, Empty, App } from 'antd'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts'
import { ReloadOutlined, MessageOutlined, CheckCircleOutlined, ClockCircleOutlined } from '@ant-design/icons'
import dayjs from 'dayjs'
import { supabase } from '../lib/supabase'

export default function Reports() {
  const { message } = App.useApp()
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [chart, setChart] = useState([])
  const [stats, setStats] = useState({ total: 0, success: 0, avgMs: 0 })

  const load = async () => {
    setLoading(true)
    try {
      const { data } = await supabase
        .from('ym_run_reports')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(200)
      const list = data || []
      setRows(list)

      // 近 7 天趋势
      const days = Array.from({ length: 7 }).map((_, i) =>
        dayjs().subtract(6 - i, 'day').format('MM-DD')
      )
      const chartData = days.map((d) => ({
        day: d,
        count: list.filter((r) => dayjs(r.created_at).format('MM-DD') === d).length,
      }))
      setChart(chartData)

      const success = list.filter((r) => r.status === 'success').length
      const avgMs =
        list.length > 0
          ? Math.round(list.reduce((s, r) => s + (Number(r.duration_ms) || 0), 0) / list.length)
          : 0
      setStats({ total: list.length, success, avgMs })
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
    { title: '任务', dataIndex: 'task_name', render: (v) => v || '—' },
    {
      title: '结果',
      dataIndex: 'status',
      width: 100,
      render: (v) => (
        <Tag color={v === 'success' ? 'green' : v === 'failed' ? 'red' : 'default'}>
          {v === 'success' ? '成功' : v === 'failed' ? '失败' : v}
        </Tag>
      ),
    },
    {
      title: '耗时',
      dataIndex: 'duration_ms',
      width: 110,
      render: (v) => (v ? `${(v / 1000).toFixed(1)}s` : '—'),
    },
    {
      title: '说明',
      dataIndex: 'summary',
      render: (v) => v || '—',
    },
    {
      title: '时间',
      dataIndex: 'created_at',
      width: 170,
      render: (v) => (v ? dayjs(v).format('MM-DD HH:mm') : '—'),
    },
  ]

  return (
    <>
      <div className="page-head">
        <div>
          <h2>运行报告</h2>
          <p>任务执行统计、成功率与耗时趋势</p>
        </div>
        <Button icon={<ReloadOutlined />} onClick={load}>刷新</Button>
      </div>

      <Row gutter={[18, 18]} style={{ marginBottom: 18 }}>
        <Col xs={24} md={8}>
          <Card className="stat-card">
            <Statistic title="执行总次数" value={stats.total} prefix={<MessageOutlined style={{ color: '#527199' }} />} />
          </Card>
        </Col>
        <Col xs={24} md={8}>
          <Card className="stat-card">
            <Statistic
              title="成功率"
              value={stats.total ? Math.round((stats.success / stats.total) * 100) : 0}
              suffix="%"
              prefix={<CheckCircleOutlined style={{ color: '#52c41a' }} />}
            />
          </Card>
        </Col>
        <Col xs={24} md={8}>
          <Card className="stat-card">
            <Statistic
              title="平均耗时"
              value={(stats.avgMs / 1000).toFixed(1)}
              suffix="秒"
              prefix={<ClockCircleOutlined style={{ color: '#faad14' }} />}
            />
          </Card>
        </Col>
      </Row>

      <Card title="近 7 天执行趋势" variant="borderless" style={{ marginBottom: 18 }}>
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={chart}>
            <CartesianGrid strokeDasharray="3 3" stroke="#eef2f7" />
            <XAxis dataKey="day" fontSize={12} stroke="#8a94a6" />
            <YAxis fontSize={12} stroke="#8a94a6" allowDecimals={false} />
            <Tooltip />
            <Bar dataKey="count" name="执行次数" fill="#527199" radius={[5, 5, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </Card>

      <Card variant="borderless" styles={{ body: { padding: 0 } }} loading={loading}>
        <Table
          rowKey="id"
          columns={columns}
          dataSource={rows}
          pagination={{ pageSize: 10, hideOnSinglePage: true }}
          locale={{ emptyText: <Empty description="暂无运行记录" /> }}
        />
      </Card>
    </>
  )
}

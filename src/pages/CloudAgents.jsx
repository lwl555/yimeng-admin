import { useEffect, useState } from 'react'
import { Card, Table, Tabs, Tag, Space, Typography, Empty, Select, message } from 'antd'
import { supabase } from '../lib/supabase'

const { Text } = Typography

const MODEL_OPTIONS = [
  { value: 'doubao-seed-2-0-lite-260428', label: '豆包 Lite（快，默认）' },
  { value: 'doubao-seed-2-0-pro-260428', label: '豆包 Pro（需在方舟开通）' }
]

export default function CloudAgents() {
  const [agents, setAgents] = useState([])
  const [tasks, setTasks] = useState([])
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadUsers = async () => {
    const { data, error: e } = await supabase.rpc('ym_list_my_users')
    if (e) {
      setError(e.message)
      return
    }
    setUsers(data || [])
  }

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      setLoading(true)
      setError('')
      const [a, t] = await Promise.all([
        supabase.from('ym_agents').select('*').order('created_at', { ascending: false }).limit(200),
        supabase.from('ym_agent_tasks').select('*').order('created_at', { ascending: false }).limit(200)
      ])
      if (cancelled) return
      if (a.error || t.error) setError(a.error?.message || t.error?.message || '读取失败')
      setAgents(a.data || [])
      setTasks(t.data || [])
      await loadUsers()
      if (!cancelled) setLoading(false)
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [])

  const saveModel = async (row, which, value) => {
    const fast = which === 'fast' ? value : row.fast
    const deep = which === 'deep' ? value : row.deep
    const { error: e } = await supabase.rpc('ym_set_agent_models', {
      p_user: row.id,
      p_fast: fast,
      p_deep: deep
    })
    if (e) {
      message.error(e.message)
      return
    }
    message.success('已保存，客户端下次启动生效')
    setUsers((prev) => prev.map((u) => (u.id === row.id ? { ...u, fast, deep } : u)))
  }

  const agentCols = [
    { title: '智能体名称', dataIndex: 'name', width: 200 },
    {
      title: '描述',
      dataIndex: 'description',
      render: (v) => <Text type="secondary" ellipsis={{ tooltip: v }}>{v || '—'}</Text>
    },
    {
      title: '开启',
      dataIndex: 'enabled',
      width: 90,
      render: (v) => (v ? <Tag color="green">已开启</Tag> : <Tag>已关闭</Tag>)
    },
    { title: '用户', dataIndex: 'user_id', width: 180, render: (v) => <Text code>{String(v || '').slice(0, 8)}</Text> },
    { title: '创建时间', dataIndex: 'created_at', width: 170, render: (v) => new Date(v).toLocaleString('zh-CN', { hour12: false }) }
  ]

  const taskCols = [
    { title: '任务名称', dataIndex: 'name', width: 200 },
    {
      title: '任务内容',
      dataIndex: 'content',
      render: (v) => <Text type="secondary" ellipsis={{ tooltip: v }}>{v || '—'}</Text>
    },
    { title: '状态', dataIndex: 'status', width: 100, render: (v) => <Tag color={v === 'active' ? 'blue' : 'default'}>{v || 'active'}</Tag> },
    { title: '用户', dataIndex: 'user_id', width: 180, render: (v) => <Text code>{String(v || '').slice(0, 8)}</Text> },
    { title: '创建时间', dataIndex: 'created_at', width: 170, render: (v) => new Date(v).toLocaleString('zh-CN', { hour12: false }) }
  ]

  const userCols = [
    { title: '账号', dataIndex: 'email', width: 240 },
    {
      title: '角色',
      dataIndex: 'role',
      width: 90,
      render: (v) => (
        <Tag color={v === 'author' ? 'gold' : v === 'admin' ? 'blue' : 'default'}>
          {v === 'author' ? '作者' : v === 'admin' ? '管理员' : '普通用户'}
        </Tag>
      )
    },
    {
      title: '快速模式模型',
      dataIndex: 'fast',
      render: (v, row) => (
        <Select
          size="small"
          style={{ width: 240 }}
          value={v}
          options={MODEL_OPTIONS}
          onChange={(val) => void saveModel(row, 'fast', val)}
          disabled={row.role === 'author'}
        />
      )
    },
    {
      title: '深度模式模型',
      dataIndex: 'deep',
      render: (v, row) => (
        <Select
          size="small"
          style={{ width: 240 }}
          value={v}
          options={MODEL_OPTIONS}
          onChange={(val) => void saveModel(row, 'deep', val)}
          disabled={row.role === 'author'}
        />
      )
    }
  ]

  return (
    <div>
      <Space direction="vertical" size={4} style={{ marginBottom: 16 }}>
        <h2 style={{ margin: 0 }}>云端智能体</h2>
        <Text type="secondary">
          智能体和任务按账号隔离；模型由你或管理员分配，客户端不开放模型选择。
        </Text>
        {error && <Text type="danger">{error}</Text>}
      </Space>

      <Card>
        <Tabs
          items={[
            {
              key: 'agents',
              label: `智能体（${agents.length}）`,
              children: (
                <Table rowKey="id" size="small" loading={loading} columns={agentCols} dataSource={agents}
                  pagination={{ pageSize: 10 }} locale={{ emptyText: <Empty description="还没有云端智能体" /> }} />
              )
            },
            {
              key: 'tasks',
              label: `特定任务（${tasks.length}）`,
              children: (
                <Table rowKey="id" size="small" loading={loading} columns={taskCols} dataSource={tasks}
                  pagination={{ pageSize: 10 }} locale={{ emptyText: <Empty description="还没有云端任务" /> }} />
              )
            },
            {
              key: 'models',
              label: `模型分配（${users.length}）`,
              children: (
                <Table rowKey="id" size="small" loading={loading} columns={userCols} dataSource={users}
                  pagination={{ pageSize: 10 }} locale={{ emptyText: <Empty description="没有可分配的用户" /> }} />
              )
            }
          ]}
        />
      </Card>
    </div>
  )
}

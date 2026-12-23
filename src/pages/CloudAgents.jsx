import { useEffect, useState } from 'react'
import { Card, Table, Tabs, Tag, Space, Typography, Empty, Select, message } from 'antd'
import { supabase } from '../lib/supabase'

const { Text } = Typography

export default function CloudAgents() {
  const [agents, setAgents] = useState([])
  const [tasks, setTasks] = useState([])
  const [users, setUsers] = useState([])
  const [profiles, setProfiles] = useState([])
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

  const loadProfiles = async () => {
    const { data, error: e } = await supabase.rpc('ym_staff_model_profiles')
    if (e) {
      setError(e.message)
      return
    }
    setProfiles(Array.isArray(data) ? data : [])
  }

  const activeProfiles = profiles.filter((p) => p && p.active && String(p.api_key || '').trim())
  const profileOptions = [
    { value: '', label: '全局默认（未绑定模型组）' },
    ...activeProfiles.map((p) => ({
      value: p.id,
      label: `${p.name || '未命名'}（${p.vision_model || p.text_model || '模型'}）`
    }))
  ]

  const boundProfileId = (row) => {
    const raw = String(row?.fast || row?.deep || '').trim()
    if (!raw) return ''
    const hit =
      profiles.find((p) => p && p.id === raw) ||
      profiles.find(
        (p) => p && ((p.vision_model || '').trim() === raw || (p.text_model || '').trim() === raw)
      )
    if (!hit || !hit.active || !String(hit.api_key || '').trim()) return ''
    return hit.id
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
      await Promise.all([loadUsers(), loadProfiles()])
      if (!cancelled) setLoading(false)
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [])

  const saveModel = async (row, profileId) => {
    const { data: r, error: e } = await supabase.rpc('ym_bind_user_model_profile', {
      p_user_id: row.id,
      p_profile_id: profileId || null
    })
    if (e) {
      message.error(e.message)
      return
    }
    const result = Array.isArray(r) ? r[0] : r
    if (result && result.ok === false) {
      message.error(result.message || '保存失败')
      return
    }
    message.success(
      result?.message ||
        (profileId ? '模型组已绑定，客户端下次取密钥生效' : '已取消绑定，使用全局默认模型')
    )
    await loadUsers()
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
      title: '绑定模型组',
      dataIndex: 'fast',
      width: 320,
      render: (_, row) => (
        <Select
          size="small"
          style={{ width: 300 }}
          value={boundProfileId(row)}
          options={profileOptions}
          onChange={(val) => void saveModel(row, val)}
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
          智能体和任务按账号隔离；模型由「模型管理」里的模型组决定，账号绑定某个已上线的模型组后立即生效，未绑定使用全局默认模型。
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

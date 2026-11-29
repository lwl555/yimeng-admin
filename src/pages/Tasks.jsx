import React, { useEffect, useState } from 'react'
import {
  Table, Button, Tag, Space, Modal, Form, Input, Select, Switch, App, Popconfirm, Empty,
} from 'antd'
import { PlusOutlined, ReloadOutlined, PlayCircleOutlined, PauseCircleOutlined, DeleteOutlined, EditOutlined } from '@ant-design/icons'
import { supabase } from '../lib/supabase'

const TARGETS = [
  { label: '微信（个人）', value: 'wechat' },
  { label: '企业微信', value: 'wecom' },
  { label: 'WhatsApp', value: 'whatsapp' },
  { label: '钉钉 / 飞书', value: 'other' },
]

const STATUS = {
  running: { color: 'processing', text: '运行中' },
  paused: { color: 'default', text: '已暂停' },
  stopped: { color: 'error', text: '已停止' },
  idle: { color: 'default', text: '待启动' },
}

export default function Tasks({ mode }) {
  const { message } = App.useApp()
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [open, setOpen] = useState(mode === 'create')
  const [editing, setEditing] = useState(null)
  const [form] = Form.useForm()

  const load = async () => {
    setLoading(true)
    try {
      const { data, error } = await supabase
        .from('ym_tasks')
        .select('*')
        .order('created_at', { ascending: false })
      if (error) message.error('加载失败：' + error.message)
      setRows(data || [])
    } catch (e) {
      message.error('加载失败：' + (e?.message || e))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  const openCreate = () => {
    setEditing(null)
    form.resetFields()
    form.setFieldsValue({ target: 'wechat', enabled: true, reply_mode: 'auto' })
    setOpen(true)
  }

  const openEdit = (row) => {
    setEditing(row)
    form.setFieldsValue(row)
    setOpen(true)
  }

  const submit = async () => {
    let values
    try {
      values = await form.validateFields()
    } catch (e) {
      return
    }
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      message.warning('登录已过期，请重新登录')
      return
    }
    if (editing) {
      const { error } = await supabase
        .from('ym_tasks')
        .update(values)
        .eq('id', editing.id)
        .eq('user_id', user.id)
      if (error) return message.error(error.message)
      message.success('已更新')
    } else {
      const { error } = await supabase
        .from('ym_tasks')
        .insert({ ...values, user_id: user.id, status: 'idle' })
      if (error) return message.error(error.message)
      message.success('任务已创建')
    }
    setOpen(false)
    load()
  }

  const toggle = async (row) => {
    const next = row.status === 'running' ? 'paused' : 'running'
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      message.warning('登录已过期，请重新登录')
      return
    }
    const { error } = await supabase
      .from('ym_tasks')
      .update({ status: next })
      .eq('id', row.id)
      .eq('user_id', user.id)
    if (error) return message.error(error.message)
    message.success(next === 'running' ? '已启动' : '已暂停')
    load()
  }

  const remove = async (row) => {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      message.warning('登录已过期，请重新登录')
      return
    }
    const { error } = await supabase
      .from('ym_tasks')
      .delete()
      .eq('id', row.id)
      .eq('user_id', user.id)
    if (error) return message.error(error.message)
    message.success('已删除')
    load()
  }

  const columns = [
    {
      title: '任务名称',
      dataIndex: 'name',
      render: (v, r) => (
        <Space direction="vertical" size={0}>
          <span style={{ fontWeight: 600 }}>{v}</span>
          <span style={{ fontSize: 12, color: '#8a94a6' }}>
            {r.description || '—'}
          </span>
        </Space>
      ),
    },
    {
      title: '目标应用',
      dataIndex: 'target',
      width: 130,
      render: (v) => {
        const t = TARGETS.find((x) => x.value === v)
        return <Tag>{t?.label || v}</Tag>
      },
    },
    {
      title: '回复模式',
      dataIndex: 'reply_mode',
      width: 120,
      render: (v) => (
        <Tag color={v === 'auto' ? 'green' : 'blue'}>
          {v === 'auto' ? '全自动' : '半自动'}
        </Tag>
      ),
    },
    {
      title: '状态',
      dataIndex: 'status',
      width: 110,
      render: (v) => {
        const s = STATUS[v] || STATUS.idle
        return <Tag color={s.color}>{s.text}</Tag>
      },
    },
    {
      title: '操作',
      width: 200,
      render: (_, r) => (
        <Space>
          <Button
            size="small"
            type={r.status === 'running' ? 'default' : 'primary'}
            icon={r.status === 'running' ? <PauseCircleOutlined /> : <PlayCircleOutlined />}
            onClick={() => toggle(r)}
          >
            {r.status === 'running' ? '暂停' : '启动'}
          </Button>
          <Button size="small" icon={<EditOutlined />} onClick={() => openEdit(r)} />
          <Popconfirm title="确认删除该任务？" onConfirm={() => remove(r)}>
            <Button size="small" danger icon={<DeleteOutlined />} />
          </Popconfirm>
        </Space>
      ),
    },
  ]

  return (
    <>
      <div className="page-head">
        <div>
          <h2>任务管理</h2>
          <p>配置自动回复任务：选择目标应用、回复模式与触发规则</p>
        </div>
        <Space>
          <Button icon={<ReloadOutlined />} onClick={load}>
            刷新
          </Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
            新建任务
          </Button>
        </Space>
      </div>

      <Table
        rowKey="id"
        loading={loading}
        columns={columns}
        dataSource={rows}
        pagination={{ pageSize: 10, hideOnSinglePage: true }}
        locale={{
          emptyText: <Empty description="还没有任务，点击右上角「新建任务」开始" />,
        }}
      />

      <Modal
        title={editing ? '编辑任务' : '新建任务'}
        open={open}
        onCancel={() => setOpen(false)}
        onOk={submit}
        okText={editing ? '保存' : '创建'}
        destroyOnClose
      >
        <Form form={form} layout="vertical" style={{ marginTop: 12 }}>
          <Form.Item
            name="name"
            label="任务名称"
            rules={[{ required: true, message: '请输入任务名称' }]}
          >
            <Input placeholder="例如：微信客服自动回复" />
          </Form.Item>
          <Form.Item name="description" label="任务说明">
            <Input.TextArea rows={2} placeholder="简单描述这个任务做什么" />
          </Form.Item>
          <Form.Item
            name="target"
            label="目标应用"
            rules={[{ required: true }]}
          >
            <Select options={TARGETS} />
          </Form.Item>
          <Form.Item name="reply_mode" label="回复模式" initialValue="auto">
            <Select
              options={[
                { label: '全自动（AI 直接回复）', value: 'auto' },
                { label: '半自动（AI 推荐，人工确认）', value: 'semi' },
              ]}
            />
          </Form.Item>
          <Form.Item name="schedule" label="定时规则（可选）">
            <Input placeholder="例如：每天 09:00-22:00，或 cron: 0 9-22 * * *" />
          </Form.Item>
          <Form.Item name="enabled" label="创建后立即启用" valuePropName="checked">
            <Switch />
          </Form.Item>
        </Form>
      </Modal>
    </>
  )
}

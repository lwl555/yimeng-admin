import React, { useEffect, useState } from 'react'
import { Card, Table, Button, Tag, Space, App, Empty, Modal, Form, Input, Select } from 'antd'
import { PlusOutlined, DeleteOutlined, ReloadOutlined, ApiOutlined } from '@ant-design/icons'
import dayjs from 'dayjs'
import { supabase } from '../lib/supabase'

export default function CozeWorkflow() {
  const { message } = App.useApp()
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [open, setOpen] = useState(false)
  const [form] = Form.useForm()

  const load = async () => {
    setLoading(true)
    try {
      const { data } = await supabase
        .from('ym_coze_workflows')
        .select('*')
        .order('created_at', { ascending: false })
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

  const create = async () => {
    let v
    try {
      v = await form.validateFields()
    } catch (e) {
      return
    }
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      message.warning('登录已过期，请重新登录')
      return
    }
    const { error } = await supabase
      .from('ym_coze_workflows')
      .insert({ ...v, user_id: user.id })
    if (error) return message.error(error.message)
    message.success('已添加')
    setOpen(false)
    form.resetFields()
    load()
  }

  const remove = async (row) => {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      message.warning('登录已过期，请重新登录')
      return
    }
    const { error } = await supabase.from('ym_coze_workflows').delete().eq('id', row.id)
    if (error) return message.error('删除失败：' + error.message)
    message.success('已删除')
    load()
  }

  const columns = [
    { title: '工作流名称', dataIndex: 'name' },
    {
      title: '平台',
      dataIndex: 'platform',
      width: 110,
      render: (v) => <Tag color="blue">{v || 'Coze'}</Tag>,
    },
    {
      title: 'Workflow ID',
      dataIndex: 'workflow_id',
      render: (v) => <span style={{ fontSize: 12, fontFamily: 'monospace' }}>{v || '—'}</span>,
    },
    {
      title: '触发方式',
      dataIndex: 'trigger',
      width: 130,
      render: (v) => <Tag>{v === 'manual' ? '手动' : '消息触发'}</Tag>,
    },
    {
      title: '创建时间',
      dataIndex: 'created_at',
      width: 160,
      render: (v) => (v ? dayjs(v).format('MM-DD HH:mm') : '—'),
    },
    {
      title: '操作',
      width: 80,
      render: (_, r) => (
        <Button size="small" danger icon={<DeleteOutlined />} onClick={() => remove(r)} />
      ),
    },
  ]

  return (
    <>
      <div className="page-head">
        <div>
          <h2>工作流</h2>
          <p>对接 Coze 等平台的工作流，实现复杂业务自动化</p>
        </div>
        <Space>
          <Button icon={<ReloadOutlined />} onClick={load}>刷新</Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={() => setOpen(true)}>
            添加工作流
          </Button>
        </Space>
      </div>

      <Card variant="borderless" styles={{ body: { padding: 0 } }}>
        <Table
          rowKey="id"
          loading={loading}
          columns={columns}
          dataSource={rows}
          pagination={false}
          locale={{ emptyText: <Empty description="还没有工作流" /> }}
        />
      </Card>

      <Modal title="添加工作流" open={open} onCancel={() => setOpen(false)} onOk={create} okText="添加">
        <Form form={form} layout="vertical" style={{ marginTop: 12 }}>
          <Form.Item name="name" label="名称" rules={[{ required: true }]}>
            <Input prefix={<ApiOutlined />} placeholder="例如：订单查询流程" />
          </Form.Item>
          <Form.Item name="platform" label="平台" initialValue="Coze">
            <Select
              options={[
                { label: 'Coze', value: 'Coze' },
                { label: 'Dify', value: 'Dify' },
                { label: '自定义 HTTP', value: 'Custom' },
              ]}
            />
          </Form.Item>
          <Form.Item name="workflow_id" label="Workflow ID">
            <Input placeholder="平台的 workflow id" />
          </Form.Item>
          <Form.Item name="trigger" label="触发方式" initialValue="message">
            <Select
              options={[
                { label: '消息触发', value: 'message' },
                { label: '手动触发', value: 'manual' },
              ]}
            />
          </Form.Item>
        </Form>
      </Modal>
    </>
  )
}

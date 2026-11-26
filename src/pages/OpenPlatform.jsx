import React, { useEffect, useState } from 'react'
import { Card, Table, Button, Tag, Space, App, Empty, Modal, Form, Input, Typography } from 'antd'
import { PlusOutlined, CopyOutlined, DeleteOutlined, KeyOutlined } from '@ant-design/icons'
import dayjs from 'dayjs'
import { supabase } from '../lib/supabase'

const { Text } = Typography

export default function OpenPlatform() {
  const { message } = App.useApp()
  const [keys, setKeys] = useState([])
  const [loading, setLoading] = useState(true)
  const [open, setOpen] = useState(false)
  const [form] = Form.useForm()

  const load = async () => {
    setLoading(true)
    try {
      const { data } = await supabase
        .from('ym_api_keys')
        .select('*')
        .order('created_at', { ascending: false })
      setKeys(data || [])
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
    let name
    try {
      const values = await form.validateFields()
      name = values.name
    } catch (e) {
      return
    }
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      message.warning('登录已过期，请重新登录')
      return
    }
    const token = 'ym_' + Array.from(crypto.getRandomValues(new Uint8Array(24)))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
    const { error } = await supabase.from('ym_api_keys').insert({
      user_id: user.id,
      name,
      token,
      last_used_at: null,
    })
    if (error) return message.error(error.message)
    message.success('密钥已创建，请立即复制保存')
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
    const { error } = await supabase.from('ym_api_keys').delete().eq('id', row.id)
    if (error) return message.error('删除失败：' + error.message)
    message.success('已删除')
    load()
  }

  const copy = async (v) => {
    await navigator.clipboard.writeText(v)
    message.success('已复制')
  }

  const columns = [
    { title: '名称', dataIndex: 'name' },
    {
      title: '密钥',
      dataIndex: 'token',
      render: (v) => (
        <Space>
          <Text code style={{ fontSize: 11 }}>
            {v.slice(0, 12)}••••{v.slice(-4)}
          </Text>
          <Button size="small" type="text" icon={<CopyOutlined />} onClick={() => copy(v)} />
        </Space>
      ),
    },
    {
      title: '创建时间',
      dataIndex: 'created_at',
      width: 170,
      render: (v) => (v ? dayjs(v).format('YYYY-MM-DD HH:mm') : '—'),
    },
    {
      title: '操作',
      width: 90,
      render: (_, r) => (
        <Button size="small" danger icon={<DeleteOutlined />} onClick={() => remove(r)} />
      ),
    },
  ]

  return (
    <>
      <div className="page-head">
        <div>
          <h2>开放平台</h2>
          <p>创建 API 密钥，用于第三方系统调用你的自动回复能力</p>
        </div>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => setOpen(true)}>
          创建密钥
        </Button>
      </div>

      <Card variant="borderless" styles={{ body: { padding: 0 } }}>
        <Table
          rowKey="id"
          loading={loading}
          columns={columns}
          dataSource={keys}
          pagination={false}
          locale={{ emptyText: <Empty description="还没有 API 密钥" /> }}
        />
      </Card>

      <Modal
        title="创建 API 密钥"
        open={open}
        onCancel={() => setOpen(false)}
        onOk={create}
        okText="创建"
      >
        <Form form={form} layout="vertical" style={{ marginTop: 12 }}>
          <Form.Item
            name="name"
            label="密钥名称"
            rules={[{ required: true, message: '请输入名称' }]}
          >
            <Input prefix={<KeyOutlined />} placeholder="例如：客服系统对接" />
          </Form.Item>
        </Form>
      </Modal>
    </>
  )
}

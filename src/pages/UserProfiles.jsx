import React, { useEffect, useState } from 'react'
import { Card, Table, Button, Tag, Space, App, Empty, Modal, Form, Input, Descriptions } from 'antd'
import { PlusOutlined, ExportOutlined, DeleteOutlined, UserOutlined } from '@ant-design/icons'
import dayjs from 'dayjs'
import { supabase } from '../lib/supabase'

export default function UserProfiles() {
  const { message } = App.useApp()
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [open, setOpen] = useState(false)
  const [detail, setDetail] = useState(null)
  const [form] = Form.useForm()

  const load = async () => {
    setLoading(true)
    try {
      const { data } = await supabase
        .from('ym_contacts')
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
    const { error } = await supabase.from('ym_contacts').insert({ ...v, user_id: user.id })
    if (error) return message.error(error.message)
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
    const { error } = await supabase.from('ym_contacts').delete().eq('id', row.id)
    if (error) return message.error('删除失败：' + error.message)
    message.success('已删除')
    load()
  }

  const exportCsv = () => {
    const header = '姓名,称呼,关系,标签,备注\n'
    const body = rows
      .map((r) =>
        [r.name, r.title, r.relation, (r.tags || []).join('/'), r.note]
          .map((x) => `"${(x || '').replace(/"/g, '""')}"`)
          .join(',')
      )
      .join('\n')
    const blob = new Blob(['\ufeff' + header + body], { type: 'text/csv;charset=utf-8' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `用户画像_${dayjs().format('YYYYMMDD')}.csv`
    a.click()
    message.success('已导出')
  }

  const columns = [
    {
      title: '对象',
      render: (_, r) => (
        <Space>
          <UserOutlined style={{ color: '#527199' }} />
          <span style={{ fontWeight: 600 }}>{r.name}</span>
          {r.title && <Tag>{r.title}</Tag>}
        </Space>
      ),
    },
    { title: '关系', dataIndex: 'relation', width: 130, render: (v) => v || '—' },
    {
      title: '标签',
      dataIndex: 'tags',
      width: 200,
      render: (v) => (v || []).map((t) => <Tag key={t}>{t}</Tag>),
    },
    {
      title: '备注',
      dataIndex: 'note',
      render: (v) => (
        <span style={{ color: '#8a94a6', fontSize: 12 }}>{v || '—'}</span>
      ),
    },
    {
      title: '操作',
      width: 130,
      render: (_, r) => (
        <Space>
          <Button size="small" onClick={() => setDetail(r)}>详情</Button>
          <Button size="small" danger icon={<DeleteOutlined />} onClick={() => remove(r)} />
        </Space>
      ),
    },
  ]

  return (
    <>
      <div className="page-head">
        <div>
          <h2>用户画像</h2>
          <p>维护联系人信息，让 AI 回复更贴合每个人的关系与语境</p>
        </div>
        <Space>
          <Button icon={<ExportOutlined />} onClick={exportCsv}>导出</Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={() => setOpen(true)}>
            添加联系人
          </Button>
        </Space>
      </div>

      <Card variant="borderless" styles={{ body: { padding: 0 } }}>
        <Table
          rowKey="id"
          loading={loading}
          columns={columns}
          dataSource={rows}
          pagination={{ pageSize: 10, hideOnSinglePage: true }}
          locale={{ emptyText: <Empty description="还没有联系人画像" /> }}
        />
      </Card>

      <Modal title="添加联系人" open={open} onCancel={() => setOpen(false)} onOk={create} okText="添加">
        <Form form={form} layout="vertical" style={{ marginTop: 12 }}>
          <Form.Item name="name" label="姓名/昵称" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="title" label="称呼">
            <Input placeholder="例如：王总、李姐" />
          </Form.Item>
          <Form.Item name="relation" label="关系">
            <Input placeholder="例如：老客户、供应商" />
          </Form.Item>
          <Form.Item name="note" label="备注">
            <Input.TextArea rows={2} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal title="联系人详情" open={!!detail} onCancel={() => setDetail(null)} footer={null}>
        {detail && (
          <Descriptions column={1} bordered size="small">
            <Descriptions.Item label="姓名">{detail.name}</Descriptions.Item>
            <Descriptions.Item label="称呼">{detail.title || '—'}</Descriptions.Item>
            <Descriptions.Item label="关系">{detail.relation || '—'}</Descriptions.Item>
            <Descriptions.Item label="标签">
              {(detail.tags || []).join('、') || '—'}
            </Descriptions.Item>
            <Descriptions.Item label="备注">{detail.note || '—'}</Descriptions.Item>
          </Descriptions>
        )}
      </Modal>
    </>
  )
}

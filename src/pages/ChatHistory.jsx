import React, { useEffect, useState } from 'react'
import { Card, Table, Tag, Button, Space, Empty, App, Modal } from 'antd'
import { EyeOutlined, ReloadOutlined } from '@ant-design/icons'
import dayjs from 'dayjs'
import { supabase } from '../lib/supabase'

export default function ChatHistory() {
  const { message } = App.useApp()
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [detail, setDetail] = useState(null)
  const [msgs, setMsgs] = useState([])

  const load = async () => {
    setLoading(true)
    try {
      const { data, error } = await supabase
        .from('ym_chat_sessions')
        .select('*')
        .order('created_at', { ascending: false })
      if (error) message.error(error.message)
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

  const open = async (row) => {
    setDetail(row)
    const { data } = await supabase
      .from('ym_chat_messages')
      .select('*')
      .eq('session_id', row.id)
      .order('created_at', { ascending: true })
    setMsgs(data || [])
  }

  const columns = [
    { title: '会话标题', dataIndex: 'title', render: (v) => v || '未命名' },
    {
      title: '消息数',
      dataIndex: 'msg_count',
      width: 100,
      render: (v) => <Tag>{v ?? '—'}</Tag>,
    },
    {
      title: '创建时间',
      dataIndex: 'created_at',
      width: 180,
      render: (v) => (v ? dayjs(v).format('YYYY-MM-DD HH:mm') : '—'),
    },
    {
      title: '操作',
      width: 110,
      render: (_, r) => (
        <Button size="small" icon={<EyeOutlined />} onClick={() => open(r)}>
          查看
        </Button>
      ),
    },
  ]

  return (
    <>
      <div className="page-head">
        <div>
          <h2>对话历史</h2>
          <p>查看所有 AI 对话记录，用于复盘与优化回复质量</p>
        </div>
        <Button icon={<ReloadOutlined />} onClick={load}>刷新</Button>
      </div>

      <Card variant="borderless" styles={{ body: { padding: 0 } }}>
        <Table
          rowKey="id"
          loading={loading}
          columns={columns}
          dataSource={rows}
          pagination={{ pageSize: 12, hideOnSinglePage: true }}
          locale={{ emptyText: <Empty description="暂无对话记录" /> }}
        />
      </Card>

      <Modal
        title={detail?.title || '对话详情'}
        open={!!detail}
        onCancel={() => setDetail(null)}
        footer={null}
        width={640}
      >
        <div style={{ maxHeight: 460, overflowY: 'auto', padding: '8px 0' }}>
          {msgs.map((m) => (
            <div key={m.id} className={`msg ${m.role === 'user' ? 'user' : 'assistant'}`}>
              <div className="msg-bubble">{m.content}</div>
            </div>
          ))}
          {msgs.length === 0 && <Empty description="暂无消息" />}
        </div>
      </Modal>
    </>
  )
}

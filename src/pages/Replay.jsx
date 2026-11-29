import React, { useEffect, useState } from 'react'
import { Card, Timeline, Button, Empty, App, Tag, Space, Popconfirm } from 'antd'
import { ReloadOutlined, DeleteOutlined, CameraOutlined } from '@ant-design/icons'
import dayjs from 'dayjs'
import { supabase } from '../lib/supabase'

const ACTION_COLOR = {
  screenshot: 'blue',
  click: 'green',
  type: 'purple',
  send: 'orange',
  error: 'red',
}

export default function Replay() {
  const { message } = App.useApp()
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)

  const load = async () => {
    setLoading(true)
    const { data } = await supabase
      .from('ym_work_traces')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(200)
    setRows(data || [])
    setLoading(false)
  }

  useEffect(() => {
    load()
  }, [])

  const clearAll = async () => {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      message.warning('登录已过期，请重新登录')
      return
    }
    // 显式带 user_id，即使 RLS 异常也不会误删其他用户数据
    const { error } = await supabase
      .from('ym_work_traces')
      .delete()
      .eq('user_id', user.id)
    if (error) return message.error(error.message)
    message.success('已清除所有回放数据')
    load()
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h2>工作流回放</h2>
          <p>复盘 AI 每一次执行的完整轨迹：看到什么、如何判断、做了什么</p>
        </div>
        <Space>
          <Button icon={<ReloadOutlined />} onClick={load}>刷新</Button>
          <Popconfirm title="确认清除所有回放数据？" description="清除后无法恢复" onConfirm={clearAll}>
            <Button danger icon={<DeleteOutlined />}>清除全部</Button>
          </Popconfirm>
        </Space>
      </div>

      <Card variant="borderless" loading={loading}>
        {rows.length === 0 ? (
          <Empty description="暂无回放记录。桌面客户端执行任务后，轨迹会自动上报到这里。" />
        ) : (
          <Timeline
            items={rows.map((r) => ({
              color: ACTION_COLOR[r.action] || 'gray',
              dot: r.action === 'screenshot' ? <CameraOutlined /> : undefined,
              children: (
                <div>
                  <Space>
                    <Tag color={ACTION_COLOR[r.action]}>{r.action || '动作'}</Tag>
                    <span style={{ fontSize: 12, color: '#8a94a6' }}>
                      {r.created_at ? dayjs(r.created_at).format('YYYY-MM-DD HH:mm:ss') : ''}
                    </span>
                    {r.task_name && <Tag>{r.task_name}</Tag>}
                  </Space>
                  <div style={{ marginTop: 6, fontSize: 13, color: '#4a5568' }}>
                    {r.detail || r.reason || '—'}
                  </div>
                </div>
              ),
            }))}
          />
        )}
      </Card>
    </>
  )
}

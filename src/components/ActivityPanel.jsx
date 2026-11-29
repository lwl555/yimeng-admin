import React, { useEffect, useState } from 'react'
import { Alert, Button, Card, Input, Space, Table, Tag, Typography, App as AntApp } from 'antd'
import { ReloadOutlined, SearchOutlined } from '@ant-design/icons'
import dayjs from 'dayjs'
import { supabase } from '../lib/supabase'

const { Text } = Typography

const ACTION_LABEL = {
  create_user: '建号',
  adopt_orphan: '补建档案',
  set_role: '改角色',
  enable_user: '启用账号',
  disable_user: '停用账号',
  delete_user: '删号',
  reset_password: '重置密码',
  set_quota: '改配额',
  renew_plan: '续费',
  set_allow_own_key: '自带 Key 开关',
  renew: '续费',
  login: '登录',
  grant_compute: '调算力',
}

export default function ActivityPanel({ isAuthor = false }) {
  const { message } = AntApp.useApp()
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [keyword, setKeyword] = useState('')
  const [search, setSearch] = useState('')

  const load = async () => {
    setLoading(true)
    try {
      let q = supabase
        .from('ym_author_audit')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(200)
      if (search) q = q.or(`target_email.ilike.%${search}%,action.ilike.%${search}%`)
      const { data, error } = await q
      if (error) throw error
      setRows(data || [])
    } catch (e) {
      message.error('加载动态失败：' + (e?.message || e))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search])

  const columns = [
    {
      title: '时间',
      dataIndex: 'created_at',
      width: 150,
      render: (v) => (v ? dayjs(v).format('MM-DD HH:mm:ss') : '-'),
    },
    {
      title: '操作',
      dataIndex: 'action',
      width: 120,
      render: (v) => <Tag>{ACTION_LABEL[v] || v || '-'}</Tag>,
    },
    {
      title: '对象',
      dataIndex: 'target_email',
      render: (v) => v || <Text type="secondary">-</Text>,
    },
    {
      title: '说明',
      dataIndex: 'detail',
      ellipsis: true,
      render: (v) => v || <Text type="secondary">-</Text>,
    },
    {
      title: '操作方',
      dataIndex: 'author_email',
      width: 110,
      render: (v) => <Text type="secondary">{v || '-'}</Text>,
    },
  ]

  return (
    <div>
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 12 }}
        message={isAuthor ? '全平台动态' : '你和你名下账号的动态'}
        description={
          isAuthor
            ? '作者可以看到所有管理员的操作记录；每个管理员只能看到自己相关的部分。'
            : '只显示你自己的操作，以及发生在你名下账号上的操作。'
        }
      />
      <Card
        size="small"
        title="平台动态"
        extra={
          <Space>
            <Input
              allowClear
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              onPressEnter={() => setSearch(keyword.trim())}
              placeholder="搜账号或操作"
              prefix={<SearchOutlined />}
              style={{ width: 180 }}
            />
            <Button onClick={() => setSearch(keyword.trim())}>查询</Button>
            <Button icon={<ReloadOutlined />} onClick={load} loading={loading}>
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
          pagination={{ pageSize: 15, showSizeChanger: false }}
          scroll={{ x: 760 }}
        />
      </Card>
    </div>
  )
}

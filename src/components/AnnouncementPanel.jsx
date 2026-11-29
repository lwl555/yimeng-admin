// 公告 —— 推到客户端顶部横幅，作者与管理员都能发
import React, { useCallback, useEffect, useState } from 'react'
import {
  Alert,
  App,
  Button,
  Card,
  DatePicker,
  Form,
  Input,
  Modal,
  Popconfirm,
  Segmented,
  Select,
  Space,
  Switch,
  Table,
  Tag,
  Tooltip,
  Typography,
} from 'antd'
import { DeleteOutlined, EditOutlined, PlusOutlined, ReloadOutlined } from '@ant-design/icons'
import dayjs from 'dayjs'
import { supabase } from '../lib/supabase'
import { ROLE_LABEL } from '../lib/adminApi'

const { Text, Paragraph } = Typography

const LEVEL_META = {
  info: { label: '通知', color: 'blue' },
  warning: { label: '警告', color: 'orange' },
  critical: { label: '紧急', color: 'red' },
}

const AUDIENCE_LABEL = { all: '全部', admin: '仅管理员', user: '仅普通用户' }

function fmtDate(v) {
  if (!v) return '-'
  try {
    return new Date(v).toLocaleString('zh-CN', { hour12: false })
  } catch {
    return String(v)
  }
}

export default function AnnouncementPanel() {
  const { message } = App.useApp()
  const [loading, setLoading] = useState(true)
  const [rows, setRows] = useState([])
  const [schemaMissing, setSchemaMissing] = useState(false)
  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form] = Form.useForm()
  // 发布对象：all / admin / user / user_one / device
  const [targetType, setTargetType] = useState('all')
  const [users, setUsers] = useState([])
  const [devices, setDevices] = useState([])

  // 定向发布需要选人和选设备，进页面时各拉一次
  useEffect(() => {
    supabase
      .from('ym_profiles')
      .select('id, nickname, email, role, phone')
      .order('created_at', { ascending: false })
      .limit(300)
      .then(({ data }) => setUsers(data || []))
      .catch(() => {})
    supabase
      .rpc('ym_recent_devices')
      .then(({ data }) => setDevices(Array.isArray(data) ? data : []))
      .catch(() => {})
  }, [])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const { data, error } = await supabase
        .from('ym_announcements')
        .select('*')
        .order('pinned', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(100)
      if (error) {
        if (/does not exist|schema cache/i.test(error.message)) setSchemaMissing(true)
        else message.error(error.message)
        setRows([])
        return
      }
      setSchemaMissing(false)
      setRows(data || [])
    } finally {
      setLoading(false)
    }
  }, [message])

  useEffect(() => {
    load()
  }, [load])

  const openCreate = () => {
    setEditing(null)
    form.resetFields()
    setTargetType('all')
    form.setFieldsValue({ level: 'info', targetType: 'all', active: true, pinned: false })
    setOpen(true)
  }

  const openEdit = (row) => {
    setEditing(row)
    // 反推发布对象类型，编辑时表单要回填正确的那一项
    const t = row.target_user_id
      ? 'user_one'
      : row.target_device_id
        ? 'device'
        : row.audience === 'admin' || row.audience === 'user'
          ? row.audience
          : 'all'
    setTargetType(t)
    form.setFieldsValue({
      title: row.title,
      body: row.body,
      level: row.level,
      targetType: t,
      targetUserId: row.target_user_id || undefined,
      targetDeviceId: row.target_device_id || undefined,
      active: row.active,
      pinned: row.pinned,
      expires_at: row.expires_at ? dayjs(row.expires_at) : null,
    })
    setOpen(true)
  }

  const submit = async () => {
    const v = await form.validateFields()
    setSaving(true)
    try {
      const targetType = v.targetType || 'all'
      const payload = {
        title: v.title.trim(),
        body: v.body || '',
        level: v.level,
        active: v.active !== false,
        pinned: Boolean(v.pinned),
        expires_at: v.expires_at ? v.expires_at.toISOString() : null,
        // 定向优先级：指定账号 > 指定设备 > 按角色广播
        audience: 'all',
        target_user_id: null,
        target_device_id: null,
      }
      if (targetType === 'admin' || targetType === 'user') {
        payload.audience = targetType
      } else if (targetType === 'user_one') {
        payload.target_user_id = v.targetUserId || null
      } else if (targetType === 'device') {
        payload.target_device_id = v.targetDeviceId || null
      }
      if (editing) {
        const { error } = await supabase.from('ym_announcements').update(payload).eq('id', editing.id)
        if (error) throw error
        message.success('已更新')
      } else {
        const { error } = await supabase.from('ym_announcements').insert(payload)
        if (error) throw error
        message.success('已发布')
      }
      setOpen(false)
      load()
    } catch (e) {
      message.error(e.message || '保存失败')
    } finally {
      setSaving(false)
    }
  }

  const toggle = async (row, field) => {
    const { error } = await supabase
      .from('ym_announcements')
      .update({ [field]: !row[field] })
      .eq('id', row.id)
    if (error) message.error(error.message)
    else load()
  }

  const remove = async (row) => {
    const { error } = await supabase.from('ym_announcements').delete().eq('id', row.id)
    if (error) message.error(error.message)
    else {
      message.success('已删除')
      load()
    }
  }

  if (schemaMissing) {
    return (
      <Alert
        type="warning"
        showIcon
        message="公告表尚未创建"
        description="请在 Supabase SQL Editor 执行 supabase/schema_roles.sql，然后再回来刷新本页。"
      />
    )
  }

  const columns = [
    {
      title: '标题',
      dataIndex: 'title',
      render: (v, row) => (
        <Space direction="vertical" size={0}>
          <Space size={4}>
            {row.pinned && <Tag color="gold">置顶</Tag>}
            <Text strong>{v}</Text>
          </Space>
          {row.body && (
            <Paragraph
              type="secondary"
              ellipsis={{ rows: 1 }}
              style={{ fontSize: 12, marginBottom: 0, maxWidth: 420 }}
            >
              {row.body}
            </Paragraph>
          )}
        </Space>
      ),
    },
    {
      title: '级别',
      dataIndex: 'level',
      width: 90,
      render: (v) => <Tag color={LEVEL_META[v]?.color || 'default'}>{LEVEL_META[v]?.label || v}</Tag>,
    },
    {
      title: '发布对象',
      key: 'target',
      width: 150,
      render: (_, row) => {
        if (row.target_user_id) return <Tag color="purple">指定账号</Tag>
        if (row.target_device_id) {
          return (
            <Tooltip title={row.target_device_id}>
              <Tag color="geekblue">指定设备</Tag>
            </Tooltip>
          )
        }
        return <Text type="secondary">{AUDIENCE_LABEL[row.audience] || row.audience}</Text>
      },
    },
    {
      title: '上线',
      dataIndex: 'active',
      width: 80,
      render: (v, row) => (
        <Switch size="small" checked={v} onChange={() => toggle(row, 'active')} />
      ),
    },
    {
      title: '过期时间',
      dataIndex: 'expires_at',
      width: 165,
      render: (v) => <Text type="secondary" style={{ fontSize: 12 }}>{v ? fmtDate(v) : '长期'}</Text>,
    },
    {
      title: '操作',
      width: 140,
      render: (_, row) => (
        <Space size={4}>
          <Button size="small" icon={<EditOutlined />} onClick={() => openEdit(row)}>
            编辑
          </Button>
          <Popconfirm title="删除这条公告？" okText="删除" okButtonProps={{ danger: true }} cancelText="取消" onConfirm={() => remove(row)}>
            <Button size="small" danger icon={<DeleteOutlined />} />
          </Popconfirm>
        </Space>
      ),
    },
  ]

  return (
    <Space direction="vertical" size={16} style={{ width: '100%' }}>
      <Alert
        type="info"
        showIcon
        message="公告会出现在客户端的顶部横幅"
        description={
          <Text type="secondary" style={{ fontSize: 12 }}>
            客户端启动时与每轮心跳都会拉一次，最多显示 5 条，置顶优先。
            「紧急」级别会用红色横幅，建议只用于停机、迁移这类必须立刻知道的事。
          </Text>
        }
      />
      <Card
        size="small"
        title="公告列表"
        extra={
          <Space>
            <Button icon={<ReloadOutlined />} onClick={load} loading={loading}>
              刷新
            </Button>
            <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
              发布公告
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
          pagination={{ pageSize: 10, showSizeChanger: false }}
        />
      </Card>

      <Modal
        title={editing ? '编辑公告' : '发布公告'}
        open={open}
        onOk={submit}
        confirmLoading={saving}
        onCancel={() => setOpen(false)}
        okText={editing ? '保存' : '发布'}
        cancelText="取消"
        width={620}
        destroyOnClose
      >
        <Form form={form} layout="vertical" preserve={false}>
          <Form.Item name="title" label="标题" rules={[{ required: true, message: '请填写标题' }]}>
            <Input placeholder="如：今晚 23:00 系统升级，预计 30 分钟" maxLength={80} showCount />
          </Form.Item>
          <Form.Item name="body" label="正文">
            <Input.TextArea rows={4} placeholder="补充说明，可留空" maxLength={500} showCount />
          </Form.Item>
          <Form.Item
            name="targetType"
            label="发布对象"
            initialValue="all"
            extra="指定账号或指定设备优先于「按角色广播」"
          >
            <Select
              onChange={(v) => setTargetType(v)}
              options={[
                { label: '全体用户', value: 'all' },
                { label: '仅管理员', value: 'admin' },
                { label: '仅普通用户', value: 'user' },
                { label: '指定某个账号', value: 'user_one' },
                { label: '指定某台机器', value: 'device' },
              ]}
            />
          </Form.Item>

          {targetType === 'user_one' && (
            <Form.Item
              name="targetUserId"
              label="选择账号"
              rules={[{ required: true, message: '请选择要发送的账号' }]}
            >
              <Select
                showSearch
                optionFilterProp="label"
                placeholder="搜索昵称 / 手机号"
                options={users.map((u) => ({
                  label: `${u.nickname || u.phone || u.email}（${ROLE_LABEL[u.role] || u.role}）`,
                  value: u.id,
                }))}
              />
            </Form.Item>
          )}

          {targetType === 'device' && (
            <Form.Item
              name="targetDeviceId"
              label="选择设备"
              rules={[{ required: true, message: '请选择目标设备' }]}
              extra="列表来自最近上报过心跳的设备，太久没开机的机器不在这里"
            >
              <Select
                showSearch
                optionFilterProp="label"
                placeholder="搜索用户名 / 设备号"
                options={devices.map((d) => ({
                  label: `${d.nickname || d.user_id} · ${String(d.device_id).slice(0, 10)}`,
                  value: d.device_id,
                }))}
              />
            </Form.Item>
          )}

          <Space size={16} wrap>
            <Form.Item name="level" label="级别" style={{ marginBottom: 0 }}>
              <Select
                style={{ width: 130 }}
                options={[
                  { label: '通知', value: 'info' },
                  { label: '警告', value: 'warning' },
                  { label: '紧急', value: 'critical' },
                ]}
              />
            </Form.Item>
            <Form.Item name="expires_at" label="过期时间" style={{ marginBottom: 0 }}>
              <DatePicker showTime style={{ width: 200 }} placeholder="留空 = 长期" />
            </Form.Item>
          </Space>
          <Space size={24} style={{ marginTop: 16 }}>
            <Form.Item name="active" label="立即上线" valuePropName="checked" style={{ marginBottom: 0 }}>
              <Switch />
            </Form.Item>
            <Form.Item name="pinned" label="置顶" valuePropName="checked" style={{ marginBottom: 0 }}>
              <Switch />
            </Form.Item>
          </Space>
        </Form>
      </Modal>
    </Space>
  )
}

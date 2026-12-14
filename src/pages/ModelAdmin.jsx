import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Alert,
  App,
  Button,
  Card,
  Descriptions,
  Form,
  Input,
  Modal,
  Popconfirm,
  Space,
  Switch,
  Table,
  Tag,
  Typography,
} from 'antd'
import { PlusOutlined, ReloadOutlined, EditOutlined, DeleteOutlined } from '@ant-design/icons'
import dayjs from 'dayjs'
import { supabase } from '../lib/supabase'
import StaffHeader from '../components/StaffHeader'

const { Text } = Typography

/**
 * 模型管理（仅作者）。
 * 上架 = ym_model_profiles.active = true，客户端/服务端才会用到它。
 */
export default function ModelAdmin() {
  const { message } = App.useApp()
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [isAuthor, setIsAuthor] = useState(null)
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [saving, setSaving] = useState(false)
  const [form] = Form.useForm()

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const { data, error: e } = await supabase
        .from('ym_model_profiles')
        .select('*')
        .order('active', { ascending: false })
        .order('created_at', { ascending: false })
      if (e) throw e
      setRows(Array.isArray(data) ? data : [])
    } catch (e) {
      setError(e?.message || String(e))
      setRows([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    supabase.rpc('ym_is_author').then(({ data }) => setIsAuthor(data === true))
    load()
  }, [load])

  const maskKey = (k) => {
    const s = String(k || '')
    if (!s) return '—'
    if (s.length <= 10) return `${s.slice(0, 3)}••••`
    return `${s.slice(0, 4)}••••••${s.slice(-4)}`
  }

  const openNew = () => {
    setEditing(null)
    form.resetFields()
    form.setFieldsValue({ active: true, base_url: 'https://open.bigmodel.cn/api/paas/v4' })
    setOpen(true)
  }

  const openEdit = (row) => {
    setEditing(row)
    form.setFieldsValue({ ...row })
    setOpen(true)
  }

  const submit = async () => {
    const v = await form.validateFields()
    setSaving(true)
    try {
      const { data, error: e } = await supabase.rpc('ym_model_profile_upsert', {
        p_id: editing?.id ?? null,
        p_name: v.name,
        p_base_url: v.base_url,
        p_vision_model: v.vision_model || v.text_model || '',
        p_text_model: v.text_model || v.vision_model || '',
        p_api_key: v.api_key || '',
        p_note: v.note || '',
        p_active: !!v.active,
      })
      if (e) throw e
      message.success(editing ? '模型已更新' : '模型已添加')
      setOpen(false)
      load()
      return data
    } catch (e) {
      message.error(e?.message || '保存失败')
    } finally {
      setSaving(false)
    }
  }

  const toggleActive = async (row, next) => {
    try {
      const { error: e } = await supabase.rpc('ym_model_profile_upsert', {
        p_id: row.id,
        p_active: next,
      })
      if (e) throw e
      message.success(next ? '已上架' : '已下架')
      load()
    } catch (e) {
      message.error(e?.message || '操作失败')
    }
  }

  const remove = async (row) => {
    try {
      const { error: e } = await supabase.rpc('ym_model_profile_delete', { p_id: row.id })
      if (e) throw e
      message.success('已删除')
      load()
    } catch (e) {
      message.error(e?.message || '删除失败')
    }
  }

  const online = useMemo(() => rows.filter((r) => r.active).length, [rows])

  const columns = [
    {
      title: '模型',
      dataIndex: 'name',
      render: (v, r) => (
        <div>
          <div style={{ fontWeight: 600 }}>{v}</div>
          <div style={{ fontSize: 11, color: '#8a94a6' }}>
            {(r.vision_model || '—') + ' / ' + (r.text_model || '—')}
          </div>
        </div>
      ),
    },
    {
      title: '接口地址',
      dataIndex: 'base_url',
      ellipsis: true,
      render: (v) => <span style={{ fontSize: 12 }}>{v || '—'}</span>,
    },
    {
      title: '密钥',
      dataIndex: 'api_key',
      width: 170,
      render: (v) => <Text code>{maskKey(v)}</Text>,
    },
    {
      title: '状态',
      dataIndex: 'active',
      width: 130,
      render: (v, r) => (
        <Space size={6}>
          <Switch
            size="small"
            checked={!!v}
            checkedChildren="上架"
            unCheckedChildren="下架"
            disabled={!isAuthor}
            onChange={(next) => toggleActive(r, next)}
          />
          {v ? <Tag color="green">可用</Tag> : <Tag>停用</Tag>}
        </Space>
      ),
    },
    {
      title: '备注',
      dataIndex: 'note',
      width: 160,
      ellipsis: true,
      render: (v) => v || '—',
    },
    {
      title: '更新时间',
      dataIndex: 'updated_at',
      width: 130,
      render: (v) => (v ? dayjs(v).format('MM-DD HH:mm') : '—'),
    },
    {
      title: '操作',
      key: 'op',
      width: 130,
      render: (_, r) => (
        <Space size={4}>
          <Button size="small" type="link" icon={<EditOutlined />} disabled={!isAuthor} onClick={() => openEdit(r)}>
            编辑
          </Button>
          <Popconfirm
            title="删除这个模型？"
            description="删除后无法恢复，客户端正在用的请先下架。"
            okText="删除"
            cancelText="取消"
            okButtonProps={{ danger: true }}
            onConfirm={() => remove(r)}
            disabled={!isAuthor}
          >
            <Button size="small" type="link" danger icon={<DeleteOutlined />} disabled={!isAuthor} />
          </Popconfirm>
        </Space>
      ),
    },
  ]

  return (
    <div>
      <StaffHeader
        isAuthor={!!isAuthor}
        title="模型管理"
        subtitle="作者专属：添加模型、上架下架、配置接口与密钥"
      />
      <div style={{ padding: 24 }}>
        {isAuthor === false && (
          <Alert
            type="info"
            showIcon
            style={{ marginBottom: 16 }}
            message="模型管理只有作者能操作"
            description="管理员可以查看模型列表，但添加/上下架/改密钥请找作者。"
          />
        )}
        {error && (
          <Alert type="error" showIcon style={{ marginBottom: 16 }} message="读取失败" description={error} />
        )}

        <Card
          title={`模型列表（上架 ${online} / 共 ${rows.length}）`}
          extra={
            <Space>
              <Button icon={<ReloadOutlined />} onClick={load} loading={loading}>
                刷新
              </Button>
              <Button type="primary" icon={<PlusOutlined />} disabled={!isAuthor} onClick={openNew}>
                添加模型
              </Button>
            </Space>
          }
        >
          <Table
            rowKey="id"
            size="small"
            columns={columns}
            dataSource={rows}
            loading={loading}
            pagination={false}
            scroll={{ x: 1100 }}
            expandable={{
              expandedRowRender: (r) => (
                <Descriptions size="small" column={2} style={{ maxWidth: 900 }}>
                  <Descriptions.Item label="完整密钥">
                    <Text code copyable>
                      {r.api_key || '—'}
                    </Text>
                  </Descriptions.Item>
                  <Descriptions.Item label="创建时间">
                    {r.created_at ? dayjs(r.created_at).format('YYYY-MM-DD HH:mm') : '—'}
                  </Descriptions.Item>
                  <Descriptions.Item label="归属范围">{r.scope || '全局'}</Descriptions.Item>
                  <Descriptions.Item label="备用模型">
                    {r.fallback ? `是（优先级 ${r.fallback_priority ?? '-'}）` : '否'}
                  </Descriptions.Item>
                </Descriptions>
              ),
            }}
          />
        </Card>

        <Modal
          open={open}
          title={editing ? '编辑模型' : '添加模型'}
          onCancel={() => setOpen(false)}
          onOk={submit}
          confirmLoading={saving}
          okText="保存"
          cancelText="取消"
          width={620}
          destroyOnClose
        >
          <Form form={form} layout="vertical" style={{ marginTop: 12 }}>
            <Form.Item name="name" label="模型名称（后台显示用）" rules={[{ required: true, message: '请填名称' }]}>
              <Input placeholder="例如 GLM-5.3-Flash" />
            </Form.Item>
            <Form.Item
              name="base_url"
              label="接口地址（OpenAI 兼容 base_url）"
              rules={[{ required: true, message: '请填接口地址' }]}
            >
              <Input placeholder="https://open.bigmodel.cn/api/paas/v4" />
            </Form.Item>
            <Space style={{ display: 'flex' }} size={16}>
              <Form.Item name="vision_model" label="识图模型名" style={{ flex: 1 }}>
                <Input placeholder="glm-5.3-flash" />
              </Form.Item>
              <Form.Item name="text_model" label="文本模型名" style={{ flex: 1 }}>
                <Input placeholder="glm-5.3-flash" />
              </Form.Item>
            </Space>
            <Form.Item name="api_key" label="API Key">
              <Input.Password placeholder="sk-..." autoComplete="new-password" />
            </Form.Item>
            <Form.Item name="note" label="备注">
              <Input placeholder="例如：作者自用 / 备用线路" />
            </Form.Item>
            <Form.Item name="active" label="立即上架" valuePropName="checked">
              <Switch checkedChildren="上架" unCheckedChildren="下架" />
            </Form.Item>
          </Form>
        </Modal>
      </div>
    </div>
  )
}

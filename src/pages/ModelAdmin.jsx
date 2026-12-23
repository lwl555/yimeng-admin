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
  Select,
  Space,
  Switch,
  Table,
  Tabs,
  Tag,
  Tooltip,
  Typography,
} from 'antd'
import {
  PlusOutlined,
  ReloadOutlined,
  EditOutlined,
  DeleteOutlined,
  HistoryOutlined,
  CloudUploadOutlined,
  CloudDownloadOutlined,
} from '@ant-design/icons'
import dayjs from 'dayjs'
import { supabase } from '../lib/supabase'
import { isAuthorAccount } from '../lib/roles'
import StaffHeader from '../components/StaffHeader'

const { Text } = Typography

/**
 * 模型管理（作者 / 管理员都可操作）。
 * 模型组支持 A/B/C 多组同时上线；账号可在「账号分组」里手动指定其中一组。
 * scope=all 的组会同步进全局 model_config 作为兜底；scope=selected 的组只给绑定/授权账号使用。
 * 每次新增/修改/上下线/删除都由数据库触发器记入历史。
 */
export default function ModelAdmin() {
  const { message } = App.useApp()
  const [role, setRole] = useState(null)
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [saving, setSaving] = useState(false)
  const [form] = Form.useForm()

  const [history, setHistory] = useState([])
  const [histLoading, setHistLoading] = useState(false)
  const [histError, setHistError] = useState('')
  const [busyHist, setBusyHist] = useState(null)

  const [accounts, setAccounts] = useState([])
  const [accountsLoading, setAccountsLoading] = useState(false)
  const [accountsError, setAccountsError] = useState('')
  const [bindingUid, setBindingUid] = useState(null)

  const isStaff = role === 'author' || role === 'admin'

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      // 直接 select 会被 RLS 挡成空数组，走作者/管理员专用出口
      const { data, error: e } = await supabase.rpc('ym_staff_model_profiles')
      if (e) throw e
      setRows(Array.isArray(data) ? data : [])
    } catch (e) {
      setError(e?.message || String(e))
      setRows([])
    } finally {
      setLoading(false)
    }
  }, [])

  const loadHistory = useCallback(async () => {
    setHistLoading(true)
    setHistError('')
    try {
      const { data, error: e } = await supabase.rpc('ym_model_profile_history', { p_limit: 300 })
      if (e) throw e
      setHistory(Array.isArray(data) ? data : [])
    } catch (e) {
      setHistError(e?.message || String(e))
      setHistory([])
    } finally {
      setHistLoading(false)
    }
  }, [])

  const loadAccounts = useCallback(async () => {
    setAccountsLoading(true)
    setAccountsError('')
    try {
      const { data, error: e } = await supabase.rpc('ym_staff_user_options')
      if (e) throw e
      setAccounts(Array.isArray(data) ? data : [])
    } catch (e) {
      setAccountsError(e?.message || String(e))
      setAccounts([])
    } finally {
      setAccountsLoading(false)
    }
  }, [])

  const bindAccount = async (userId, profileId) => {
    const target = accounts.find((a) => a.id === userId)
    if (isAuthorAccount(target)) {
      message.error('作者账号受保护，管理员不能修改模型组')
      return
    }
    setBindingUid(userId)
    try {
      const { error: e } = await supabase.rpc('ym_bind_user_model_profile', {
        p_user_id: userId,
        p_profile_id: profileId || null,
      })
      if (e) throw e
      message.success(profileId ? '账号模型组已更新' : '已取消绑定，恢复全局兜底')
      await loadAccounts()
    } catch (e) {
      message.error(e?.message || '绑定失败')
    } finally {
      setBindingUid(null)
    }
  }

  useEffect(() => {
    supabase.rpc('ym_role').then(({ data }) => setRole(data || 'user'))
    load()
    loadHistory()
    loadAccounts()
  }, [load, loadHistory, loadAccounts])

  const maskKey = (k) => {
    const s = String(k || '')
    if (!s) return '—'
    if (s.length <= 10) return `${s.slice(0, 3)}••••`
    return `${s.slice(0, 4)}••••••${s.slice(-4)}`
  }

  const openNew = () => {
    setEditing(null)
    form.resetFields()
    form.setFieldsValue({
      active: false,
      scope: 'selected',
      fallback: false,
      fallback_priority: 100,
      base_url: 'https://open.bigmodel.cn/api/paas/v4',
    })
    setOpen(true)
  }

  const openEdit = (row) => {
    setEditing(row)
    form.resetFields()
    form.setFieldsValue({
      name: row.name,
      base_url: row.base_url,
      vision_model: row.vision_model,
      text_model: row.text_model,
      note: row.note || '',
      active: !!row.active,
      scope: row.scope === 'group' ? 'selected' : row.scope || 'selected',
      fallback: !!row.fallback,
      fallback_priority: row.fallback_priority ?? 100,
      api_key: '',
    })
    setOpen(true)
  }

  const submit = async () => {
    const v = await form.validateFields()
    setSaving(true)
    try {
      const payload = {
        p_id: editing?.id ?? null,
        p_name: v.name,
        p_base_url: v.base_url,
        p_vision_model: v.vision_model || v.text_model || '',
        p_text_model: v.text_model || v.vision_model || '',
        p_note: v.note ?? '',
        p_scope: v.scope || 'selected',
        p_fallback: !!v.fallback,
        p_fallback_priority: Number(v.fallback_priority ?? 100),
        p_allow_users: editing?.allow_users || [],
      }
      // 编辑时密钥留空 = 沿用原密钥；只有真填了新 Key 才覆盖
      if (v.api_key && String(v.api_key).trim()) payload.p_api_key = String(v.api_key).trim()
      // 只有状态真的变化才传 p_active；否则保持原状（避免编辑时误触发上线/下线）
      if (!editing || (!!v.active) !== (!!editing.active)) payload.p_active = !!v.active
      const { data, error: e } = await supabase.rpc('ym_model_profile_upsert_v2', payload)
      if (e) throw e
      message.success(data?.message || (editing ? '模型已更新' : '模型已添加'))
      setOpen(false)
      load()
      loadHistory()
      return data
    } catch (e) {
      message.error(e?.message || '保存失败')
    } finally {
      setSaving(false)
    }
  }

  const toggleOnline = async (row, next) => {
    setBusyHist(`t-${row.id}`)
    try {
      const { data, error: e } = await supabase.rpc('ym_model_profile_toggle', {
        p_id: row.id,
        p_active: next,
      })
      if (e) throw e
      message.success(data?.message || (next ? '已上线' : '已下线'))
      load()
      loadHistory()
    } catch (e) {
      message.error(e?.message || '操作失败')
    } finally {
      setBusyHist(null)
    }
  }

  const restore = async (h, online) => {
    setBusyHist(`h-${h.id}-${online}`)
    try {
      const { data, error: e } = await supabase.rpc('ym_model_profile_restore', {
        p_history_id: h.id,
        p_online: online,
      })
      if (e) throw e
      message.success(data?.message || (online ? '已恢复并上线' : '已恢复为下线状态'))
      load()
      loadHistory()
    } catch (e) {
      message.error(e?.message || '恢复失败')
    } finally {
      setBusyHist(null)
    }
  }

  const remove = async (row) => {
    try {
      const { error: e } = await supabase.rpc('ym_model_profile_delete', { p_id: row.id })
      if (e) throw e
      message.success('已删除（历史里仍可找回）')
      load()
      loadHistory()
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
      title: '类型',
      dataIndex: 'scope',
      width: 100,
      render: (v) => (
        <Tag color={v === 'all' ? 'blue' : 'purple'}>{v === 'all' ? '全局兜底' : '账号分组'}</Tag>
      ),
    },
    {
      title: '状态',
      dataIndex: 'active',
      width: 150,
      render: (v, r) => (
        <Space size={6}>
          <Switch
            size="small"
            checked={!!v}
            checkedChildren="上线"
            unCheckedChildren="下线"
            disabled={!isStaff || (busyHist === `t-${r.id}`)}
            loading={busyHist === `t-${r.id}`}
            onChange={(next) => {
              if (next && !r.api_key) {
                message.warning('这套配置还没填密钥，不能上线')
                return
              }
              toggleOnline(r, next)
            }}
          />
          {v ? <Tag color="green">线上生效</Tag> : <Tag>未上线</Tag>}
        </Space>
      ),
    },
    {
      title: '备注',
      dataIndex: 'note',
      width: 150,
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
      width: 120,
      render: (_, r) => (
        <Space size={4}>
          <Button
            size="small"
            type="link"
            icon={<EditOutlined />}
            disabled={!isStaff}
            onClick={() => openEdit(r)}
          >
            编辑
          </Button>
          <Popconfirm
            title="删除这套模型？"
            description="删除后可在「历史配置」里找回；正在上线的配置需先下线。"
            okText="删除"
            cancelText="取消"
            okButtonProps={{ danger: true }}
            onConfirm={() => remove(r)}
            disabled={!isStaff || !!r.active}
          >
            <Button
              size="small"
              type="link"
              danger
              icon={<DeleteOutlined />}
              disabled={!isStaff || !!r.active}
            />
          </Popconfirm>
        </Space>
      ),
    },
  ]

  const historyColumns = [
    {
      title: '时间',
      dataIndex: 'created_at',
      width: 150,
      render: (v) => (v ? dayjs(v).format('MM-DD HH:mm:ss') : '—'),
    },
    {
      title: '配置名',
      dataIndex: 'name',
      width: 170,
      render: (v, r) => (
        <Space direction="vertical" size={0}>
          <Text strong>{v || '—'}</Text>
          <Text type="secondary" style={{ fontSize: 11 }}>
            {(r.profile_id || '').slice(0, 8)}…
          </Text>
        </Space>
      ),
    },
    {
      title: '变更',
      dataIndex: 'change_kind',
      width: 80,
      render: (v, r) => {
        const kind = v || r_action(r)
        const color =
          kind === '上线' ? 'green' : kind === '下线' ? 'default' : kind === '新增' ? 'blue' : kind === '删除' ? 'red' : 'gold'
        return <Tag color={color}>{kind}</Tag>
      },
    },
    {
      title: '接口 / 模型',
      key: 'cfg',
      render: (_, r) => (
        <div style={{ fontSize: 12 }}>
          <div>{r.base_url || '—'}</div>
          <div style={{ color: '#8a94a6' }}>
            {(r.vision_model || '—') + ' / ' + (r.text_model || '—')}
          </div>
        </div>
      ),
    },
    {
      title: '当时密钥',
      dataIndex: 'api_key_masked',
      width: 150,
      render: (v, r) => (r.has_key ? <Text code>{v}</Text> : <Tag color="warning">未填</Tag>),
    },
    {
      title: '当时状态',
      dataIndex: 'active',
      width: 90,
      render: (v) => (v ? <Tag color="green">线上</Tag> : <Tag>下线</Tag>),
    },
    {
      title: '操作者',
      key: 'actor',
      width: 150,
      ellipsis: true,
      render: (_, r) => <span style={{ fontSize: 12 }}>{r.actor_email || r.actor_role || '—'}</span>,
    },
    {
      title: '恢复',
      key: 'restore',
      width: 190,
      render: (_, r) => (
        <Space size={4} wrap>
          <Popconfirm
            title="恢复这个历史版本并上线？"
            description="会覆盖当前同名配置的内容，并同步为线上全局配置（所有客户端换新密钥）。"
            okText="恢复并上线"
            cancelText="取消"
            onConfirm={() => restore(r, true)}
            disabled={!isStaff || !r.has_key}
          >
            <Button
              size="small"
              type="primary"
              ghost
              icon={<CloudUploadOutlined />}
              loading={busyHist === `h-${r.id}-true`}
              disabled={!isStaff || !r.has_key}
            >
              上线
            </Button>
          </Popconfirm>
          <Tooltip title="恢复到该版本内容，但不上线（仅保存配置）">
            <Button
              size="small"
              icon={<CloudDownloadOutlined />}
              loading={busyHist === `h-${r.id}-false`}
              disabled={!isStaff}
              onClick={() => restore(r, false)}
            >
              下线恢复
            </Button>
          </Tooltip>
        </Space>
      ),
    },
  ]

  // 兼容旧历史行没有 change_kind 的情况
  function r_action(r) {
    return r?.action === 'insert' ? '新增' : r?.action === 'delete' ? '删除' : '修改'
  }

  return (
    <div>
      <StaffHeader
        isAuthor={role === 'author'}
        title="模型管理"
        subtitle="作者 / 管理员：多组模型可同时上线，按账号指定模型组，随时回滚历史版本"
      />
      <div style={{ padding: 24 }}>
        {role !== null && !isStaff && (
          <Alert
            type="info"
            showIcon
            style={{ marginBottom: 16 }}
            message="模型管理只有作者与管理员能操作"
          />
        )}

        <Tabs
          defaultActiveKey="current"
          items={[
            {
              key: 'current',
              label: `当前配置（上线 ${online} / 共 ${rows.length}）`,
              children: (
                <>
                  {error && (
                    <Alert type="error" showIcon style={{ marginBottom: 16 }} message="读取失败" description={error} />
                  )}
                  <Card
                    variant="borderless"
                    extra={
                      <Space>
                        <Button icon={<ReloadOutlined />} onClick={load} loading={loading}>
                          刷新
                        </Button>
                        <Button type="primary" icon={<PlusOutlined />} disabled={!isStaff} onClick={openNew}>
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
                            <Descriptions.Item label="归属范围">
                              {r.scope === 'all' ? '全局兜底' : r.scope === 'self' ? '仅创建者本人' : '账号分组'}
                            </Descriptions.Item>
                            <Descriptions.Item label="备用模型">
                              {r.fallback ? `是（优先级 ${r.fallback_priority ?? '-'}）` : '否'}
                            </Descriptions.Item>
                          </Descriptions>
                        ),
                      }}
                    />
                  </Card>
                </>
              ),
            },
            {
              key: 'accounts',
              label: `账号分组（${accounts.length}）`,
              children: (
                <Card
                  variant="borderless"
                  title="给账号指定模型组"
                  extra={
                    <Button icon={<ReloadOutlined />} onClick={loadAccounts} loading={accountsLoading}>
                      刷新
                    </Button>
                  }
                >
                  {accountsError && (
                    <Alert type="error" showIcon style={{ marginBottom: 12 }} message="读取账号失败" description={accountsError} />
                  )}
                  <div style={{ color: '#8a94a6', fontSize: 12, marginBottom: 12 }}>
                    一个账号一套密钥，快速/深度共用。选择「使用全局兜底」会取消该账号的分组绑定。
                  </div>
                  <Table
                    rowKey="id"
                    size="small"
                    dataSource={accounts}
                    loading={accountsLoading}
                    pagination={{ pageSize: 20, showSizeChanger: false }}
                    scroll={{ x: 900 }}
                    columns={[
                      {
                        title: '账号',
                        dataIndex: 'email',
                        render: (v, r) => (
                          <div>
                            <div style={{ fontWeight: 600 }}>{r.nickname || '—'}</div>
                            <div style={{ fontSize: 11, color: '#8a94a6' }}>{v || '—'}</div>
                          </div>
                        ),
                      },
                      {
                        title: '状态',
                        dataIndex: 'active',
                        width: 90,
                        render: (v) => (v ? <Tag color="green">正常</Tag> : <Tag color="red">已停用</Tag>),
                      },
                      {
                        title: '当前模型组',
                        dataIndex: 'agent_model_fast',
                        render: (v) => {
                          const hit = rows.find((r) => r.id === v)
                          return hit ? <Tag color="purple">{hit.name}</Tag> : <span style={{ fontSize: 12 }}>全局兜底</span>
                        },
                      },
                      {
                        title: '指定模型组',
                        key: 'bind',
                        width: 260,
                        render: (_, r) => {
                          const locked = isAuthorAccount(r)
                          return (
                            <Tooltip title={locked ? '作者账号受保护，管理员不能修改模型组' : null}>
                              <Select
                                style={{ width: 220 }}
                                value={r.agent_model_fast || '__none__'}
                                loading={bindingUid === r.id}
                                disabled={!isStaff || locked}
                                onChange={(v) => bindAccount(r.id, v === '__none__' ? null : v)}
                                options={[
                                  { value: '__none__', label: '使用全局兜底' },
                                  ...rows
                                    .filter((x) => x.active && x.api_key)
                                    .map((x) => ({ value: x.id, label: x.name })),
                                ]}
                              />
                            </Tooltip>
                          )
                        },
                      },
                    ]}
                  />
                </Card>
              ),
            },
            {
              key: 'history',
              label: `历史配置（${history.length}）`,
              children: (
                <Card
                  variant="borderless"
                  title={
                    <Space>
                      <HistoryOutlined />
                      全部历史版本（新增 / 修改 / 上下线 / 删除都会留痕）
                    </Space>
                  }
                  extra={
                    <Button icon={<ReloadOutlined />} onClick={loadHistory} loading={histLoading}>
                      刷新
                    </Button>
                  }
                >
                  {histError && (
                    <Alert type="error" showIcon style={{ marginBottom: 12 }} message="读取历史失败" description={histError} />
                  )}
                  <Table
                    rowKey="id"
                    size="small"
                    columns={historyColumns}
                    dataSource={history}
                    loading={histLoading}
                    pagination={{ pageSize: 15, showSizeChanger: false, showTotal: (t) => `共 ${t} 条` }}
                    scroll={{ x: 1200 }}
                    locale={{ emptyText: '还没有历史记录，保存一次配置后就会出现在这里' }}
                  />
                  <div style={{ color: '#8a94a6', fontSize: 12, marginTop: 10 }}>
                    「上线」= 用该历史版本覆盖配置并立即同步到全局模型服务（客户端约 1 分钟内换新密钥）；
                    「下线恢复」= 只把内容恢复到配置池里，不改变当前线上配置。
                  </div>
                </Card>
              ),
            },
          ]}
        />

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
            <Form.Item
              name="api_key"
              label={editing ? 'API Key（留空 = 沿用原密钥）' : 'API Key'}
              extra={editing ? '只有真填了新 Key 才会覆盖，留空不会清掉原密钥' : null}
            >
              <Input.Password placeholder="sk-..." autoComplete="new-password" />
            </Form.Item>
            <Form.Item name="note" label="备注">
              <Input placeholder="例如：A组客户 / B组客户" />
            </Form.Item>
            <Space style={{ display: 'flex' }} size={16}>
              <Form.Item name="scope" label="归属范围" style={{ flex: 1 }}>
                <Select
                  options={[
                    { value: 'selected', label: '账号分组（仅绑定/授权账号）' },
                    { value: 'all', label: '全局兜底' },
                    { value: 'self', label: '仅创建者本人' },
                  ]}
                />
              </Form.Item>
              <Form.Item name="fallback_priority" label="兜底优先级" style={{ width: 140 }}>
                <Input type="number" />
              </Form.Item>
            </Space>
            <Form.Item
              name="active"
              label="上线到模型服务"
              valuePropName="checked"
              extra="多组模型可以同时上线；账号分组只给绑定账号使用，全局兜底给未绑定账号使用"
            >
              <Switch checkedChildren="上线" unCheckedChildren="下线" />
            </Form.Item>
          </Form>
        </Modal>
      </div>
    </div>
  )
}

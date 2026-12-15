import React, { useEffect, useState, useCallback } from 'react'
import {
  Card,
  Form,
  Input,
  InputNumber,
  Select,
  AutoComplete,
  Switch,
  Button,
  App,
  Row,
  Col,
  Alert,
  Descriptions,
  Tag,
  Table,
  Space,
  Popconfirm,
  Divider,
  Typography,
} from 'antd'
import {
  ApiOutlined,
  SaveOutlined,
  SafetyOutlined,
  ReloadOutlined,
  KeyOutlined,
  ThunderboltOutlined,
  HistoryOutlined,
  PoweroffOutlined,
} from '@ant-design/icons'
import dayjs from 'dayjs'
import { supabase } from '../lib/supabase'

const { Text } = Typography

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || 'https://wcnssyiqitugqfmcbdhe.supabase.co'
const SUPABASE_ANON = import.meta.env.VITE_SUPABASE_ANON_KEY || ''

const ARK_BASE = 'https://ark.cn-beijing.volces.com/api/v3'

// 只是「候选」，不是可选范围 —— 下面用 AutoComplete，任何一个模型名都能直接填。
// 为什么要能手填：豆包/DeepSeek/其它兼容 OpenAI 协议的服务都在换模型名，
// 写死的下拉框等于每次上新模型都要重发一次后台。
const VISION_MODELS = [
  { label: '豆包 Seed 2.0 Lite（原版同款）', value: 'doubao-seed-2-0-lite-260428' },
  { label: '豆包 Seed 2.0 Pro', value: 'doubao-seed-2-0-pro' },
  { label: '豆包 Seed 1.6 Vision', value: 'doubao-seed-1-6-251015' },
  { label: 'DeepSeek-VL2（需接口地址支持）', value: 'deepseek-vl2' },
]

const TEXT_MODELS = [
  { label: '豆包 Seed 1.6（原版同款）', value: 'doubao-seed-1-6-251015' },
  { label: '豆包 Seed 2.0 Lite', value: 'doubao-seed-2-0-lite-260428' },
  { label: 'DeepSeek Chat', value: 'deepseek-chat' },
  { label: 'DeepSeek Reasoner', value: 'deepseek-reasoner' },
]

/** 统一调用 model-admin 云函数（自动带当前 access_token） */
async function callAdmin(payload) {
  const { data } = await supabase.auth.getSession()
  const token = data?.session?.access_token
  if (!token) throw new Error('登录已过期，请重新登录')

  const res = await fetch(`${SUPABASE_URL}/functions/v1/model-admin`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      apikey: SUPABASE_ANON,
    },
    body: JSON.stringify(payload),
  })
  const json = await res.json().catch(() => ({}))
  if (!res.ok || !json?.ok) {
    throw new Error(json?.message || json?.error || `HTTP ${res.status}`)
  }
  return json
}

export default function ModelServicePanel() {
  const { message } = App.useApp()
  const [form] = Form.useForm()
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [testing, setTesting] = useState(false)
  const [config, setConfig] = useState(null)
  const [stats, setStats] = useState({ issued_24h: 0 })
  const [leases, setLeases] = useState([])
  const [leaseLoading, setLeaseLoading] = useState(false)
  // 服务端 model-admin：作者/管理员都能改全局配置；一键吊销仅作者
  const [role, setRole] = useState(null)
  const [toggling, setToggling] = useState(false)

  const [history, setHistory] = useState([])
  const [histLoading, setHistLoading] = useState(false)
  const [histError, setHistError] = useState('')
  const [rolling, setRolling] = useState(null)

  const isAuthor = role === 'author'
  const isStaff = role === 'author' || role === 'admin'

  useEffect(() => {
    let cancelled = false
    supabase
      .rpc('ym_role')
      .then(({ data, error }) => {
        if (!cancelled && !error) setRole(data || 'user')
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  const loadConfig = useCallback(async () => {
    setLoading(true)
    try {
      const res = await callAdmin({ action: 'get' })
      setConfig(res.config)
      setStats(res.stats || { issued_24h: 0 })
      form.setFieldsValue({
        base_url: res.config.base_url,
        vision_model: res.config.vision_model,
        text_model: res.config.text_model,
        lease_minutes: res.config.lease_minutes,
        enabled: res.config.enabled,
        heartbeat_seconds: res.config.heartbeat_seconds,
        offline_grace_seconds: res.config.offline_grace_seconds,
        bind_device: res.config.bind_device,
        api_key: '',
      })
    } catch (e) {
      message.error('读取配置失败：' + (e?.message || e))
    } finally {
      setLoading(false)
    }
  }, [form, message])

  const loadLeases = useCallback(async () => {
    setLeaseLoading(true)
    try {
      const res = await callAdmin({ action: 'leases', limit: 30 })
      setLeases(res.leases || [])
    } catch (e) {
      message.error('读取签发记录失败：' + (e?.message || e))
    } finally {
      setLeaseLoading(false)
    }
  }, [message])

  const loadHistory = useCallback(async () => {
    setHistLoading(true)
    setHistError('')
    try {
      const { data, error: e } = await supabase.rpc('ym_model_config_history', { p_limit: 100 })
      if (e) throw e
      setHistory(Array.isArray(data) ? data : [])
    } catch (e) {
      setHistError(e?.message || String(e))
      setHistory([])
    } finally {
      setHistLoading(false)
    }
  }, [])

  useEffect(() => {
    loadConfig()
    loadLeases()
    loadHistory()
  }, [loadConfig, loadLeases, loadHistory])

  const save = async () => {
    if (!isStaff) {
      message.warning('仅作者与管理员可以修改全局模型配置')
      return
    }
    let values
    try {
      values = await form.validateFields()
    } catch {
      return
    }
    setSaving(true)
    try {
      const res = await callAdmin({
        action: 'update',
        base_url: values.base_url,
        vision_model: values.vision_model,
        text_model: values.text_model,
        lease_minutes: values.lease_minutes,
        enabled: values.enabled,
        heartbeat_seconds: values.heartbeat_seconds,
        offline_grace_seconds: values.offline_grace_seconds,
        bind_device: values.bind_device,
        api_key: values.api_key || undefined,
      })
      message.success(res.message || '已保存')
      form.setFieldValue('api_key', '')
      await loadConfig()
      await loadLeases()
      await loadHistory()
    } catch (e) {
      message.error('保存失败：' + (e?.message || e))
    } finally {
      setSaving(false)
    }
  }

  /** 一键上线 / 下线全局模型服务（不用改表单其它字段） */
  const toggleEnabled = async () => {
    if (!isStaff || !config) return
    const next = !config.enabled
    setToggling(true)
    try {
      const res = await callAdmin({ action: 'update', enabled: next })
      message.success(next ? '模型服务已上线' : '模型服务已下线，所有客户端将无法获取密钥')
      await loadConfig()
      await loadLeases()
      await loadHistory()
    } catch (e) {
      message.error('操作失败：' + (e?.message || e))
    } finally {
      setToggling(false)
    }
  }

  /** 回滚到历史配置：p_enabled 控制回滚后是上线还是下线 */
  const rollback = async (h, enabled) => {
    setRolling(`h-${h.id}-${enabled}`)
    try {
      const { data, error: e } = await supabase.rpc('ym_model_config_rollback', {
        p_history_id: h.id,
        p_enabled: enabled,
      })
      if (e) throw e
      message.success(data?.message || '已回滚')
      await loadConfig()
      await loadLeases()
      await loadHistory()
    } catch (e) {
      message.error('回滚失败：' + (e?.message || e))
    } finally {
      setRolling(null)
    }
  }

  /** 用新填的 Key 直接打一次模型接口，避免「保存成功但客户端跑不起来」 */
  const testConnection = async () => {
    const values = form.getFieldsValue()
    const key = (values.api_key || '').trim()
    if (!key) {
      message.warning('请先在「新密钥」里填入要测试的 Key')
      return
    }
    const base = (values.base_url || ARK_BASE).replace(/\/$/, '')
    const model = values.vision_model || 'doubao-seed-2-0-lite-260428'
    setTesting(true)
    try {
      const res = await fetch(`${base}/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
        body: JSON.stringify({
          model,
          messages: [{ role: 'user', content: '只回复两个字：正常' }],
          max_tokens: 16,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        const detail = data?.error?.message || data?.message || `HTTP ${res.status}`
        throw new Error(detail)
      }
      message.success(`连接正常，模型可用：${model}`)
    } catch (e) {
      message.error('连接失败：' + (e?.message || e))
    } finally {
      setTesting(false)
    }
  }

  const revokeAll = async () => {
    try {
      const res = await callAdmin({ action: 'revoke' })
      message.success(res.message || '已吊销')
      await loadConfig()
      await loadLeases()
      await loadHistory()
    } catch (e) {
      message.error('吊销失败：' + (e?.message || e))
    }
  }

  const leaseColumns = [
    {
      title: '客户邮箱',
      dataIndex: 'email',
      key: 'email',
      render: (v) => v || '-',
    },
    {
      title: '设备',
      dataIndex: 'device_hint',
      key: 'device_hint',
      render: (v, row) => (
        <span style={{ color: '#8a94a6', fontSize: 12 }}>
          {v || '-'}
          {row.device_id ? ` · ${String(row.device_id).slice(0, 6)}…` : ''}
        </span>
      ),
    },
    {
      title: '最后心跳',
      dataIndex: 'last_seen_at',
      key: 'last_seen_at',
      render: (v) => {
        if (!v) return <Tag>未心跳</Tag>
        const diff = Math.floor((Date.now() - new Date(v).getTime()) / 1000)
        const label =
          diff < 60 ? `${diff} 秒前` : diff < 3600 ? `${Math.floor(diff / 60)} 分钟前` : `${Math.floor(diff / 3600)} 小时前`
        return <span style={{ fontSize: 12, color: diff < 300 ? '#1D9E75' : '#8a94a6' }}>{label}</span>
      },
    },
    {
      title: '心跳数',
      dataIndex: 'heartbeat_count',
      key: 'heartbeat_count',
      render: (v) => <span style={{ fontSize: 12 }}>{v ?? 0}</span>,
    },
    {
      title: '到期',
      dataIndex: 'expires_at',
      key: 'expires_at',
      render: (v) => (v ? new Date(v).toLocaleTimeString('zh-CN') : '-'),
    },
    {
      title: '状态',
      dataIndex: 'revoked',
      key: 'revoked',
      render: (revoked, row) => {
        if (revoked) return <Tag color="default">已吊销</Tag>
        if (new Date(row.expires_at).getTime() < Date.now()) return <Tag>已过期</Tag>
        const seen = row.last_seen_at ? (Date.now() - new Date(row.last_seen_at).getTime()) / 1000 : Infinity
        if (seen > 300) return <Tag color="warning">离线</Tag>
        return <Tag color="success">在线</Tag>
      },
    },
  ]

  const historyColumns = [
    {
      title: '版本',
      dataIndex: 'config_version',
      width: 70,
      render: (v) => <Tag color="processing">v{v ?? '-'}</Tag>,
    },
    {
      title: '时间',
      dataIndex: 'created_at',
      width: 150,
      render: (v) => (v ? dayjs(v).format('MM-DD HH:mm:ss') : '—'),
    },
    {
      title: '操作',
      dataIndex: 'change_kind',
      width: 110,
      render: (v, r) => {
        const color =
          v === '回滚' ? 'purple' : v === '换密钥' ? 'red' : v === '启用' ? 'green' : v === '停用' ? 'default' : 'blue'
        return (
          <Space direction="vertical" size={0}>
            <Tag color={color}>{v || '修改'}</Tag>
            {r.action === 'rollback' && (
              <Text type="secondary" style={{ fontSize: 11 }}>
                回滚自历史
              </Text>
            )}
          </Space>
        )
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
      title: '密钥',
      dataIndex: 'api_key_masked',
      width: 150,
      render: (v, r) => (r.has_key ? <Text code>{v}</Text> : <Tag color="warning">未配置</Tag>),
    },
    {
      title: '租约/心跳/断连',
      key: 'params',
      width: 150,
      render: (_, r) => (
        <span style={{ fontSize: 12, color: '#8a94a6' }}>
          {r.lease_minutes ?? '-'} 分 / {r.heartbeat_seconds ?? '-'}s / {r.offline_grace_seconds ?? '-'}s
        </span>
      ),
    },
    {
      title: '当时开关',
      dataIndex: 'enabled',
      width: 90,
      render: (v) => (v ? <Tag color="success">启用</Tag> : <Tag color="error">关闭</Tag>),
    },
    {
      title: '操作者',
      key: 'actor',
      width: 140,
      ellipsis: true,
      render: (_, r) => <span style={{ fontSize: 12 }}>{r.actor_email || r.actor_role || '—'}</span>,
    },
    {
      title: '回滚',
      key: 'rollback',
      width: 190,
      render: (_, r) => (
        <Space size={4} wrap>
          <Popconfirm
            title={`回滚到 v${r.config_version} 并上线？`}
            description="会覆盖当前接口/模型/密钥等参数，所有客户端约 1 分钟内自动换新。"
            okText="回滚并上线"
            cancelText="取消"
            onConfirm={() => rollback(r, true)}
            disabled={!isStaff || !r.has_key}
          >
            <Button
              size="small"
              type="primary"
              ghost
              icon={<HistoryOutlined />}
              loading={rolling === `h-${r.id}-true`}
              disabled={!isStaff || !r.has_key}
            >
              恢复上线
            </Button>
          </Popconfirm>
          <Popconfirm
            title={`回滚到 v${r.config_version} 并下线？`}
            description="回滚参数后把模型服务置于关闭状态。"
            okText="回滚并下线"
            cancelText="取消"
            onConfirm={() => rollback(r, false)}
            disabled={!isStaff}
          >
            <Button
              size="small"
              loading={rolling === `h-${r.id}-false`}
              disabled={!isStaff}
            >
              下线
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ]

  return (
    <>
      <Alert
        style={{ marginBottom: 18 }}
        type="info"
        showIcon
        icon={<ThunderboltOutlined />}
        message="密钥下发 + 心跳在线校验，本地直连不占云函数额度"
        description="客户端登录后申请一段短期密钥（默认 2 小时），拿到后由本地程序直接连接模型服务。密钥只存内存、绑定本机硬件指纹，并每隔 60 秒向服务器心跳一次；断连超过宽限期会自动停止工作。更换密钥后所有客户端会在 1 分钟内自动换新。"
      />

      <Card
        title="当前状态"
        variant="borderless"
        loading={loading}
        extra={
          <Space>
            <Popconfirm
              title={config?.enabled ? '下线全局模型服务？' : '上线全局模型服务？'}
              description={
                config?.enabled
                  ? '下线后所有客户端立即无法获取新密钥。'
                  : '上线后客户端可正常申请密钥并连接模型服务。'
              }
              okText={config?.enabled ? '确认下线' : '确认上线'}
              cancelText="取消"
              okButtonProps={{ danger: !!config?.enabled }}
              onConfirm={toggleEnabled}
              disabled={!isStaff || !config}
            >
              <Button
                size="small"
                danger={!!config?.enabled}
                icon={<PoweroffOutlined />}
                loading={toggling}
                disabled={!isStaff || !config}
              >
                {config?.enabled ? '立即下线' : '立即上线'}
              </Button>
            </Popconfirm>
            <Button
              size="small"
              icon={<ReloadOutlined />}
              onClick={() => {
                loadConfig()
                loadLeases()
                loadHistory()
              }}
            >
              刷新
            </Button>
          </Space>
        }
      >
        <Descriptions column={{ xs: 1, sm: 2, lg: 4 }} size="small">
          <Descriptions.Item label="服务状态">
            {config?.enabled ? (
              <Tag color="success">已启用</Tag>
            ) : (
              <Tag color="error">已关闭</Tag>
            )}
          </Descriptions.Item>
          <Descriptions.Item label="密钥">
            {config?.has_key ? (
              <span style={{ fontFamily: 'monospace', fontSize: 12 }}>{config.api_key_masked}</span>
            ) : (
              <Tag color="warning">未配置</Tag>
            )}
          </Descriptions.Item>
          <Descriptions.Item label="配置版本">
            <Tag color="processing">v{config?.config_version ?? '-'}</Tag>
          </Descriptions.Item>
          <Descriptions.Item label="24 小时签发">
            <span style={{ color: '#527199', fontWeight: 500 }}>{stats.issued_24h}</span> 次
          </Descriptions.Item>
          <Descriptions.Item label="视觉模型">{config?.vision_model || '-'}</Descriptions.Item>
          <Descriptions.Item label="文本模型">{config?.text_model || '-'}</Descriptions.Item>
          <Descriptions.Item label="租约时长">{config?.lease_minutes ?? '-'} 分钟</Descriptions.Item>
          <Descriptions.Item label="心跳/断连">
            {config?.heartbeat_seconds ?? '-'}s / {config?.offline_grace_seconds ?? '-'}s
          </Descriptions.Item>
          <Descriptions.Item label="机器绑定">
            {config?.bind_device ? (
              <Tag color="processing">已开启</Tag>
            ) : (
              <Tag>已关闭</Tag>
            )}
          </Descriptions.Item>
          <Descriptions.Item label="最后更新">
            {config?.updated_at ? new Date(config.updated_at).toLocaleString('zh-CN') : '-'}
          </Descriptions.Item>
        </Descriptions>
      </Card>

      {isStaff ? (
        <Form form={form} layout="vertical" style={{ marginTop: 18 }}>
          <Row gutter={18}>
            <Col xs={24} lg={12}>
              <Card title="模型接口" variant="borderless">
                <Form.Item
                  name="base_url"
                  label="接口地址"
                  extra="OpenAI 兼容端点，末尾不带斜杠"
                >
                  <Input placeholder={ARK_BASE} />
                </Form.Item>
                <Form.Item
                  name="vision_model"
                  label="视觉模型（看屏幕、识别未读）"
                  extra="可以直接填任何模型名，不限于下拉里的候选"
                >
                  <AutoComplete
                    options={VISION_MODELS}
                    placeholder="例如 doubao-seed-2-0-lite-260428"
                    filterOption={(input, option) =>
                      String(option?.value || '')
                        .toLowerCase()
                        .includes(String(input || '').toLowerCase()) ||
                      String(option?.label || '').includes(String(input || ''))
                    }
                  />
                </Form.Item>
                <Form.Item
                  name="text_model"
                  label="文本模型（生成回复）"
                  extra="可以直接填任何模型名，不限于下拉里的候选"
                >
                  <AutoComplete
                    options={TEXT_MODELS}
                    placeholder="例如 doubao-seed-1-6-251015"
                    filterOption={(input, option) =>
                      String(option?.value || '')
                        .toLowerCase()
                        .includes(String(input || '').toLowerCase()) ||
                      String(option?.label || '').includes(String(input || ''))
                    }
                  />
                </Form.Item>
              </Card>
            </Col>

            <Col xs={24} lg={12}>
              <Card title="密钥与租约" variant="borderless">
                <Form.Item
                  name="api_key"
                  label="新密钥（留空则不修改）"
                  extra={
                    config?.has_key
                      ? `当前：${config.api_key_masked}　填入新 Key 会自动作废所有客户端已拿到的旧密钥`
                      : '还没有配置密钥，客户端将无法使用'
                  }
                >
                  <Input.Password
                    placeholder="Ark API Key，形如 ark-xxxxxxxx"
                    autoComplete="new-password"
                    prefix={<KeyOutlined style={{ color: '#c3ccdb' }} />}
                  />
                </Form.Item>
                <Form.Item
                  name="lease_minutes"
                  label="密钥有效期（分钟）"
                  extra="到期前 30% 时客户端自动续期，不会中断使用；值越小越安全，但续期请求越多"
                >
                  <InputNumber min={5} max={1440} step={30} style={{ width: '100%' }} suffix="分钟" />
                </Form.Item>
                <Form.Item
                  name="heartbeat_seconds"
                  label="心跳间隔（秒）"
                  extra="客户端每隔多久向服务器报到一次。越短越难绕过管控，但函数调用次数会增加"
                >
                  <InputNumber min={15} max={3600} step={15} style={{ width: '100%' }} suffix="秒" />
                </Form.Item>
                <Form.Item
                  name="offline_grace_seconds"
                  label="断连作废（秒）"
                  extra="超过这个时间没收到心跳，客户端自动停止工作。建议设为心跳间隔的 3 倍"
                >
                  <InputNumber min={15} max={7200} step={30} style={{ width: '100%' }} suffix="秒" />
                </Form.Item>
                <Form.Item
                  name="bind_device"
                  label="绑定机器"
                  valuePropName="checked"
                  extra="开启后密钥与电脑硬件指纹绑定，拷到别的电脑会立即失效"
                >
                  <Switch />
                </Form.Item>
                <Form.Item
                  name="enabled"
                  label="启用模型服务"
                  valuePropName="checked"
                  extra="关闭后所有客户端立即无法获取密钥"
                >
                  <Switch />
                </Form.Item>
              </Card>
            </Col>
          </Row>

          <div style={{ marginTop: 18, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <Button type="primary" icon={<SaveOutlined />} loading={saving} onClick={save}>
              保存配置
            </Button>
            <Button icon={<ApiOutlined />} loading={testing} onClick={testConnection}>
              测试新密钥
            </Button>
            {isAuthor && (
              <Popconfirm
                title="确认吊销全部密钥？"
                description="所有客户端会立即失去模型能力，直到下次自动续期重新申请。"
                okText="确认吊销"
                cancelText="取消"
                okButtonProps={{ danger: true }}
                onConfirm={revokeAll}
              >
                <Button danger icon={<SafetyOutlined />}>
                  一键吊销全部密钥
                </Button>
              </Popconfirm>
            )}
          </div>
        </Form>
      ) : (
        <Alert
          style={{ marginTop: 18 }}
          type="info"
          showIcon
          message="全局模型配置仅作者与管理员可修改"
          description="上方为只读配置（模型名称、心跳参数、密钥掩码等），下方为历史配置与签发记录。"
        />
      )}

      <Divider style={{ margin: '24px 0 0' }} />

      <Card
        title={
          <Space>
            <HistoryOutlined />
            历史配置（每次变更都留痕，可随时回滚上线/下线）
          </Space>
        }
        variant="borderless"
        style={{ marginTop: 18 }}
        extra={
          <Button size="small" icon={<ReloadOutlined />} onClick={loadHistory} loading={histLoading}>
            刷新
          </Button>
        }
      >
        {histError && (
          <Alert type="error" showIcon style={{ marginBottom: 12 }} message="读取历史配置失败" description={histError} />
        )}
        <Table
          rowKey="id"
          size="small"
          loading={histLoading}
          columns={historyColumns}
          dataSource={history}
          pagination={{ pageSize: 8, showSizeChanger: false, showTotal: (t) => `共 ${t} 条` }}
          scroll={{ x: 1250 }}
          locale={{ emptyText: '还没有历史记录，保存一次配置后就会出现' }}
        />
        <div style={{ color: '#8a94a6', fontSize: 12, marginTop: 10 }}>
          每次保存、换密钥、启停、上线切换、一键吊销、回滚都会生成一条历史版本。
          「恢复上线」会把该版本的接口/模型/密钥/参数写回当前配置并启用；「下线」则回滚参数后关闭服务。
        </div>
      </Card>

      <Card
        title="最近签发记录"
        variant="borderless"
        style={{ marginTop: 18 }}
        extra={
          <Button size="small" icon={<ReloadOutlined />} onClick={loadLeases}>
            刷新
          </Button>
        }
      >
        <Table
          rowKey="id"
          size="small"
          loading={leaseLoading}
          columns={leaseColumns}
          dataSource={leases}
          pagination={{ pageSize: 10, showSizeChanger: false }}
          scroll={{ x: 760 }}
          locale={{ emptyText: '暂无签发记录' }}
        />
        <div style={{ color: '#8a94a6', fontSize: 12, marginTop: 10 }}>
          每条记录代表某个客户端拿到过一次密钥。刷新密钥或点「一键吊销」后，旧记录会标记为已吊销。
        </div>
      </Card>
    </>
  )
}

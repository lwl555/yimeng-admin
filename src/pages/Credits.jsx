import React, { useCallback, useEffect, useState } from 'react'
import {
  Alert,
  App,
  Button,
  Card,
  Col,
  Descriptions,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Row,
  Select,
  Space,
  Statistic,
  Table,
  Tag,
  Typography,
  Upload,
} from 'antd'
import { ReloadOutlined, SaveOutlined, WalletOutlined, ShoppingOutlined, ThunderboltOutlined, PlusOutlined, UploadOutlined } from '@ant-design/icons'
import dayjs from 'dayjs'
import { supabase } from '../lib/supabase'
import StaffHeader from '../components/StaffHeader'

const { Text, Paragraph } = Typography

/** 金额（分）→ ¥ 显示 */
const yuan = (cents) => (cents === null || cents === undefined ? '未定价' : `¥ ${(Number(cents) / 100).toFixed(2)}`)

/**
 * 算力与订单：平台统一用「算力」计费。
 *   - 兑换比例、下单弹窗联系方式：作者可改
 *   - 算力包价格、每模型每次消耗：作者可改（管理员只读）
 *   - 订单列表：管理员/作者都能看
 */
export default function Credits() {
  const { message } = App.useApp()
  const [role, setRole] = useState(null)
  const isStaff = role === 'author' || role === 'admin'
  const isAuthor = role === 'author'
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [cfg, setCfg] = useState(null)
  const [products, setProducts] = useState([])
  const [rates, setRates] = useState([])
  const [orders, setOrders] = useState([])
  const [usage, setUsage] = useState(null)
  const [actionCosts, setActionCosts] = useState({})
  const [versionGate, setVersionGate] = useState({ enabled: false, min_version: '1.0.8', update_url: '', update_notice: '' })

  const [editCfg, setEditCfg] = useState(false)
  const [editProduct, setEditProduct] = useState(null)
  const [editRate, setEditRate] = useState(null)
  const [editAction, setEditAction] = useState(false)
  const [saving, setSaving] = useState(false)
  const [uploadingQr, setUploadingQr] = useState(false)
  const [cfgForm] = Form.useForm()
  const [prodForm] = Form.useForm()
  const [rateForm] = Form.useForm()
  const [actionForm] = Form.useForm()

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [c, p, r, o, u, a, vg] = await Promise.all([
        supabase.rpc('ym_pay_settings_get'),
        supabase.from('ym_compute_products').select('*').order('sort'),
        supabase.from('ym_compute_rates').select('*').order('model_name'),
        supabase.from('ym_orders').select('*').order('created_at', { ascending: false }).limit(50),
        supabase.rpc('ym_usage_summary', { p_days: 7 }),
        supabase.rpc('ym_action_costs_get'),
        supabase.rpc('ym_version_gate_get'),
      ])
      if (c.error) throw c.error
      setCfg(c.data || {})
      setProducts(p.data || [])
      setRates(r.data || [])
      setOrders(o.data || [])
      setUsage(u.error ? null : u.data)
      setActionCosts(a.error ? {} : (a.data || {}))
      if (!vg.error && vg.data) setVersionGate(vg.data)
    } catch (e) {
      setError(e?.message || String(e))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    supabase.rpc('ym_role').then(({ data }) => setRole(data || 'user'))
    load()
  }, [load])

  const ratio = Number(cfg?.credits_per_yuan || 0)
  const unit = cfg?.unit_name || '算力'

  const saveCfg = async () => {
    const v = await cfgForm.validateFields()
    setSaving(true)
    try {
      const { error: e } = await supabase.rpc('ym_pay_settings_set', {
        p_credits_per_yuan: v.credits_per_yuan,
        p_unit_name: v.unit_name,
        p_popup_title: v.popup_title,
        p_popup_note: v.popup_note,
        p_wechat_id: v.wechat_id,
        p_qr_image_url: v.qr_image_url,
      })
      if (e) throw e
      message.success('已保存')
      setEditCfg(false)
      load()
    } catch (e) {
      message.error(e?.message || '保存失败')
    } finally {
      setSaving(false)
    }
  }

  const uploadQr = async (file) => {
    if (!file) return
    const rawExt = String(file.name || '').split('.').pop() || 'png'
    const ext = rawExt.toLowerCase().replace(/[^a-z0-9]/g, '') || 'png'
    const path = `service-qr-${Date.now()}.${ext}`
    setUploadingQr(true)
    try {
      const { error } = await supabase.storage
        .from('contact-qrcodes')
        .upload(path, file, {
          contentType: file.type || `image/${ext}`,
          cacheControl: '3600',
          upsert: true,
        })
      if (error) throw error
      const { data } = supabase.storage.from('contact-qrcodes').getPublicUrl(path)
      cfgForm.setFieldsValue({ qr_image_url: data?.publicUrl || '' })
      message.success('二维码已上传，点击“保存”后同步到客户端')
    } catch (e) {
      message.error(e?.message || '二维码上传失败')
    } finally {
      setUploadingQr(false)
    }
  }

  const saveProduct = async () => {
    const v = await prodForm.validateFields()
    setSaving(true)
    try {
      const { error: e } = await supabase.rpc('ym_credits_product_upsert', {
        p_id: editProduct?.isNew ? null : editProduct?.id ?? null,
        p_name: v.name,
        p_credits: v.credits,
        p_price_cents: Math.round(Number(v.price_yuan || 0) * 100),
        p_note: v.note || '',
        p_active: !!v.active,
        p_sort: v.sort ?? 100,
      })
      if (e) throw e
      message.success('已保存')
      setEditProduct(null)
      load()
    } catch (e) {
      message.error(e?.message || '保存失败')
    } finally {
      setSaving(false)
    }
  }

  const saveRate = async () => {
    const v = await rateForm.validateFields()
    setSaving(true)
    try {
      const { error: e } = await supabase.rpc('ym_credits_rate_set', {
        p_model: editRate?.isNew ? v.model_name : editRate?.model_name || v.model_name,
        p_fast: v.fast_cost,
        p_deep: v.deep_cost,
        p_fast_jitter: v.fast_jitter ?? 0,
        p_deep_jitter: v.deep_jitter ?? 0,
        p_note: v.note || '',
      })
      if (e) throw e
      message.success('已保存')
      setEditRate(null)
      load()
    } catch (e) {
      message.error(e?.message || '保存失败')
    } finally {
      setSaving(false)
    }
  }

  const saveActionCosts = async () => {
    const v = await actionForm.validateFields()
    setSaving(true)
    try {
      for (const [action, cost] of Object.entries({
        agent_update: v.agent_update,
        settings_ai_chat: v.settings_ai_chat,
        memory_learn: v.memory_learn,
      })) {
        const { error: e } = await supabase.rpc('ym_action_cost_set', {
          p_action: action,
          p_cost: Number(cost || 0),
        })
        if (e) throw e
      }
      message.success('已保存，客户端下次心跳后生效')
      setEditAction(false)
      load()
    } catch (e) {
      message.error(e?.message || '保存失败')
    } finally {
      setSaving(false)
    }
  }

  const saveVersionGate = async (enabled) => {
    setSaving(true)
    try {
      const { error: e } = await supabase.rpc('ym_version_gate_set', {
        p_enabled: enabled,
        p_min_version: versionGate.min_version,
        p_update_url: versionGate.update_url || null,
        p_update_notice: versionGate.update_notice || null,
      })
      if (e) throw e
      message.success(enabled ? '已开启版本管控：旧版本将无法使用' : '已关闭版本管控')
      load()
    } catch (e) {
      message.error(e?.message || '保存失败')
    } finally {
      setSaving(false)
    }
  }

  const deleteProduct = async (row) => {
    try {
      const { error: e } = await supabase.rpc('ym_credits_product_delete', { p_id: row.id })
      if (e) throw e
      message.success('已删除')
      load()
    } catch (e) {
      message.error(e?.message || '删除失败')
    }
  }

  const deleteRate = async (row) => {
    try {
      const { data, error: e } = await supabase.rpc('ym_del_compute_rate', { p_model: row.model_name })
      if (e) throw e
      const res = Array.isArray(data) ? data[0] : data
      if (res && res.ok === false) throw new Error(res.message || '删除失败')
      message.success('已删除')
      load()
    } catch (e) {
      message.error(e?.message || '删除失败')
    }
  }

  const totalCredits = products.reduce((s, p) => s + (Number(p.credits) || 0), 0)
  const paidOrders = orders.filter((o) => o.status === 'paid')

  const productColumns = [
    { title: '套餐名', dataIndex: 'name', render: (v) => <Text strong>{v}</Text> },
    {
      title: `${unit}数`,
      dataIndex: 'credits',
      width: 130,
      render: (v) => `${Number(v || 0).toLocaleString()} ${unit}`,
    },
    { title: '售价', dataIndex: 'price_cents', width: 120, render: (v) => yuan(v) },
    {
      title: '实际单价',
      key: 'rate',
      width: 150,
      render: (_, r) =>
        r.price_cents && r.credits
          ? `¥${(Number(r.price_cents) / 100 / Number(r.credits)).toFixed(4)} / ${unit}`
          : '—',
    },
    { title: '说明', dataIndex: 'note', ellipsis: true, render: (v) => v || '—' },
    {
      title: '状态',
      dataIndex: 'active',
      width: 80,
      render: (v) => (v ? <Tag color="green">在售</Tag> : <Tag>下架</Tag>),
    },
    {
      title: '操作',
      key: 'op',
      width: 150,
      render: (_, r) => (
        <Space size={4}>
          <Button
            size="small"
            type="link"
            disabled={!isStaff}
            onClick={() => {
              setEditProduct({ ...r, isNew: false })
              prodForm.setFieldsValue({
                name: r.name,
                credits: r.credits,
                price_yuan: r.price_cents ? Number(r.price_cents) / 100 : null,
                note: r.note,
                active: r.active,
                sort: r.sort,
              })
            }}
          >
            改价
          </Button>
          <Popconfirm
            title="删除这个算力套餐？"
            description="已生成的订单不受影响；删除后客户端不再显示该套餐。"
            okText="删除"
            okButtonProps={{ danger: true }}
            cancelText="取消"
            onConfirm={() => deleteProduct(r)}
            disabled={!isStaff}
          >
            <Button size="small" type="link" danger disabled={!isStaff}>
              删除
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ]

  const rateColumns = [
    { title: '模型', dataIndex: 'model_name', render: (v) => (v === '*' ? '默认（所有模型）' : v) },
    { title: '极速模式', dataIndex: 'fast_cost', width: 130, render: (v) => `${v} ${unit}/次` },
    { title: '深思模式', dataIndex: 'deep_cost', width: 130, render: (v) => `${v} ${unit}/次` },
    {
      title: '浮动',
      key: 'jitter',
      width: 120,
      render: (_, r) => `±${r.fast_jitter ?? 0} / ±${r.deep_jitter ?? 0}`,
    },
    { title: '备注', dataIndex: 'note', ellipsis: true, render: (v) => v || '—' },
    {
      title: '操作',
      key: 'op',
      width: 150,
      render: (_, r) => (
        <Space size={4}>
          <Button
            size="small"
            type="link"
            disabled={!isStaff}
            onClick={() => {
              setEditRate({ ...r, isNew: false })
              rateForm.setFieldsValue({
                model_name: r.model_name,
                fast_cost: r.fast_cost,
                deep_cost: r.deep_cost,
                fast_jitter: r.fast_jitter,
                deep_jitter: r.deep_jitter,
                note: r.note,
              })
            }}
          >
            修改
          </Button>
          <Popconfirm
            title="删除这条消耗规则？"
            description="默认规则（*）不可删除。"
            okText="删除"
            okButtonProps={{ danger: true }}
            cancelText="取消"
            onConfirm={() => deleteRate(r)}
            disabled={!isStaff || r.model_name === '*'}
          >
            <Button size="small" type="link" danger disabled={!isStaff || r.model_name === '*'}>
              删除
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ]

  const orderColumns = [
    { title: '订单号', dataIndex: 'order_no', width: 200, render: (v) => <Text code>{v}</Text> },
    { title: '商品', dataIndex: 'product_name', ellipsis: true },
    {
      title: '类型',
      dataIndex: 'product_type',
      width: 100,
      render: (v) => <Tag>{v || '—'}</Tag>,
    },
    { title: '金额', dataIndex: 'amount', width: 100, render: (v) => `¥ ${v}` },
    {
      title: '状态',
      dataIndex: 'status',
      width: 100,
      render: (v) =>
        v === 'paid' ? <Tag color="green">已支付</Tag> : v === 'closed' ? <Tag>已关闭</Tag> : <Tag color="orange">待支付</Tag>,
    },
    {
      title: '下单时间',
      dataIndex: 'created_at',
      width: 150,
      render: (v) => (v ? dayjs(v).format('MM-DD HH:mm') : '—'),
    },
  ]

  return (
    <div>
      <StaffHeader isAuthor={role === 'author'} title="算力与订单" subtitle="平台统一计费单位、套餐价格、订单与联系方式" />
      <div style={{ padding: 24 }}>
        {error && <Alert type="error" showIcon style={{ marginBottom: 16 }} message="读取失败" description={error} />}
        {role !== null && !isStaff && (
          <Alert
            type="info"
            showIcon
            style={{ marginBottom: 16 }}
            message="算力与订单只有作者与管理员能访问"
          />
        )}

        <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
          <Col xs={24} sm={8}>
            <Card size="small">
              <Statistic title="兑换比例" value={ratio || 0} suffix={`${unit} / 元`} prefix={<WalletOutlined />} />
            </Card>
          </Col>
          <Col xs={24} sm={8}>
            <Card size="small">
              <Statistic title="在售套餐" value={products.filter((p) => p.active).length} suffix={`/ ${products.length} 个`} prefix={<ShoppingOutlined />} />
            </Card>
          </Col>
          <Col xs={24} sm={8}>
            <Card size="small">
              <Statistic
                title="已支付订单"
                value={paidOrders.length}
                suffix={`/ ${orders.length} 笔`}
                prefix={<ThunderboltOutlined />}
                valueStyle={{ color: '#2e7d32' }}
              />
            </Card>
          </Col>
        </Row>

        <Card
          title="计费规则与下单弹窗"
          style={{ marginBottom: 16 }}
          extra={
            <Space>
              <Button icon={<ReloadOutlined />} onClick={load} loading={loading}>
                刷新
              </Button>
              <Button
                type="primary"
                icon={<SaveOutlined />}
                disabled={!isStaff}
                onClick={() => {
                  cfgForm.setFieldsValue({
                    credits_per_yuan: ratio,
                    unit_name: unit,
                    popup_title: cfg?.popup_title,
                    popup_note: cfg?.popup_note,
                    wechat_id: cfg?.wechat_id,
                    qr_image_url: cfg?.qr_image_url,
                  })
                  setEditCfg(true)
                }}
              >
                修改配置
              </Button>
            </Space>
          }
        >
          <Descriptions size="small" column={2} bordered>
            <Descriptions.Item label="计费单位">{unit}</Descriptions.Item>
            <Descriptions.Item label="兑换比例">{ratio ? `1 元 = ${ratio} ${unit}` : '未设置'}</Descriptions.Item>
            <Descriptions.Item label="下单后标题" span={2}>
              {cfg?.popup_title || '—'}
            </Descriptions.Item>
            <Descriptions.Item label="下单后说明" span={2}>
              {cfg?.popup_note || '—'}
            </Descriptions.Item>
            <Descriptions.Item label="微信号">{cfg?.wechat_id || '未填'}</Descriptions.Item>
            <Descriptions.Item label="二维码图片">{cfg?.qr_image_url ? '已配置' : '未配置'}</Descriptions.Item>
          </Descriptions>
          {cfg?.qr_image_url ? (
            <div style={{ marginTop: 12 }}>
              <Paragraph type="secondary" style={{ marginBottom: 6 }}>
                下单弹窗里会显示这张图：
              </Paragraph>
              <img
                src={cfg.qr_image_url}
                alt="联系方式二维码"
                style={{ width: 140, border: '1px solid #eee', borderRadius: 6, padding: 4 }}
              />
            </div>
          ) : (
            <Paragraph type="secondary" style={{ marginTop: 12, marginBottom: 0 }}>
              还没配二维码。填一个图片直链（或上传到图床），付款下单后客户端就会弹出来。
            </Paragraph>
          )}
        </Card>

        <Card
          title="算力套餐（价格）"
          style={{ marginBottom: 16 }}
          extra={
            <Space>
              <Text type="secondary">合计上架 {totalCredits.toLocaleString()} {unit}</Text>
              <Button
                size="small"
                type="primary"
                icon={<PlusOutlined />}
                disabled={!isStaff}
                onClick={() => {
                  setEditProduct({ isNew: true })
                  prodForm.setFieldsValue({
                    name: '',
                    credits: 5000,
                    price_yuan: null,
                    note: '',
                    active: true,
                    sort: 100,
                  })
                }}
              >
                新增算力包
              </Button>
            </Space>
          }
        >
          <Table rowKey="id" size="small" columns={productColumns} dataSource={products} pagination={false} loading={loading} scroll={{ x: 1000 }} />
        </Card>

        <Card
          title="每个模型每次消耗"
          style={{ marginBottom: 16 }}
          extra={
            <Button
              size="small"
              type="primary"
              icon={<PlusOutlined />}
              disabled={!isStaff}
              onClick={() => {
                setEditRate({ isNew: true })
                rateForm.setFieldsValue({
                  model_name: '',
                  fast_cost: 50,
                  deep_cost: 60,
                  fast_jitter: 2,
                  deep_jitter: 2,
                  note: '',
                })
              }}
            >
              新增消耗规则
            </Button>
          }
        >
          <Table rowKey="model_name" size="small" columns={rateColumns} dataSource={rates} pagination={false} loading={loading} />
        </Card>

        <Card
          title="附加动作扣费"
          style={{ marginBottom: 16 }}
          extra={
            <Button
              size="small"
              type="primary"
              icon={<SaveOutlined />}
              disabled={!isStaff}
              onClick={() => {
                actionForm.setFieldsValue({
                  agent_update: actionCosts.agent_update ?? 4000,
                  settings_ai_chat: actionCosts.settings_ai_chat ?? 1,
                  memory_learn: actionCosts.memory_learn ?? 1,
                })
                setEditAction(true)
              }}
            >
              修改扣费
            </Button>
          }
        >
          <Paragraph type="secondary" style={{ marginBottom: 8 }}>
            这些金额会随心跳下发到所有客户端。调整一次智能体按「智能体调整」扣一次，默认 4000。
          </Paragraph>
          <Descriptions size="small" column={3} bordered>
            <Descriptions.Item label="智能体调整">{actionCosts.agent_update ?? '—'} {unit}/次</Descriptions.Item>
            <Descriptions.Item label="设置页AI对话">{actionCosts.settings_ai_chat ?? '—'} {unit}/次</Descriptions.Item>
            <Descriptions.Item label="记忆沉淀经验">{actionCosts.memory_learn ?? '—'} {unit}/次</Descriptions.Item>
          </Descriptions>
        </Card>

        <Card
          title="版本管控（强制升级）"
          style={{ marginBottom: 16 }}
          extra={
            <Space>
              <Tag color={versionGate.enabled ? 'red' : 'default'}>
                {versionGate.enabled ? '已开启' : '已关闭'}
              </Tag>
              {isAuthor ? (
                <Space>
                  {versionGate.enabled ? (
                    <Button size="small" icon={<SaveOutlined />} loading={saving} onClick={() => void saveVersionGate(true)}>
                      保存配置
                    </Button>
                  ) : null}
                  <Button
                    size="small"
                    danger={versionGate.enabled}
                    type={versionGate.enabled ? 'default' : 'primary'}
                    loading={saving}
                    onClick={() => void saveVersionGate(!versionGate.enabled)}
                  >
                    {versionGate.enabled ? '一键关闭（撤销）' : '开启版本管控'}
                  </Button>
                </Space>
              ) : null}
            </Space>
          }
        >
          <Alert
            type="warning"
            showIcon
            style={{ marginBottom: 12 }}
            message="开启后，低于「最低版本」的客户端将无法使用程序，只能看到更新提示。务必先确认最低版本与更新地址无误再开启。"
          />
          <Space direction="vertical" style={{ width: '100%' }} size={12}>
            <div>
              <Text type="secondary">最低版本</Text>
              <div>
                {isAuthor ? (
                  <Input
                    style={{ maxWidth: 220 }}
                    value={versionGate.min_version}
                    placeholder="1.0.7"
                    onChange={(e) => setVersionGate((v) => ({ ...v, min_version: e.target.value }))}
                  />
                ) : (
                  <Text code>{versionGate.min_version}</Text>
                )}
              </div>
            </div>
            <div>
              <Text type="secondary">更新下载地址（留空则只显示联系客服）</Text>
              <div>
                {isAuthor ? (
                  <Input
                    style={{ maxWidth: 480 }}
                    value={versionGate.update_url}
                    placeholder="https://…/最新版安装包.exe"
                    onChange={(e) => setVersionGate((v) => ({ ...v, update_url: e.target.value }))}
                  />
                ) : (
                  <Text code>{versionGate.update_url || '未设置'}</Text>
                )}
              </div>
            </div>
            <div>
              <Text type="secondary">更新说明（展示给旧版用户）</Text>
              <div>
                {isAuthor ? (
                  <Input.TextArea
                    rows={2}
                    style={{ maxWidth: 480 }}
                    value={versionGate.update_notice}
                    placeholder="请卸载旧版后安装最新版，账号和算力不会丢失。"
                    onChange={(e) => setVersionGate((v) => ({ ...v, update_notice: e.target.value }))}
                  />
                ) : (
                  <Paragraph type="secondary">{versionGate.update_notice || '未设置'}</Paragraph>
                )}
              </div>
            </div>
          </Space>
          {!isAuthor ? <Paragraph type="secondary" style={{ marginTop: 12, marginBottom: 0 }}>仅作者可修改版本管控；管理员可查看。</Paragraph> : null}
        </Card>

        <Card title="最近订单">{usage && <Text type="secondary">平台 7 天用量已统计</Text>}
          <Table rowKey="id" size="small" columns={orderColumns} dataSource={orders} pagination={{ pageSize: 10 }} loading={loading} scroll={{ x: 900 }} />
        </Card>

        {/* 配置弹窗 */}
        <Modal
          open={editCfg}
          title="修改计费规则与下单弹窗"
          onCancel={() => setEditCfg(false)}
          onOk={saveCfg}
          confirmLoading={saving}
          okText="保存"
          cancelText="取消"
          width={620}
          forceRender
        >
          <Form form={cfgForm} layout="vertical" style={{ marginTop: 12 }}>
            <Space size={16} style={{ display: 'flex' }}>
              <Form.Item name="unit_name" label="计费单位名称" style={{ flex: 1 }}>
                <Input placeholder="算力" />
              </Form.Item>
              <Form.Item
                name="credits_per_yuan"
                label="1 元换多少（兑换比例）"
                rules={[{ required: true, message: '请填比例' }]}
                style={{ flex: 1 }}
              >
                <InputNumber min={1} step={100} style={{ width: '100%' }} />
              </Form.Item>
            </Space>
            <Form.Item name="popup_title" label="下单后弹窗标题">
              <Input placeholder="下单成功，请联系作者开通" />
            </Form.Item>
            <Form.Item name="popup_note" label="下单后弹窗说明">
              <Input.TextArea rows={3} placeholder="添加微信后把订单号发过来…" />
            </Form.Item>
            <Space size={16} style={{ display: 'flex' }}>
              <Form.Item name="wechat_id" label="微信号" style={{ flex: 1 }}>
                <Input placeholder="lwl555" />
              </Form.Item>
              <Form.Item name="qr_image_url" label="二维码图片直链" style={{ flex: 2 }}>
                <Input placeholder="上传后自动填入，也可直接粘贴图片地址" />
              </Form.Item>
              <Form.Item label="上传二维码图片" style={{ flex: 1 }}>
                <Upload
                  accept="image/*"
                  showUploadList={false}
                  beforeUpload={(file) => {
                    void uploadQr(file)
                    return false
                  }}
                >
                  <Button icon={<UploadOutlined />} loading={uploadingQr}>
                    选择图片上传
                  </Button>
                </Upload>
              </Form.Item>
            </Space>
          </Form>
        </Modal>

        {/* 套餐改价 */}
        <Modal
          open={!!editProduct}
          title={editProduct?.isNew ? '新增算力套餐' : `改价 · ${editProduct?.name || ''}`}
          onCancel={() => setEditProduct(null)}
          onOk={saveProduct}
          confirmLoading={saving}
          okText="保存"
          cancelText="取消"
          forceRender
        >
          <Form form={prodForm} layout="vertical" style={{ marginTop: 12 }}>
            <Form.Item name="name" label="套餐名" rules={[{ required: true, message: '请填名称' }]}>
              <Input />
            </Form.Item>
            <Space size={16} style={{ display: 'flex' }}>
              <Form.Item name="credits" label={`${unit}数`} rules={[{ required: true, message: '请填数量' }]} style={{ flex: 1 }}>
                <InputNumber min={1} step={1000} style={{ width: '100%' }} />
              </Form.Item>
              <Form.Item name="price_yuan" label="售价（元）" rules={[{ required: true, message: '请填售价' }]} style={{ flex: 1 }}>
                <InputNumber min={0} step={1} precision={2} style={{ width: '100%' }} />
              </Form.Item>
              <Form.Item name="sort" label="排序" style={{ width: 100 }}>
                <InputNumber min={0} style={{ width: '100%' }} />
              </Form.Item>
            </Space>
            <Form.Item name="note" label="说明">
              <Input />
            </Form.Item>
            <Form.Item name="active" label="是否在售">
              <Select options={[{ value: true, label: '在售' }, { value: false, label: '下架' }]} />
            </Form.Item>
          </Form>
        </Modal>

        {/* 每次消耗 */}
        <Modal
          open={!!editRate}
          title={editRate?.isNew ? '新增消耗规则' : `修改消耗 · ${editRate?.model_name === '*' ? '默认' : editRate?.model_name || ''}`}
          onCancel={() => setEditRate(null)}
          onOk={saveRate}
          confirmLoading={saving}
          okText="保存"
          cancelText="取消"
          forceRender
        >
          <Form form={rateForm} layout="vertical" style={{ marginTop: 12 }}>
            <Form.Item name="model_name" label="模型（* 表示默认）" rules={[{ required: true, message: '请填模型名' }]}>
              <Input placeholder="* 或 glm-5.3-flash" disabled={!!editRate && !editRate.isNew} />
            </Form.Item>
            <Space size={16} style={{ display: 'flex' }}>
              <Form.Item name="fast_cost" label={`极速模式（${unit}/次）`} rules={[{ required: true, message: '请填' }]} style={{ flex: 1 }}>
                <InputNumber min={0} style={{ width: '100%' }} />
              </Form.Item>
              <Form.Item name="deep_cost" label={`深思模式（${unit}/次）`} rules={[{ required: true, message: '请填' }]} style={{ flex: 1 }}>
                <InputNumber min={0} style={{ width: '100%' }} />
              </Form.Item>
            </Space>
            <Space size={16} style={{ display: 'flex' }}>
              <Form.Item name="fast_jitter" label="极速浮动（0~1000）" style={{ flex: 1 }}>
                <InputNumber min={0} max={1000} style={{ width: '100%' }} />
              </Form.Item>
              <Form.Item name="deep_jitter" label="深思浮动（0~1000）" style={{ flex: 1 }}>
                <InputNumber min={0} max={1000} style={{ width: '100%' }} />
              </Form.Item>
            </Space>
            <Form.Item name="note" label="备注">
              <Input />
            </Form.Item>
          </Form>
        </Modal>

        <Modal
          open={editAction}
          title="修改附加动作扣费"
          onCancel={() => setEditAction(false)}
          onOk={saveActionCosts}
          confirmLoading={saving}
          okText="保存"
          cancelText="取消"
          width={560}
          forceRender
        >
          <Paragraph type="secondary" style={{ marginTop: 12 }}>
            保存后客户端下一次心跳就会收到新金额；不需要重装程序。
          </Paragraph>
          <Form form={actionForm} layout="vertical">
            <Form.Item name="agent_update" label={`调整一次智能体（${unit}/次）`}>
              <InputNumber min={0} max={100000} style={{ width: '100%' }} />
            </Form.Item>
            <Form.Item name="settings_ai_chat" label={`设置页AI对话（${unit}/次）`}>
              <InputNumber min={0} max={100000} style={{ width: '100%' }} />
            </Form.Item>
            <Form.Item name="memory_learn" label={`记忆沉淀经验（${unit}/次）`}>
              <InputNumber min={0} max={100000} style={{ width: '100%' }} />
            </Form.Item>
          </Form>
        </Modal>
      </div>
    </div>
  )
}

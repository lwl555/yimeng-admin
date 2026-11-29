import React, { useEffect, useMemo, useState } from 'react'
import {
  Alert,
  Button,
  Card,
  Col,
  DatePicker,
  Empty,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Row,
  Space,
  Statistic,
  Switch,
  Table,
  Tabs,
  Tag,
  Tooltip,
  Typography,
  App as AntApp,
} from 'antd'
import {
  ThunderboltOutlined,
  PlusOutlined,
  GiftOutlined,
  CopyOutlined,
  ReloadOutlined,
  EditOutlined,
  DeleteOutlined,
  SafetyCertificateOutlined,
  CalendarOutlined,
} from '@ant-design/icons'
import dayjs from 'dayjs'
import { supabase } from '../lib/supabase'
import { userAdmin } from '../lib/adminApi'

const { Text, Paragraph } = Typography

const fmtDate = (v) => (v ? dayjs(v).format('YYYY-MM-DD') : '—')
const isPast = (v) => (v ? dayjs(v).isBefore(dayjs(), 'day') : false)
const daysLeft = (v) => (v ? dayjs(v).startOf('day').diff(dayjs().startOf('day'), 'day') : null)

const ROLE_LABEL = { author: '作者', admin: '管理员', user: '普通用户' }
const ROLE_COLOR = { author: 'gold', admin: 'blue', user: 'default' }

export default function ComputePanel({ isAuthor = false }) {
  const { message } = AntApp.useApp()
  const [me, setMe] = useState(null)
  const [uid, setUid] = useState(null)
  const [users, setUsers] = useState([])
  const [codes, setCodes] = useState([])
  const [products, setProducts] = useState([])
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState('members')

  // 调整额度
  const [adjust, setAdjust] = useState({ open: false, row: null, amount: 1000, note: '' })
  // 生成兑换码
  const [codeForm, setCodeForm] = useState({ credits: 5000, count: 1, note: '' })
  const [madeCodes, setMadeCodes] = useState([])
  // 在售算力编辑
  const [prod, setProd] = useState({ open: false, row: null })
  const [prodForm] = Form.useForm()
  // 作者改在保
  const [support, setSupport] = useState({ open: false, row: null })
  const [supportForm] = Form.useForm()

  // 弹窗打开后再灌值，避免 Form 还没挂载导致 setFieldsValue 丢失
  useEffect(() => {
    if (!prod.open) return
    prodForm.setFieldsValue(
      prod.row
        ? {
            ...prod.row,
            price_yuan: prod.row.price_cents ? prod.row.price_cents / 100 : null,
          }
        : { name: '', credits: 5000, price_yuan: null, note: '', sort: 10, active: true }
    )
  }, [prod.open, prod.row, prodForm])

  useEffect(() => {
    if (!support.open) return
    supportForm.setFieldsValue({
      support: support.row?.support_until ? dayjs(support.row.support_until) : null,
      server: support.row?.server_until ? dayjs(support.row.server_until) : null,
    })
  }, [support.open, support.row, supportForm])

  const loadMe = async () => {
    try {
      const { data: auth } = await supabase.auth.getUser()
      setUid(auth?.user?.id || null)
      const { data, error } = await supabase.rpc('ym_my_compute')
      if (error) throw error
      const row = Array.isArray(data) ? data[0] : data
      setMe(row || null)
    } catch {
      /* 读不到不影响列表 */
    }
  }

  const loadUsers = async () => {
    try {
      const res = await userAdmin('list', { limit: 200 })
      setUsers(res.users || [])
    } catch (e) {
      message.error('加载账号失败：' + (e?.message || e))
    }
  }

  const loadCodes = async () => {
    try {
      const { data } = await supabase
        .from('ym_redeem_codes')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(100)
      setCodes(data || [])
    } catch {
      setCodes([])
    }
  }

  const loadProducts = async () => {
    try {
      const { data } = await supabase
        .from('ym_compute_products')
        .select('*')
        .order('sort', { ascending: true })
        .order('credits', { ascending: true })
      setProducts(data || [])
    } catch {
      setProducts([])
    }
  }

  const load = async () => {
    setLoading(true)
    await Promise.all([loadMe(), loadUsers(), loadCodes(), loadProducts()])
    setLoading(false)
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const admins = useMemo(() => users.filter((u) => u.role === 'admin'), [users])
  const pendingCodes = useMemo(() => codes.filter((c) => !c.used_by), [codes])
  const totalBalance = useMemo(
    () => users.reduce((s, u) => s + Number(u.compute_balance || 0), 0),
    [users]
  )

  const submitAdjust = async () => {
    if (!adjust.row) return
    const amount = Number(adjust.amount)
    if (!amount) return message.warning('数量不能为 0')
    try {
      const { data, error } = await supabase.rpc('ym_compute_grant', {
        p_user: adjust.row.id,
        p_credits: amount,
        p_note: adjust.note || null,
      })
      if (error) throw error
      const row = Array.isArray(data) ? data[0] : data
      if (!row?.ok) return message.error(row?.message || '调整失败')
      message.success(`已${amount > 0 ? '增加' : '扣减'} ${Math.abs(amount)} 算力，当前 ${row.balance}`)
      setAdjust({ open: false, row: null, amount: 1000, note: '' })
      loadMe()
      loadUsers()
    } catch (e) {
      message.error(e?.message || '调整失败')
    }
  }

  const makeCodes = async () => {
    if (!codeForm.credits) return message.warning('先填算力数量')
    try {
      const { data, error } = await supabase.rpc('ym_make_redeem_codes', {
        p_credits: Number(codeForm.credits),
        p_count: Number(codeForm.count) || 1,
        p_note: codeForm.note || null,
      })
      if (error) throw error
      const list = (data || []).map((r) => r.code)
      setMadeCodes(list)
      message.success(`已生成 ${list.length} 个兑换码`)
      loadCodes()
    } catch (e) {
      message.error(e?.message || '生成失败')
    }
  }

  const copyCodes = async () => {
    try {
      await navigator.clipboard.writeText(madeCodes.join('\n'))
      message.success('已复制')
    } catch {
      message.warning('浏览器不允许自动复制，请手动选中')
    }
  }

  const removeProduct = async (row) => {
    const { error } = await supabase.from('ym_compute_products').delete().eq('id', row.id)
    if (error) return message.error('删除失败：' + error.message)
    message.success('已删除')
    loadProducts()
  }

  const toggleProduct = async (row, active) => {
    const { error } = await supabase.from('ym_compute_products').update({ active }).eq('id', row.id)
    if (error) return message.error('保存失败：' + error.message)
    loadProducts()
  }

  const openProduct = (row) => {
    setProd({ open: true, row })
  }

  const saveProduct = async () => {
    const v = await prodForm.validateFields()
    const payload = {
      name: String(v.name || '').trim(),
      credits: Number(v.credits),
      price_cents: v.price_yuan ? Math.round(Number(v.price_yuan) * 100) : null,
      note: v.note || null,
      sort: Number(v.sort) || 0,
      active: v.active !== false,
      updated_by: (await supabase.auth.getUser()).data?.user?.id || null,
      updated_at: new Date().toISOString(),
    }
    if (!payload.name || !payload.credits) return message.warning('名称和算力数量要填')
    let error = null
    if (prod.row) {
      ;({ error } = await supabase.from('ym_compute_products').update(payload).eq('id', prod.row.id))
    } else {
      const uid = (await supabase.auth.getUser()).data?.user?.id || null
      ;({ error } = await supabase
        .from('ym_compute_products')
        .insert({ ...payload, owner_id: isAuthor ? null : uid }))
    }
    if (error) return message.error('保存失败：' + error.message)
    message.success('已保存')
    setProd({ open: false, row: null })
    loadProducts()
  }

  const saveSupport = async () => {
    const v = supportForm.getFieldsValue()
    try {
      const { data, error } = await supabase.rpc('ym_set_support', {
        p_user: support.row.id,
        p_support_until: v.support ? v.support.toISOString() : null,
        p_server_until: v.server ? v.server.toISOString() : null,
      })
      if (error) throw error
      const row = Array.isArray(data) ? data[0] : data
      if (!row?.ok) return message.error(row?.message || '保存失败')
      message.success('已保存')
      setSupport({ open: false, row: null })
      loadUsers()
    } catch (e) {
      message.error(e?.message || '保存失败')
    }
  }

  const renew = async (row) => {
    try {
      const res = await userAdmin('renew_plan', { user_id: row.id, days: 30 })
      message.success(res.message || '已续费 30 天')
      loadUsers()
      loadMe()
    } catch (e) {
      message.error(e?.message || '续费失败')
    }
  }

  const memberColumns = [
    {
      title: '账号',
      dataIndex: 'account',
      render: (v, row) => (
        <Space direction="vertical" size={0}>
          <Text strong>{row.nickname || v || '—'}</Text>
          {v && v !== row.nickname && (
            <Text type="secondary" style={{ fontSize: 12 }}>
              {v}
            </Text>
          )}
        </Space>
      ),
    },
    {
      title: '角色',
      dataIndex: 'role',
      width: 90,
      render: (v) => <Tag color={ROLE_COLOR[v] || 'default'}>{ROLE_LABEL[v] || v}</Tag>,
    },
    {
      title: '算力余额',
      dataIndex: 'compute_balance',
      width: 110,
      render: (v) => <Text strong>{Number(v || 0).toLocaleString()}</Text>,
    },
    {
      title: '已用',
      dataIndex: 'compute_used',
      width: 100,
      render: (v) => <Text type="secondary">{Number(v || 0).toLocaleString()}</Text>,
    },
    {
      title: '服务器到期',
      dataIndex: 'plan_expire_at',
      width: 120,
      render: (v) => {
        const d = daysLeft(v)
        return (
          <Text type={d !== null && d <= 7 ? 'danger' : undefined}>
            {fmtDate(v)}
            {d !== null && d <= 7 ? `（${d <= 0 ? '已到期' : `剩 ${d} 天`}）` : ''}
          </Text>
        )
      },
    },
    {
      title: '在保',
      dataIndex: 'support_until',
      width: 120,
      render: (v) =>
        v ? (
          <Text type={isPast(v) ? 'danger' : undefined}>{fmtDate(v)}</Text>
        ) : (
          <Text type="secondary">—</Text>
        ),
    },
    {
      title: '操作',
      width: 120,
      fixed: 'right',
      render: (_, row) =>
        row.role === 'author' ? (
          <Text type="secondary">不受限</Text>
        ) : (
          <Button
            size="small"
            type="primary"
            ghost
            icon={<ThunderboltOutlined />}
            onClick={() => setAdjust({ open: true, row, amount: 1000, note: '' })}
          >
            调额度
          </Button>
        ),
    },
  ]

  const codeColumns = [
    { title: '兑换码', dataIndex: 'code', render: (v) => <Text code>{v}</Text> },
    {
      title: '算力',
      dataIndex: 'credits',
      width: 100,
      render: (v) => Number(v || 0).toLocaleString(),
    },
    {
      title: '状态',
      dataIndex: 'used_by',
      width: 100,
      render: (v, row) =>
        v ? (
          <Tooltip title={`使用时间：${row.used_at ? dayjs(row.used_at).format('MM-DD HH:mm') : '-'}`}>
            <Tag>已使用</Tag>
          </Tooltip>
        ) : (
          <Tag color="green">未使用</Tag>
        ),
    },
    { title: '备注', dataIndex: 'note', ellipsis: true, render: (v) => v || '-' },
    {
      title: '生成时间',
      dataIndex: 'created_at',
      width: 150,
      render: (v) => (v ? dayjs(v).format('MM-DD HH:mm') : '-'),
    },
  ]

  const productColumns = [
    { title: '名称', dataIndex: 'name' },
    {
      title: '算力',
      dataIndex: 'credits',
      width: 110,
      render: (v) => Number(v || 0).toLocaleString(),
    },
    {
      title: '内部价',
      dataIndex: 'price_cents',
      width: 100,
      render: (v) => (v ? `¥${(v / 100).toFixed(2)}` : <Text type="secondary">面议</Text>),
    },
    {
      title: '范围',
      dataIndex: 'owner_id',
      width: 90,
      render: (v) => (v ? <Tag>本团队</Tag> : <Tag color="blue">全局</Tag>),
    },
    {
      title: '上架',
      dataIndex: 'active',
      width: 80,
      render: (v, row) => (
        <Switch
          size="small"
          checked={v !== false}
          disabled={!isAuthor && (!row.owner_id || row.owner_id !== uid)}
          onChange={(x) => toggleProduct(row, x)}
        />
      ),
    },
    {
      title: '操作',
      width: 110,
      render: (_, row) => {
        const editable = isAuthor || (row.owner_id && row.owner_id === uid)
        return (
          <Space size={4}>
            <Tooltip title={editable ? '' : '全局套餐只有作者能改'}>
              <Button
                size="small"
                icon={<EditOutlined />}
                disabled={!editable}
                onClick={() => openProduct(row)}
              />
            </Tooltip>
            <Popconfirm title="删掉这个套餐？" okText="删" cancelText="算了" onConfirm={() => removeProduct(row)}>
              <Button size="small" danger icon={<DeleteOutlined />} disabled={!editable} />
            </Popconfirm>
          </Space>
        )
      },
    },
  ]

  const adminColumns = [
    {
      title: '管理员',
      dataIndex: 'account',
      render: (v, row) => (
        <Space direction="vertical" size={0}>
          <Text strong>{row.nickname || v || '—'}</Text>
          {row.account && row.account !== row.nickname && (
            <Text type="secondary" style={{ fontSize: 12 }}>
              {row.account}
            </Text>
          )}
        </Space>
      ),
    },
    {
      title: '服务器到期',
      dataIndex: 'plan_expire_at',
      width: 130,
      render: (v) => {
        const d = daysLeft(v)
        return (
          <Text type={d !== null && d <= 7 ? 'danger' : undefined}>
            {fmtDate(v)}
            {d !== null ? `（${d <= 0 ? '已到期' : `剩 ${d} 天`}）` : ''}
          </Text>
        )
      },
    },
    {
      title: '售后在保',
      dataIndex: 'support_until',
      width: 130,
      render: (v) => <Text type={isPast(v) ? 'danger' : undefined}>{fmtDate(v)}</Text>,
    },
    {
      title: '服务器在保',
      dataIndex: 'server_until',
      width: 130,
      render: (v) => <Text type={isPast(v) ? 'danger' : undefined}>{fmtDate(v)}</Text>,
    },
    {
      title: '操作',
      width: 190,
      render: (_, row) => (
        <Space size={4}>
          <Button
            size="small"
            icon={<CalendarOutlined />}
            onClick={() => setSupport({ open: true, row })}
          >
            设在保
          </Button>
          <Popconfirm title="给这个管理员续费 30 天？" okText="续费" cancelText="算了" onConfirm={() => renew(row)}>
            <Button size="small" type="primary" ghost>
              续费
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ]

  return (
    <div>
      <Row gutter={[12, 12]} style={{ marginBottom: 14 }}>
        <Col xs={12} md={6}>
          <Card size="small">
            <Statistic
              title="我的算力余额"
              value={me?.role === 'author' ? '不限' : me?.balance ?? 0}
              prefix={<ThunderboltOutlined />}
              valueStyle={{ fontSize: 24 }}
            />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card size="small">
            <Statistic title="已用算力" value={me?.used ?? 0} valueStyle={{ fontSize: 24 }} />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card size="small">
            <Statistic
              title="名下账号"
              value={users.filter((u) => u.role !== 'author').length}
              valueStyle={{ fontSize: 24 }}
            />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card size="small">
            <Statistic title="名下算力合计" value={totalBalance} valueStyle={{ fontSize: 24 }} />
          </Card>
        </Col>
      </Row>

      {me?.role === 'admin' && (
        <Alert
          type={isPast(me?.support_until) ? 'error' : 'info'}
          showIcon
          icon={<SafetyCertificateOutlined />}
          style={{ marginBottom: 14 }}
          message={
            <Space wrap split={<span style={{ color: '#d9d9d9' }}>|</span>}>
              <span>
                售后在保至 <b>{fmtDate(me?.support_until)}</b>
              </span>
              <span>
                服务器在保至 <b>{fmtDate(me?.server_until)}</b>
              </span>
              <span>
                服务器费到期 <b>{fmtDate(me?.plan_expire_at)}</b>
              </span>
            </Space>
          }
          description="在保期内由平台负责售后；到期后会显示红色提醒，续费后继续有效。"
        />
      )}

      <Card size="small">
        <Tabs
          activeKey={tab}
          onChange={setTab}
          items={[
            {
              key: 'members',
              label: '成员额度',
              children: (
                <>
                  <Paragraph type="secondary" style={{ fontSize: 12.5 }}>
                    用户付多少，就在这里给多少算力。用完后用户找你，你再调额度或发兑换码。
                    页面只显示算力数量，不显示和金额的换算关系。
                  </Paragraph>
                  <Space style={{ marginBottom: 10 }}>
                    <Button icon={<ReloadOutlined />} onClick={load} loading={loading}>
                      刷新
                    </Button>
                  </Space>
                  <Table
                    rowKey="id"
                    size="small"
                    loading={loading}
                    columns={memberColumns}
                    dataSource={users}
                    pagination={{ pageSize: 12, showSizeChanger: false }}
                    scroll={{ x: 900 }}
                  />
                </>
              ),
            },
            {
              key: 'codes',
              label: `兑换码${pendingCodes.length ? `（${pendingCodes.length}）` : ''}`,
              children: (
                <Row gutter={[14, 14]}>
                  <Col xs={24} lg={9}>
                    <Card size="small" title="生成兑换码">
                      <Space direction="vertical" style={{ width: '100%' }} size={10}>
                        <div>
                          <Text type="secondary" style={{ fontSize: 12 }}>
                            每个码的算力
                          </Text>
                          <InputNumber
                            min={1}
                            max={1000000}
                            style={{ width: '100%' }}
                            value={codeForm.credits}
                            onChange={(v) => setCodeForm((s) => ({ ...s, credits: v }))}
                          />
                        </div>
                        <div>
                          <Text type="secondary" style={{ fontSize: 12 }}>
                            生成几个
                          </Text>
                          <InputNumber
                            min={1}
                            max={200}
                            style={{ width: '100%' }}
                            value={codeForm.count}
                            onChange={(v) => setCodeForm((s) => ({ ...s, count: v }))}
                          />
                        </div>
                        <Input
                          placeholder="备注（选填，比如：张三 12 月补充）"
                          value={codeForm.note}
                          onChange={(e) => setCodeForm((s) => ({ ...s, note: e.target.value }))}
                        />
                        <Button type="primary" block icon={<GiftOutlined />} onClick={makeCodes}>
                          生成
                        </Button>
                      </Space>
                    </Card>
                  </Col>
                  <Col xs={24} lg={15}>
                    <Card
                      size="small"
                      title="刚生成的码"
                      extra={
                        madeCodes.length > 0 && (
                          <Button size="small" icon={<CopyOutlined />} onClick={copyCodes}>
                            复制全部
                          </Button>
                        )
                      }
                    >
                      {madeCodes.length === 0 ? (
                        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="还没有生成" />
                      ) : (
                        <Space direction="vertical" style={{ width: '100%' }} size={6}>
                          {madeCodes.map((c) => (
                            <Text key={c} code copyable style={{ fontSize: 14 }}>
                              {c}
                            </Text>
                          ))}
                        </Space>
                      )}
                    </Card>
                  </Col>
                  <Col span={24}>
                    <Table
                      rowKey="id"
                      size="small"
                      columns={codeColumns}
                      dataSource={codes}
                      pagination={{ pageSize: 8, showSizeChanger: false }}
                      scroll={{ x: 700 }}
                      title={() => <Text strong>最近生成的兑换码</Text>}
                    />
                  </Col>
                </Row>
              ),
            },
            {
              key: 'products',
              label: '在售算力',
              children: (
                <>
                  <Alert
                    type="info"
                    showIcon
                    style={{ marginBottom: 12 }}
                    message="用户端只显示名称和算力，不显示金额"
                    description="内部价只给后台看，用来对账；对外不解释「多少钱等于多少算力」。"
                  />
                  <Space style={{ marginBottom: 10 }}>
                    <Button type="primary" icon={<PlusOutlined />} onClick={() => openProduct(null)}>
                      新增套餐
                    </Button>
                    <Button icon={<ReloadOutlined />} onClick={loadProducts}>
                      刷新
                    </Button>
                  </Space>
                  <Table
                    rowKey="id"
                    size="small"
                    columns={productColumns}
                    dataSource={products}
                    pagination={false}
                    scroll={{ x: 700 }}
                  />
                </>
              ),
            },
            ...(isAuthor
              ? [
                  {
                    key: 'admins',
                    label: '管理员与在保',
                    children: (
                      <>
                        <Alert
                          type="warning"
                          showIcon
                          style={{ marginBottom: 12 }}
                          message="只有作者能改这里"
                          description="管理员（客户）默认送 2 个月售后与服务器在保，到期后他后台会红色警告。"
                        />
                        <Table
                          rowKey="id"
                          size="small"
                          columns={adminColumns}
                          dataSource={admins}
                          pagination={false}
                          scroll={{ x: 780 }}
                        />
                      </>
                    ),
                  },
                ]
              : []),
          ]}
        />
      </Card>

      {/* 调额度 */}
      <Modal
        open={adjust.open}
        title={`调整算力 · ${adjust.row?.nickname || adjust.row?.email || ''}`}
        onCancel={() => setAdjust({ open: false, row: null, amount: 1000, note: '' })}
        onOk={submitAdjust}
        okText="确认调整"
        cancelText="取消"
      >
        <Space direction="vertical" style={{ width: '100%' }} size={12}>
          <Alert
            type="info"
            showIcon
            message={`当前余额：${Number(adjust.row?.compute_balance || 0).toLocaleString()}`}
          />
          <div>
            <Text type="secondary" style={{ fontSize: 12 }}>
              调整数量（正数增加，负数扣减）
            </Text>
            <InputNumber
              style={{ width: '100%' }}
              value={adjust.amount}
              onChange={(v) => setAdjust((s) => ({ ...s, amount: v }))}
            />
          </div>
          <Space wrap>
            {[1000, 3000, 5000, 10000].map((n) => (
              <Button key={n} size="small" onClick={() => setAdjust((s) => ({ ...s, amount: n }))}>
                +{n}
              </Button>
            ))}
            <Button size="small" danger onClick={() => setAdjust((s) => ({ ...s, amount: -1000 }))}>
              -1000
            </Button>
          </Space>
          <Input
            placeholder="备注（选填）"
            value={adjust.note}
            onChange={(e) => setAdjust((s) => ({ ...s, note: e.target.value }))}
          />
        </Space>
      </Modal>

      {/* 在售算力编辑 */}
      <Modal
        open={prod.open}
        title={prod.row ? '编辑套餐' : '新增套餐'}
        onCancel={() => setProd({ open: false, row: null })}
        onOk={saveProduct}
        okText="保存"
        cancelText="取消"
        destroyOnClose
      >
        <Form form={prodForm} layout="vertical" preserve={false}>
          <Form.Item name="name" label="名称" rules={[{ required: true, message: '填个名字' }]}>
            <Input placeholder="例如：标准包" />
          </Form.Item>
          <Form.Item name="credits" label="算力数量" rules={[{ required: true, message: '填算力数量' }]}>
            <InputNumber min={1} max={1000000} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="price_yuan" label="内部价（元，仅后台可见）">
            <InputNumber min={0} precision={2} style={{ width: '100%' }} placeholder="不填就是面议" />
          </Form.Item>
          <Form.Item name="note" label="说明">
            <Input placeholder="给用户看的一句话，选填" />
          </Form.Item>
          <Form.Item name="sort" label="排序（越小越前）">
            <InputNumber min={0} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="active" label="上架" valuePropName="checked">
            <Switch />
          </Form.Item>
        </Form>
      </Modal>

      {/* 作者设定在保 */}
      <Modal
        open={support.open}
        title={`在保时间 · ${support.row?.email || ''}`}
        onCancel={() => setSupport({ open: false, row: null })}
        onOk={saveSupport}
        okText="保存"
        cancelText="取消"
        destroyOnClose
      >
        <Form form={supportForm} layout="vertical" preserve={false}>
          <Form.Item name="support" label="售后在保至">
            <DatePicker style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="server" label="服务器在保至">
            <DatePicker style={{ width: '100%' }} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}

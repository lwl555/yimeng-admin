import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Alert,
  App,
  Button,
  Card,
  Col,
  Form,
  Input,
  Modal,
  Popconfirm,
  Row,
  Space,
  Statistic,
  Switch,
  Table,
  Tabs,
  Tag,
  Typography,
} from 'antd'
import {
  CrownOutlined,
  FireOutlined,
  DeleteOutlined,
  LogoutOutlined,
  PlusOutlined,
  ReloadOutlined,
  SafetyCertificateOutlined,
  ShoppingCartOutlined,
  TeamOutlined,
  ThunderboltOutlined,
  DesktopOutlined,
  ApiOutlined,
  WalletOutlined,
  BarChartOutlined,
} from '@ant-design/icons'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { signOutEverywhere } from '../lib/signOut'
import { AUTHOR_EMAIL, isAuthorAccount, normalizeEmail } from '../lib/roles'
import { resolveStaffRole } from './AuthorLogin'
import ModelServicePanel from '../components/ModelServicePanel'
import TeamPanel from '../components/TeamPanel'
import DevicePanel from '../components/DevicePanel'
import AnnouncementPanel from '../components/AnnouncementPanel'
import TutorialPanel from '../components/TutorialPanel'
import RenewalNotice from '../components/RenewalNotice'
import SupportBar from '../components/SupportBar'
import ComputePanel from '../components/ComputePanel'
import ActivityPanel from '../components/ActivityPanel'
import PricingPanel from '../components/PricingPanel'
import HelpPanel from '../components/HelpPanel'
import AccountBadge from '../components/AccountBadge'

const { Text, Title } = Typography

function formatTime(value) {
  if (!value) return '-'
  try {
    return new Date(value).toLocaleString('zh-CN', { hour12: false })
  } catch {
    return value
  }
}

// 2026-12-06：今日 0 点（浏览器本地时区）
function startOfTodayISO() {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  return d.toISOString()
}

function shortId(value) {
  return value ? `${String(value).slice(0, 8)}…` : '-'
}

export default function AuthorDashboard() {
  const { message } = App.useApp()
  const navigate = useNavigate()
  const [authorEmail, setAuthorEmail] = useState('')
  const [loading, setLoading] = useState(true)
  const [schemaMissing, setSchemaMissing] = useState(false)
  const [customers, setCustomers] = useState([])
  const [profiles, setProfiles] = useState([])
  const [tasks, setTasks] = useState([])
  const [orders, setOrders] = useState([])
  const [audit, setAudit] = useState([])
  const [counts, setCounts] = useState({ tasks: 0, orders: 0 })
  const [addOpen, setAddOpen] = useState(false)
  const [addSaving, setAddSaving] = useState(false)
  const [addForm] = Form.useForm()
  const [myRole, setMyRole] = useState('user')
  // 2026-12-06：今日总消耗算力（null=未读到，不用 0 冒充）
  const [todayCompute, setTodayCompute] = useState(null)
  const [todayComputeCalls, setTodayComputeCalls] = useState(0)

  // 角色与登录校验统一走服务端判断：作者看全部标签，管理员只看团队/设备/公告/模型
  const isAuthor = myRole === 'author'

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [customerRes, profileRes, taskRes, orderRes, auditRes, taskCountRes, orderCountRes, computeRes] =
        await Promise.all([
          supabase.from('ym_customers').select('*').order('created_at', { ascending: false }),
          supabase.from('ym_profiles').select('id,email,nickname,vip_level,created_at'),
          supabase
            .from('ym_tasks')
            .select('id,user_id,name,status,target,created_at')
            .order('created_at', { ascending: false })
            .limit(100),
          supabase
            .from('ym_orders')
            .select('id,user_id,order_no,product_name,amount,status,created_at')
            .order('created_at', { ascending: false })
            .limit(100),
          supabase
            .from('ym_author_audit')
            .select('*')
            .order('created_at', { ascending: false })
            .limit(100),
          supabase.from('ym_tasks').select('*', { count: 'exact', head: true }),
          supabase.from('ym_orders').select('*', { count: 'exact', head: true }),
          supabase
            .from('ym_compute_logs')
            .select('delta, created_at')
            .gte('created_at', startOfTodayISO())
            .limit(5000),
        ])

      const firstError = [
        customerRes.error,
        profileRes.error,
        taskRes.error,
        orderRes.error,
        auditRes.error,
        taskCountRes.error,
        orderCountRes.error,
        // computeRes.error 故意不放进 firstError：算力日志读不到不该让整页报错
      ].find(Boolean)

      // 今日总消耗算力：只统计扣费（delta<0）的绝对值；读不到就置 null 显示 '-'
      // 两级取数：① 直接读 ym_compute_logs（快，但可能被 RLS 拦）
      //          ② 读不到就调 admin_today_compute()（security definer，绕过 RLS）
      let computeOk = false
      try {
        if (!computeRes.error && Array.isArray(computeRes.data)) {
          const charged = computeRes.data.filter((r) => Number(r.delta) < 0)
          setTodayCompute(charged.reduce((sum, r) => sum + Math.abs(Number(r.delta) || 0), 0))
          setTodayComputeCalls(charged.length)
          computeOk = true
        }
      } catch {
        computeOk = false
      }
      if (!computeOk) {
        try {
          const { data: rpcData, error: rpcErr } = await supabase.rpc('admin_today_compute')
          const row = Array.isArray(rpcData) ? rpcData[0] : rpcData
          if (!rpcErr && row) {
            setTodayCompute(Number(row.total) || 0)
            setTodayComputeCalls(Number(row.calls) || 0)
          } else {
            setTodayCompute(null)
            setTodayComputeCalls(0)
          }
        } catch {
          setTodayCompute(null)
          setTodayComputeCalls(0)
        }
      }

      if (firstError) {
        const code = firstError.code || ''
        if (
          code === '42P01' ||
          code === '42703' ||
          code === 'PGRST205' ||
          /does not exist/i.test(firstError.message || '')
        ) {
          setSchemaMissing(true)
        } else {
          message.error(firstError.message || '作者后台数据加载失败')
        }
      } else {
        setSchemaMissing(false)
      }

      setCustomers(customerRes.data || [])
      setProfiles(profileRes.data || [])
      setTasks(taskRes.data || [])
      setOrders(orderRes.data || [])
      setAudit(auditRes.data || [])
      setCounts({
        tasks: taskCountRes.count || 0,
        orders: orderCountRes.count || 0,
      })
    } catch (error) {
      message.error(error.message || '作者后台数据加载失败')
    } finally {
      setLoading(false)
    }
  }, [message])

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      // 服务端角色判断（ym_role，失败时回落 ym_profiles.role）；author / admin 一律放行
      const role = await resolveStaffRole()
      if (cancelled) return
      if (role !== 'author' && role !== 'admin') {
        navigate('/author/login', { replace: true })
        return
      }
      setMyRole(role)
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (cancelled) return
      setAuthorEmail(user?.email || '')
      load()
    })().catch(() => {
      if (!cancelled) navigate('/author/login', { replace: true })
    })
    return () => {
      cancelled = true
    }
  }, [load, navigate])

  const profileMap = useMemo(() => {
    const map = {}
    profiles.forEach((item) => {
      map[normalizeEmail(item.email)] = item
    })
    return map
  }, [profiles])

  const activeCustomers = customers.filter((item) => item.active).length
  const paidRevenue = orders
    .filter((item) => item.status === 'paid')
    .reduce((sum, item) => sum + Number(item.amount || 0), 0)

  const toggleCustomer = async (record, checked) => {
    if (isAuthorAccount(record)) {
      message.error('作者账号受保护，管理员不能停用')
      return
    }
    const { error } = await supabase
      .from('ym_customers')
      .update({ active: checked, updated_at: new Date().toISOString() })
      .eq('email', record.email)
    if (error) {
      message.error(error.message || '操作失败')
      return
    }
    await supabase.from('ym_author_audit').insert({
      author_email: authorEmail || AUTHOR_EMAIL,
      action: checked ? 'enable_customer' : 'disable_customer',
      target_email: record.email,
      detail: checked ? '恢复客户登录权限' : '停用客户登录权限',
    })
    message.success(checked ? '已恢复该客户' : '已停用该客户')
    load()
  }

  const addCustomer = async () => {
    let values
    try {
      values = await addForm.validateFields()
    } catch {
      return
    }
    const target = normalizeEmail(values.email)
    if (target === AUTHOR_EMAIL) {
      message.error('作者邮箱不能作为客户账号')
      return
    }

    setAddSaving(true)
    const { error } = await supabase.from('ym_customers').upsert(
      {
        email: target,
        active: true,
        note: values.note || '',
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'email' }
    )
    if (error) {
      setAddSaving(false)
      message.error(error.message || '新增客户失败')
      return
    }
    await supabase.from('ym_author_audit').insert({
      author_email: authorEmail || AUTHOR_EMAIL,
      action: 'add_customer',
      target_email: target,
      detail: `新增客户：${values.note || target}`,
    })
    setAddSaving(false)
    setAddOpen(false)
    addForm.resetFields()
    message.success(`已开通 ${target}，该邮箱现在可以收验证码登录`)
    load()
  }

  const removeCustomer = async (record) => {
    if (isAuthorAccount(record)) {
      message.error('作者账号受保护，管理员不能移除')
      return
    }
    const { error } = await supabase.from('ym_customers').delete().eq('email', record.email)
    if (error) {
      message.error(error.message || '删除失败')
      return
    }
    await supabase.from('ym_author_audit').insert({
      author_email: authorEmail || AUTHOR_EMAIL,
      action: 'remove_customer',
      target_email: record.email,
      detail: '移除客户登录权限',
    })
    message.success('已移除该客户')
    load()
  }

  const customerColumns = [
    {
      title: '客户邮箱',
      dataIndex: 'email',
      key: 'email',
      render: (value) => <Text strong>{value}</Text>,
    },
    {
      title: '昵称',
      key: 'nickname',
      render: (_, record) => profileMap[normalizeEmail(record.email)]?.nickname || '-',
    },
    {
      title: '会员等级',
      key: 'vip',
      render: (_, record) => {
        const vip = profileMap[normalizeEmail(record.email)]?.vip_level
        if (!vip || vip === 'none') return <Tag>普通</Tag>
        return <Tag color="gold">{vip}</Tag>
      },
    },
    {
      title: '登录权限',
      dataIndex: 'active',
      key: 'active',
      render: (value, record) => {
        const locked = isAuthorAccount(record)
        return (
          <Space>
            <Switch
              checked={value}
              checkedChildren="启用"
              unCheckedChildren="停用"
              disabled={locked}
              onChange={(checked) => toggleCustomer(record, checked)}
            />
            {locked ? (
              <Tag color="gold">作者账号受保护</Tag>
            ) : (
              <Text type={value ? 'success' : 'danger'}>{value ? '可登录' : '已停用'}</Text>
            )}
          </Space>
        )
      },
    },
    {
      title: '备注',
      dataIndex: 'note',
      key: 'note',
      render: (value) => value || '-',
    },
    {
      title: '创建时间',
      dataIndex: 'created_at',
      key: 'created_at',
      render: formatTime,
    },
    {
      title: '操作',
      key: 'action',
      fixed: 'right',
      render: (_, record) => {
        if (isAuthorAccount(record)) return <Tag color="gold">作者账号受保护</Tag>
        return (
          <Popconfirm
            title="确认移除该客户？"
            description="移除后该邮箱将无法登录，历史数据保留。"
            okText="确认移除"
            cancelText="取消"
            onConfirm={() => removeCustomer(record)}
          >
            <Button type="link" danger icon={<DeleteOutlined />} size="small">
              移除
            </Button>
          </Popconfirm>
        )
      },
    },
  ]

  const taskColumns = [
    { title: '任务名称', dataIndex: 'name', key: 'name' },
    { title: '所属客户', dataIndex: 'user_id', key: 'user_id', render: shortId },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      render: (value) => {
        const colorMap = { running: 'processing', idle: 'default', paused: 'orange', stopped: 'red' }
        return <Tag color={colorMap[value] || 'default'}>{value || '-'}</Tag>
      },
    },
    { title: '平台', dataIndex: 'target', key: 'target', render: (value) => value || 'wechat' },
    { title: '创建时间', dataIndex: 'created_at', key: 'created_at', render: formatTime },
  ]

  const orderColumns = [
    { title: '订单号', dataIndex: 'order_no', key: 'order_no' },
    { title: '商品', dataIndex: 'product_name', key: 'product_name', render: (value) => value || '-' },
    {
      title: '金额',
      dataIndex: 'amount',
      key: 'amount',
      render: (value) => `¥${Number(value || 0).toFixed(2)}`,
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      render: (value) => {
        const colorMap = { paid: 'success', pending: 'processing', failed: 'error', refunded: 'default' }
        return <Tag color={colorMap[value] || 'default'}>{value || '-'}</Tag>
      },
    },
    { title: '客户', dataIndex: 'user_id', key: 'user_id', render: shortId },
    { title: '创建时间', dataIndex: 'created_at', key: 'created_at', render: formatTime },
  ]

  const auditColumns = [
    { title: '操作', dataIndex: 'action', key: 'action' },
    { title: '目标客户', dataIndex: 'target_email', key: 'target_email', render: (value) => value || '-' },
    { title: '说明', dataIndex: 'detail', key: 'detail', render: (value) => value || '-' },
    { title: '时间', dataIndex: 'created_at', key: 'created_at', render: formatTime },
  ]

  const signOut = async () => {
    // 先发退出信号，让已登录的桌面客户端一起退出，再清本地会话
    await signOutEverywhere('web')
    navigate('/author/login', { replace: true })
  }

  return (
    <div style={{ minHeight: '100vh', background: '#f3f6f9' }}>
      {/* 管理员到期提醒：剩余 7 天内或已过期时自动弹出 */}
      <RenewalNotice />
      {/* 售后 / 服务器在保：管理员常驻显示，到期变红 */}
      <SupportBar />
      <div
        style={{
          background: '#0f2438',
          color: '#fff',
          padding: '18px 26px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 16,
        }}
      >
        <Space size={12}>
          <div
            style={{
              width: 40,
              height: 40,
              borderRadius: 11,
              background: '#8a6a2f',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 700,
            }}
          >
            {isAuthor ? '作' : '管'}
          </div>
          <div>
            <div style={{ fontSize: 19, fontWeight: 700 }}>
              集梦Ai · {isAuthor ? '作者后台' : '管理后台'}
            </div>
            <div style={{ fontSize: 12, color: 'rgba(255,255,255,.65)', marginBottom: 4 }}>
              {isAuthor ? '最高权限控制台' : '团队与设备管理'}
            </div>
            <AccountBadge dark />
          </div>
        </Space>
        <Space>
          <Button icon={<WalletOutlined />} onClick={() => navigate('/author/credits')}>
            算力与订单
          </Button>
          <Button icon={<ApiOutlined />} onClick={() => navigate('/author/models')}>
            模型管理
          </Button>
          <Button
            icon={<DesktopOutlined />}
            onClick={() => navigate('/author/program-status')}
          >
            程序运行状态
          </Button>
          <Button
            icon={<BarChartOutlined />}
            onClick={() => navigate('/author/ops-data')}
          >
            运营数据
          </Button>
          <Button icon={<ReloadOutlined />} onClick={load} loading={loading}>
            刷新数据
          </Button>
          <Button danger icon={<LogoutOutlined />} onClick={signOut}>
            退出后台
          </Button>
        </Space>
      </div>

      <div style={{ padding: 24 }}>
        {schemaMissing && (
          <Alert
            type="warning"
            showIcon
            style={{ marginBottom: 18 }}
            message="作者权限表尚未创建"
            description="请先在 Supabase SQL Editor 执行 supabase/schema_author.sql，作者后台才能读取全部客户数据。"
          />
        )}

        {isAuthor && (
        <Row gutter={[16, 16]}>
          <Col xs={24} sm={12} lg={6}>
            <Card className="stat-card">
              <Statistic title="客户总数" value={customers.length} prefix={<TeamOutlined />} />
            </Card>
          </Col>
          <Col xs={24} sm={12} lg={6}>
            <Card className="stat-card">
              <Statistic
                title="可登录客户"
                value={activeCustomers}
                prefix={<SafetyCertificateOutlined />}
                valueStyle={{ color: '#2e7d32' }}
              />
            </Card>
          </Col>
          <Col xs={24} sm={12} lg={6}>
            <Card className="stat-card">
              <Statistic title="任务总数" value={counts.tasks} prefix={<ThunderboltOutlined />} />
            </Card>
          </Col>
          <Col xs={24} sm={12} lg={6}>
            <Card className="stat-card">
              <Statistic
                title="已支付金额"
                value={paidRevenue}
                precision={2}
                prefix={<ShoppingCartOutlined />}
                suffix="元"
                valueStyle={{ color: '#b8860b' }}
              />
            </Card>
          </Col>
        </Row>
        )}

        {/* 2026-12-06：今日总消耗算力。放在 isAuthor 之外，作者和普通管理员都能看到。 */}
        <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
          <Col xs={24} sm={12} lg={6}>
            <Card className="stat-card">
              <Statistic
                title="今日总消耗算力"
                value={todayCompute === null ? '-' : todayCompute}
                prefix={<FireOutlined />}
                suffix={
                  todayCompute === null
                    ? ''
                    : `点 / ${todayComputeCalls} 次`
                }
                valueStyle={{ color: '#cf1322' }}
              />
            </Card>
          </Col>
        </Row>

        <Card style={{ marginTop: 18 }}>
          <Tabs
            defaultActiveKey="team"
            items={[
              {
                key: 'team',
                label: '团队管理',
                children: <TeamPanel />,
              },
              {
                key: 'devices',
                label: '在线设备',
                children: <DevicePanel />,
              },
              ...(isAuthor
                ? [
              {
                key: 'customers',
                label: `客户管理 (${customers.length})`,
                children: (
                  <>
                    <div style={{ marginBottom: 12, display: 'flex', justifyContent: 'flex-end' }}>
                      <Button
                        type="primary"
                        icon={<PlusOutlined />}
                        onClick={() => {
                          addForm.resetFields()
                          setAddOpen(true)
                        }}
                      >
                        新增客户账号
                      </Button>
                    </div>
                    <Table
                      rowKey="email"
                      loading={loading}
                      columns={customerColumns}
                      dataSource={customers}
                      pagination={{ pageSize: 10, showSizeChanger: false }}
                      scroll={{ x: 980 }}
                    />
                  </>
                ),
              },
              {
                key: 'tasks',
                label: `任务总览 (${counts.tasks})`,
                children: (
                  <Table
                    rowKey="id"
                    loading={loading}
                    columns={taskColumns}
                    dataSource={tasks}
                    pagination={{ pageSize: 10, showSizeChanger: false }}
                    scroll={{ x: 760 }}
                  />
                ),
              },
              {
                key: 'orders',
                label: `订单总览 (${counts.orders})`,
                children: (
                  <Table
                    rowKey="id"
                    loading={loading}
                    columns={orderColumns}
                    dataSource={orders}
                    pagination={{ pageSize: 10, showSizeChanger: false }}
                    scroll={{ x: 760 }}
                  />
                ),
              },
              {
                key: 'audit',
                label: '审计日志',
                children: (
                  <Table
                    rowKey="id"
                    loading={loading}
                    columns={auditColumns}
                    dataSource={audit}
                    pagination={{ pageSize: 10, showSizeChanger: false }}
                    scroll={{ x: 720 }}
                  />
                ),
              },
                  ]
                : []),
              {
                key: 'pricing',
                label: '定价管理',
                children: <PricingPanel />,
              },
              {
                key: 'compute',
                label: '算力与额度',
                children: <ComputePanel isAuthor={isAuthor} />,
              },
              {
                key: 'activity',
                label: '平台动态',
                children: <ActivityPanel isAuthor={isAuthor} />,
              },
              {
                key: 'announcements',
                label: '公告',
                children: <AnnouncementPanel />,
              },
              {
                key: 'model',
                label: '模型服务',
                children: <ModelServicePanel />,
              },
              {
                key: 'tutorial',
                label: '密钥教程',
                children: <TutorialPanel />,
              },
              {
                key: 'help',
                label: '使用说明',
                children: <HelpPanel />,
              },
            ]}
          />
        </Card>

        <div style={{ marginTop: 18, color: '#8a94a6', fontSize: 12 }}>
          <CrownOutlined />{' '}
          {isAuthor
            ? '作者后台拥有最高权限：可创建管理员与普通用户、封号删号、配置模型密钥、发布公告、吊销任意客户端密钥。'
            : '管理员可创建并管理自己名下的普通用户、配置模型密钥、查看在线设备与发布公告。'}
        </div>
      </div>

      <Modal
        title="新增客户账号"
        open={addOpen}
        onOk={addCustomer}
        onCancel={() => setAddOpen(false)}
        confirmLoading={addSaving}
        okText="开通账号"
        cancelText="取消"
        destroyOnClose
      >
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 18 }}
          message="开通后，该邮箱即可在客户后台用邮箱验证码登录"
          description="客户首次登录时会自动创建账号资料，无需作者手动设置密码。"
        />
        <div style={{ marginBottom: 18, fontSize: 12, color: '#8c8c8c', lineHeight: 1.7 }}>
          小提示：若客户需要在桌面程序里用账号密码登录，请填 11 位手机号（例如 13800138000）作为账号。
          填真实邮箱（如 xxx@qq.com）开通的账号只能在网页后台登录，桌面程序不认这种账号。
        </div>
        <Form form={addForm} layout="vertical" preserve={false}>
          <Form.Item
            name="email"
            label="客户邮箱"
            rules={[
              { required: true, message: '请输入邮箱' },
              { type: 'email', message: '邮箱格式不正确' },
            ]}
          >
            <Input placeholder="例如：customer@example.com" autoComplete="off" />
          </Form.Item>
          <Form.Item name="note" label="备注（可选）">
            <Input.TextArea rows={3} placeholder="例如：某某公司 / 套餐类型" />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}

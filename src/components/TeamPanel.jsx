// 团队管理 —— 作者可管理全部账号，管理员只能管自己名下的普通用户
import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Alert,
  App,
  Button,
  Card,
  Col,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Progress,
  Row,
  Segmented,
  Select,
  Space,
  Statistic,
  Switch,
  Table,
  Tag,
  Tooltip,
  Typography,
} from 'antd'
import {
  CalendarOutlined,
  DeleteOutlined,
  KeyOutlined,
  PlusOutlined,
  ProfileOutlined,
  ReloadOutlined,
  SearchOutlined,
  StopOutlined,
  ThunderboltOutlined,
  UserSwitchOutlined,
} from '@ant-design/icons'
import { ROLE_COLOR, ROLE_LABEL, fmtSeconds, userAdmin } from '../lib/adminApi'
import { supabase } from '../lib/supabase'
import UserDetailDrawer from './UserDetailDrawer'

const { Text } = Typography

function fmtDate(v) {
  if (!v) return '-'
  try {
    return new Date(v).toLocaleString('zh-CN', { hour12: false })
  } catch {
    return String(v)
  }
}

export default function TeamPanel() {
  const { message, modal } = App.useApp()
  const [me, setMe] = useState(null)
  const [loading, setLoading] = useState(true)
  const [users, setUsers] = useState([])
  const [stats, setStats] = useState({ total: 0, users: 0, admins: 0, disabled: 0 })
  const [keyword, setKeyword] = useState('')
  const [roleFilter, setRoleFilter] = useState('all')
  const [error, setError] = useState('')

  const [createOpen, setCreateOpen] = useState(false)
  const [creating, setCreating] = useState(false)
  const [createForm] = Form.useForm()

  const [pwdOpen, setPwdOpen] = useState(false)
  const [pwdTarget, setPwdTarget] = useState(null)
  const [pwdForm] = Form.useForm()

  const [quotaOpen, setQuotaOpen] = useState(false)
  const [quotaTarget, setQuotaTarget] = useState(null)
  const [quotaForm] = Form.useForm()

  // 未开通账号（Auth 里有、但 ym_profiles 没档案）
  // 这类账号能登录但客户端会显示「未开通」，引擎起不来，需要作者补建
  const [orphans, setOrphans] = useState([])
  const [orphanOpen, setOrphanOpen] = useState(false)
  const [adopting, setAdopting] = useState('')
  // 账号超级详情抽屉
  const [detailId, setDetailId] = useState(null)

  const isAuthor = me?.role === 'author'

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [meRes, listRes, statRes] = await Promise.all([
        userAdmin('me'),
        userAdmin('list', { limit: 200 }),
        userAdmin('stats'),
      ])
      setMe(meRes)
      setUsers(listRes.users || [])
      setStats(statRes.stats || { total: 0, users: 0, admins: 0, disabled: 0 })
    } catch (e) {
      setError(e.message || String(e))
    } finally {
      setLoading(false)
    }
  }, [])

  // 单独拉孤儿账号，失败不影响主列表（可能需要先跑 schema_orphan_users.sql）
  // 仅作者需要：补建档案是账号管理动作，管理员没有这个权限
  const loadOrphans = useCallback(async () => {
    try {
      const res = await userAdmin('orphans')
      setOrphans((res.users || []).filter((u) => !u.is_suspect_external))
    } catch {
      setOrphans([])
    }
  }, [])

  // 一键补建档案
  const adoptOrphan = useCallback(
    async (row) => {
      setAdopting(row.email)
      try {
        const res = await userAdmin('adopt_orphan', { user_id: row.id, days: 30, role: 'user' })
        message.success(res.message || `已补建 ${row.email}`)
        await Promise.all([load(), loadOrphans()])
      } catch (e) {
        message.error(e.message || String(e))
      } finally {
        setAdopting('')
      }
    },
    [message, load, loadOrphans]
  )

  useEffect(() => {
    load()
    if (isAuthor) loadOrphans()
    // 角色还没拉回来时 isAuthor 为 false，等它变成 true 再补拉一次
  }, [load, loadOrphans, isAuthor])

  const filtered = useMemo(() => {
    const kw = keyword.trim().toLowerCase()
    return users.filter((u) => {
      if (roleFilter !== 'all' && u.role !== roleFilter) return false
      if (!kw) return true
      return [u.account, u.nickname, u.note].some((v) =>
        String(v || '').toLowerCase().includes(kw)
      )
    })
  }, [users, keyword, roleFilter])

  // ── 新建账号 ──
  const openCreate = () => {
    createForm.resetFields()
    createForm.setFieldsValue({
      role: 'user',
      quota_hours: 4,
    })
    setCreateOpen(true)
  }

  const submitCreate = async () => {
    const v = await createForm.validateFields()
    setCreating(true)
    try {
      const res = await userAdmin('create', {
        account: v.account,
        password: v.password,
        nickname: v.nickname,
        role: v.role,
        quota_seconds_per_day: Math.round(Number(v.quota_hours || 0) * 3600),
        note: v.note,
      })
      message.success(res.message || '已创建')
      setCreateOpen(false)
      load()
    } catch (e) {
      message.error(e.message || '创建失败')
    } finally {
      setCreating(false)
    }
  }

  const renewPlan = async (row, days = 30) => {
    try {
      const { data, error: e } = await supabase.rpc('ym_renew_plan', { p_target: row.id, p_days: days })
      if (e) throw e
      message.success(
        data ? `已续费 ${days} 天，到期日 ${new Date(data).toLocaleDateString('zh-CN')}` : '作者账号不需要续费'
      )
      load()
    } catch (e) {
      message.error(e.message || '续费失败')
    }
  }

  const toggleOwnKey = async (row, allow) => {
    try {
      const res = await userAdmin('set_allow_own_key', {
        user_id: row.id,
        allow_own_key: allow,
      })
      message.success(res.message || '已更新')
      load()
    } catch (e) {
      message.error(e.message || '操作失败')
    }
  }

  const toggleActive = async (row) => {    try {
      const res = await userAdmin('set_active', { user_id: row.id, active: !row.active })
      message.success(res.message || '已更新')
      load()
    } catch (e) {
      message.error(e.message || '操作失败')
    }
  }

  const openPwd = (row) => {
    setPwdTarget(row)
    pwdForm.resetFields()
    setPwdOpen(true)
  }

  const submitPwd = async () => {
    const v = await pwdForm.validateFields()
    try {
      const res = await userAdmin('reset_password', {
        user_id: pwdTarget.id,
        password: v.password,
      })
      message.success(res.message || '已重置')
      setPwdOpen(false)
    } catch (e) {
      message.error(e.message || '重置失败')
    }
  }

  const openQuota = (row) => {
    setQuotaTarget(row)
    quotaForm.setFieldsValue({
      hours: row.quota_seconds_per_day > 0 ? row.quota_seconds_per_day / 3600 : 0,
    })
    setQuotaOpen(true)
  }

  const submitQuota = async () => {
    const v = await quotaForm.validateFields()
    try {
      const res = await userAdmin('update_quota', {
        user_id: quotaTarget.id,
        quota_seconds_per_day: Math.round(Number(v.hours || 0) * 3600),
      })
      message.success(res.message || '已更新')
      setQuotaOpen(false)
      load()
    } catch (e) {
      message.error(e.message || '更新失败')
    }
  }

  const setRole = (row, role) => {
    modal.confirm({
      title: role === 'admin' ? '设为管理员？' : '降为普通用户？',
      content:
        role === 'admin'
          ? '设为管理员后，他可以管理自己名下的普通用户；原来已有的管理员不受影响。'
          : '该账号将失去管理权限，但已创建的普通用户仍归属他。',
      okText: '确认',
      cancelText: '取消',
      onOk: async () => {
        try {
          const res = await userAdmin('set_role', { user_id: row.id, role })
          message.success(res.message || '已更新')
          load()
        } catch (e) {
          message.error(e.message || '操作失败')
        }
      },
    })
  }

  const removeUser = async (row) => {
    try {
      const res = await userAdmin('delete', { user_id: row.id })
      message.success(res.message || '已删除')
      load()
    } catch (e) {
      message.error(e.message || '删除失败')
    }
  }

  const columns = [
    {
      title: '账号',
      dataIndex: 'account',
      width: 170,
      render: (v, row) => (
        <Space direction="vertical" size={0}>
          <Text strong>{v || '-'}</Text>
          <Text type="secondary" style={{ fontSize: 12 }}>
            {row.nickname || '未命名'}
          </Text>
        </Space>
      ),
    },
    {
      title: '角色',
      dataIndex: 'role',
      width: 100,
      filters: [
        { text: '作者', value: 'author' },
        { text: '管理员', value: 'admin' },
        { text: '普通用户', value: 'user' },
      ],
      onFilter: (v, row) => row.role === v,
      render: (v) => <Tag color={ROLE_COLOR[v] || 'default'}>{ROLE_LABEL[v] || v}</Tag>,
    },
    {
      title: '状态',
      dataIndex: 'active',
      width: 90,
      render: (v) => (v ? <Tag color="green">正常</Tag> : <Tag color="red">已停用</Tag>),
    },
    {
      title: '今日用量',
      dataIndex: 'used_seconds_today',
      width: 170,
      render: (v, row) => {
        const quota = Number(row.quota_seconds_per_day) || 0
        const used = Number(v) || 0
        if (quota <= 0) {
          return (
            <Space direction="vertical" size={0}>
              <Tag>不限</Tag>
              <Text type="secondary" style={{ fontSize: 12 }}>
                已用 {fmtSeconds(used)}
              </Text>
            </Space>
          )
        }
        const pct = Math.min(100, Math.round((used / quota) * 100))
        return (
          <Tooltip title={`${fmtSeconds(used)} / ${fmtSeconds(quota)}`}>
            <Progress
              percent={pct}
              size="small"
              status={pct >= 100 ? 'exception' : pct >= 80 ? 'active' : 'normal'}
              format={() => `${pct}%`}
            />
          </Tooltip>
        )
      },
    },
    {
      title: '每日配额',
      dataIndex: 'quota_seconds_per_day',
      width: 110,
      render: (v) => <Text>{fmtSeconds(v)}</Text>,
    },
    {
      title: '服务到期',
      dataIndex: 'plan_expire_at',
      width: 140,
      sorter: (a, b) => Date.parse(a.plan_expire_at || 0) - Date.parse(b.plan_expire_at || 0),
      render: (v, row) => {
        if (row.role === 'author') return <Tag color="gold">不限</Tag>
        if (!v) return <Tag color="red">未开通</Tag>
        const days = Math.ceil((Date.parse(v) - Date.now()) / 86_400_000)
        const expired = days <= 0
        return (
          <Space direction="vertical" size={0}>
            <Text type={expired ? 'danger' : undefined} style={{ fontSize: 12 }}>
              {new Date(v).toLocaleDateString('zh-CN')}
            </Text>
            <Tag
              color={expired ? 'red' : days <= 7 ? 'orange' : 'green'}
              style={{ marginTop: 2 }}
            >
              {expired ? `已过期 ${-days} 天` : `剩 ${days} 天`}
            </Tag>
          </Space>
        )
      },
    },
    {
      title: '自带密钥',
      dataIndex: 'allow_own_key',
      width: 100,
      render: (v, row) => (
        <Tooltip
          title={
            v
              ? '已允许：该用户可在客户端填自己的 Key，不占平台配额，但平台也无法吊销'
              : '已禁止：只能使用平台下发的密钥，配额与封号全部有效'
          }
        >
          <Switch
            size="small"
            checked={Boolean(v)}
            disabled={row.role === 'author'}
            onChange={(checked) => toggleOwnKey(row, checked)}
          />
        </Tooltip>
      ),
    },
    {
      title: '最近登录',
      dataIndex: 'last_login_at',
      width: 165,
      render: (v) => <Text type="secondary" style={{ fontSize: 12 }}>{fmtDate(v)}</Text>,
    },
    {
      title: '算力余额',
      dataIndex: 'compute_balance',
      width: 110,
      sorter: (a, b) => Number(a.compute_balance || 0) - Number(b.compute_balance || 0),
      render: (v, row) => (
        <Tooltip title={`累计赠送 ${Number(row.compute_granted || 0).toLocaleString()} / 累计消耗 ${Number(row.compute_used || 0).toLocaleString()}`}>
          <Text strong style={{ fontSize: 12 }}>{Number(v || 0).toLocaleString()}</Text>
        </Tooltip>
      ),
    },
    {
      title: '注册时间',
      dataIndex: 'created_at',
      width: 150,
      sorter: (a, b) => Date.parse(a.created_at || 0) - Date.parse(b.created_at || 0),
      render: (v) => <Text type="secondary" style={{ fontSize: 12 }}>{fmtDate(v)}</Text>,
    },
    {
      title: '操作',
      width: 320,
      fixed: 'right',
      render: (_, row) => {
        const self = row.id === me?.profile?.id
        const locked = row.role === 'author' || self
        return (
          <Space size={4} wrap>
            <Button size="small" type="primary" icon={<ProfileOutlined />} onClick={() => setDetailId(row.id)}>
              详情
            </Button>
            {isAuthor && row.role !== 'author' && (
              <Popconfirm
                title="续费 30 天？"
                description={
                  row.role === 'admin'
                    ? '名下所有普通用户会一并延期，到期日与管理员一致'
                    : null
                }
                okText="续费"
                cancelText="取消"
                onConfirm={() => renewPlan(row)}
              >
                <Button size="small" type="primary" ghost icon={<CalendarOutlined />}>
                  续费
                </Button>
              </Popconfirm>
            )}
            <Button size="small" icon={<KeyOutlined />} onClick={() => openPwd(row)}>
              密码
            </Button>
            <Button size="small" icon={<ThunderboltOutlined />} onClick={() => openQuota(row)}>
              配额
            </Button>
            {isAuthor && !locked && (
              <Button
                size="small"
                icon={<UserSwitchOutlined />}
                onClick={() => setRole(row, row.role === 'admin' ? 'user' : 'admin')}
              >
                {row.role === 'admin' ? '降级' : '升管理员'}
              </Button>
            )}
            <Popconfirm
              title={row.active ? '停用该账号？' : '恢复该账号？'}
              description={row.active ? '停用后该账号的密钥立即作废' : null}
              okText="确认"
              cancelText="取消"
              onConfirm={() => toggleActive(row)}
              disabled={locked}
            >
              <Button size="small" danger={row.active} icon={<StopOutlined />} disabled={locked}>
                {row.active ? '停用' : '恢复'}
              </Button>
            </Popconfirm>
            {isAuthor && !locked && (
              <Popconfirm
                title="删除该账号？"
                description="会同时删除其登录与数据，不可恢复"
                okText="删除"
                okButtonProps={{ danger: true }}
                cancelText="取消"
                onConfirm={() => removeUser(row)}
              >
                <Button size="small" danger icon={<DeleteOutlined />} />
              </Popconfirm>
            )}
          </Space>
        )
      },
    },
  ]

  if (error) {
    return (
      <Alert
        type="error"
        showIcon
        message="无法加载账号列表"
        description={
          <Space direction="vertical">
            <Text>{error}</Text>
            <Text type="secondary" style={{ fontSize: 12 }}>
              若提示「仅作者与管理员可访问」，说明当前账号还没被赋予管理角色；
              若提示函数不存在，说明 user-admin 云函数尚未部署。
            </Text>
            <Button size="small" onClick={load}>
              重试
            </Button>
          </Space>
        }
      />
    )
  }

  return (
    <Space direction="vertical" size={16} style={{ width: '100%' }}>
      <Row gutter={[16, 16]}>
        <Col xs={12} sm={6}>
          <Card size="small">
            <Statistic title={isAuthor ? '全部账号' : '我名下账号'} value={stats.total} />
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card size="small">
            <Statistic title="普通用户" value={stats.users} />
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card size="small">
            <Statistic title="管理员" value={stats.admins} />
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card size="small">
            <Statistic title="已停用" value={stats.disabled} valueStyle={{ color: '#cf1322' }} />
          </Card>
        </Col>
      </Row>

      <Alert
        type="info"
        showIcon
        message={isAuthor ? '你是作者：可创建管理员与普通用户、改角色、封号、删号' : '你是管理员：只能创建和管理自己名下的普通用户'}
        description={
          <Text type="secondary" style={{ fontSize: 12 }}>
            账号用手机号或自定义账号名即可，系统内部会映射成邮箱，用户不需要邮箱。
            配额按「在线秒数」计，心跳每记一次就累加一次，客户端无法伪造。
          </Text>
        }
      />

      {isAuthor && orphans.length > 0 && (
        <Alert
          type="warning"
          showIcon
          style={{ marginTop: 12 }}
          message={`发现 ${orphans.length} 个「未开通」账号`}
          description={
            <Space direction="vertical" size={6} style={{ width: '100%' }}>
              <Text style={{ fontSize: 12 }}>
                这些账号能登录，但没有用户档案 —— 客户端会显示「未开通」、引擎起不来。
                通常是早期创建的账号（自动建档功能上线之前）。补建后即可正常使用。
              </Text>
              <Button size="small" type="primary" onClick={() => setOrphanOpen(true)}>
                查看并补建
              </Button>
            </Space>
          }
        />
      )}

      <Card
        size="small"
        title="账号列表"
        extra={
          <Space wrap>
            <Input
              allowClear
              prefix={<SearchOutlined />}
              placeholder="搜账号 / 昵称"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              style={{ width: 180 }}
            />
            <Segmented
              size="small"
              value={roleFilter}
              onChange={setRoleFilter}
              options={[
                { label: '全部', value: 'all' },
                { label: '普通', value: 'user' },
                { label: '管理员', value: 'admin' },
                ...(isAuthor ? [{ label: '作者', value: 'author' }] : []),
              ]}
            />
            <Button icon={<ReloadOutlined />} onClick={load} loading={loading}>
              刷新
            </Button>
            <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
              新建账号
            </Button>
          </Space>
        }
      >
        <Table
          rowKey="id"
          size="small"
          loading={loading}
          columns={columns}
          dataSource={filtered}
          scroll={{ x: 1520 }}
          pagination={{ pageSize: 20, showSizeChanger: false, showTotal: (t) => `共 ${t} 个` }}
        />
      </Card>

      <UserDetailDrawer
        open={!!detailId}
        userId={detailId}
        me={me}
        onClose={() => setDetailId(null)}
        onChanged={load}
      />

      {/* 新建账号 */}
      <Modal
        title="新建账号"
        open={createOpen}
        onOk={submitCreate}
        confirmLoading={creating}
        onCancel={() => setCreateOpen(false)}
        okText="创建"
        cancelText="取消"
        destroyOnClose
      >
        <Form form={createForm} layout="vertical" preserve={false}>
          <Form.Item
            name="account"
            label="账号"
            rules={[{ required: true, message: '请填写手机号或账号名' }]}
            extra="11 位手机号，或 3-32 位字母数字账号名。用户登录时填这个 + 密码"
          >
            <Input placeholder="如 13800138000" autoComplete="off" />
          </Form.Item>
          <Form.Item
            name="password"
            label="初始密码"
            rules={[
              { required: true, message: '请设置初始密码' },
              { min: 8, message: '至少 8 位' },
            ]}
            extra="请把这个密码告知用户，用户可在客户端修改"
          >
            <Input.Password placeholder="至少 8 位" autoComplete="new-password" />
          </Form.Item>
          <Form.Item name="nickname" label="昵称">
            <Input placeholder="选填，不填则用账号" />
          </Form.Item>
          {isAuthor && (
            <Form.Item name="role" label="角色" extra="管理员可以有多个，每个管理员管自己名下的普通用户">
              <Select
                options={[
                  { label: '普通用户', value: 'user' },
                  { label: '管理员', value: 'admin' },
                ]}
              />
            </Form.Item>
          )}
          <Form.Item
            name="quota_hours"
            label="每日在线配额（小时）"
            extra="0 表示不限。到量后客户端会在下一次心跳时停引擎"
          >
            <InputNumber min={0} max={24} step={0.5} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="note" label="备注">
            <Input.TextArea rows={2} placeholder="选填，例如客户名、到期日" />
          </Form.Item>
        </Form>
      </Modal>

      {/* 重置密码 */}
      <Modal
        title={`重置密码 · ${pwdTarget?.account || ''}`}
        open={pwdOpen}
        onOk={submitPwd}
        onCancel={() => setPwdOpen(false)}
        okText="重置"
        cancelText="取消"
        destroyOnClose
      >
        <Form form={pwdForm} layout="vertical" preserve={false}>
          <Form.Item
            name="password"
            label="新密码"
            rules={[
              { required: true, message: '请填写新密码' },
              { min: 8, message: '至少 8 位' },
            ]}
          >
            <Input.Password placeholder="至少 8 位" autoComplete="new-password" />
          </Form.Item>
        </Form>
      </Modal>

      {/* 配额 */}
      <Modal
        title={`每日配额 · ${quotaTarget?.account || ''}`}
        open={quotaOpen}
        onOk={submitQuota}
        onCancel={() => setQuotaOpen(false)}
        okText="保存"
        cancelText="取消"
        destroyOnClose
      >
        <Form form={quotaForm} layout="vertical" preserve={false}>
          <Form.Item
            name="hours"
            label="每天可在线多少小时"
            extra="0 = 不限。按心跳累计，用完当天停服，次日自动清零"
          >
            <InputNumber min={0} max={24} step={0.5} style={{ width: '100%' }} />
          </Form.Item>
        </Form>
      </Modal>

      {/* 未开通账号：一键补建档案 */}
      <Modal
        title={`未开通账号（${orphans.length}）`}
        open={orphanOpen}
        onCancel={() => setOrphanOpen(false)}
        footer={[
          <Button key="close" onClick={() => setOrphanOpen(false)}>
            关闭
          </Button>,
        ]}
        width={640}
        destroyOnClose
      >
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 12 }}
          message="补建后这些账号即可正常登录使用"
          description="默认按「普通用户 + 30 天」开通，之后可在列表里改配额或续费。"
        />
        <Table
          rowKey="id"
          size="small"
          dataSource={orphans}
          pagination={false}
          locale={{ emptyText: '没有未开通的账号' }}
          columns={[
            { title: '账号', dataIndex: 'email', ellipsis: true },
            {
              title: '最后登录',
              dataIndex: 'last_sign_in_at',
              width: 160,
              render: (v) => (v ? fmtDate(v) : '从未登录'),
            },
            {
              title: '',
              width: 90,
              render: (_, row) => (
                <Button
                  size="small"
                  type="primary"
                  loading={adopting === row.email}
                  onClick={() => adoptOrphan(row)}
                >
                  补建
                </Button>
              ),
            },
          ]}
        />
      </Modal>
    </Space>
  )
}

// 团队管理 · 账号超级详情抽屉（作者/管理员）
// 数据源：ym_staff_user_detail（SECURITY DEFINER，管理员只能看自己名下）
import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Alert,
  App,
  Button,
  Card,
  Col,
  DatePicker,
  Descriptions,
  Drawer,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Row,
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
  EditOutlined,
  ReloadOutlined,
  ThunderboltOutlined,
  CalendarOutlined,
  KeyOutlined,
  StopOutlined,
  DeleteOutlined,
  UserSwitchOutlined,
  SafetyCertificateOutlined,
  RobotOutlined,
  HistoryOutlined,
} from '@ant-design/icons'
import dayjs from 'dayjs'
import { supabase } from '../lib/supabase'
import { ROLE_COLOR, ROLE_LABEL, fmtSeconds, userAdmin } from '../lib/adminApi'
import { isAuthorAccount } from '../lib/roles'

const { Text, Paragraph } = Typography

const fmtDate = (v) => (v ? dayjs(v).format('YYYY-MM-DD HH:mm:ss') : '—')
const fmtDay = (v) => (v ? dayjs(v).format('YYYY-MM-DD') : '—')
const n = (v) => Number(v || 0).toLocaleString()

export default function UserDetailDrawer({ open, userId, me, onClose, onChanged }) {
  const { message, modal } = App.useApp()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [acting, setActing] = useState('')

  const [editOpen, setEditOpen] = useState(false)
  const [computeOpen, setComputeOpen] = useState(false)
  const [renewOpen, setRenewOpen] = useState(false)
  const [pwdOpen, setPwdOpen] = useState(false)
  const [supportOpen, setSupportOpen] = useState(false)
  const [agentOpen, setAgentOpen] = useState(false)
  const [profiles, setProfiles] = useState([])
  const [saving, setSaving] = useState(false)

  const [editForm] = Form.useForm()
  const [computeForm] = Form.useForm()
  const [renewForm] = Form.useForm()
  const [pwdForm] = Form.useForm()
  const [supportForm] = Form.useForm()
  const [agentForm] = Form.useForm()

  const isAuthor = me?.role === 'author'
  const myId = me?.profile?.id

  const load = useCallback(async () => {
    if (!userId) return
    setLoading(true)
    setError('')
    try {
      const { data: d, error: e } = await supabase.rpc('ym_staff_user_detail', { p_uid: userId })
      if (e) throw e
      if (!d || !d.profile) throw new Error('未返回账号详情')
      setData(d)
    } catch (e) {
      setError(e?.message || String(e))
      setData(null)
    } finally {
      setLoading(false)
    }
  }, [userId])

  const loadProfiles = useCallback(async () => {
    try {
      const { data: ps, error: pe } = await supabase.rpc('ym_staff_model_profiles')
      if (!pe) setProfiles(Array.isArray(ps) ? ps : [])
    } catch {
      // 读取模型组失败不影响账号详情其它操作
    }
  }, [])

  useEffect(() => {
    if (open && userId) {
      load()
      loadProfiles()
    } else if (!open) {
      setData(null)
      setError('')
    }
  }, [open, userId, load, loadProfiles])

  const refresh = async () => {
    await load()
    onChanged?.()
  }

  const p = data?.profile || {}
  const self = p.id === myId
  const locked = isAuthorAccount(p) || self
  const expireDays = p.plan_expire_at ? Math.ceil((dayjs(p.plan_expire_at).valueOf() - Date.now()) / 86400000) : null
  const supportDays = p.support_until ? Math.ceil((dayjs(p.support_until).valueOf() - Date.now()) / 86400000) : null

  // ── 编辑资料 ──
  const openEdit = () => {
    editForm.resetFields()
    editForm.setFieldsValue({
      nickname: p.nickname || '',
      phone: p.phone || '',
      note: p.note || '',
      plan_expire: p.plan_expire_at ? dayjs(p.plan_expire_at) : null,
      active: p.active !== false,
      allow_own_key: !!p.allow_own_key,
    })
    setEditOpen(true)
  }

  const submitEdit = async () => {
    const v = await editForm.validateFields()
    setSaving(true)
    try {
      const { data: r, error: e } = await supabase.rpc('ym_update_account', {
        p_user: p.id,
        p_nickname: v.nickname || null,
        p_note: v.note ?? null,
        p_compute_balance: null,
        p_plan_expire_at: v.plan_expire ? v.plan_expire.toISOString() : null,
        p_active: !!v.active,
        p_allow_own_key: !!v.allow_own_key,
        p_phone: v.phone || null,
      })
      if (e) throw e
      const row = Array.isArray(r) ? r[0] : r
      if (!row?.ok) throw new Error(row?.message || '保存失败')
      message.success(row.message || '已更新')
      setEditOpen(false)
      await refresh()
    } catch (e) {
      message.error(e?.message || '保存失败')
    } finally {
      setSaving(false)
    }
  }

  // ── 调整算力 ──
  const openCompute = () => {
    computeForm.resetFields()
    computeForm.setFieldsValue({ delta: 1000, note: '' })
    setComputeOpen(true)
  }

  const submitCompute = async () => {
    const v = await computeForm.validateFields()
    if (!Number(v.delta)) return message.warning('数量不能为 0')
    setSaving(true)
    try {
      const { data: r, error: e } = await supabase.rpc('ym_compute_grant', {
        p_user: p.id,
        p_credits: Math.round(Number(v.delta)),
        p_note: v.note || null,
      })
      if (e) throw e
      const row = Array.isArray(r) ? r[0] : r
      if (!row?.ok) throw new Error(row?.message || '调整失败')
      message.success(`已${v.delta > 0 ? '增加' : '扣减'} ${n(Math.abs(v.delta))}，当前余额 ${n(row.balance)}`)
      setComputeOpen(false)
      await refresh()
    } catch (e) {
      message.error(e?.message || '调整失败')
    } finally {
      setSaving(false)
    }
  }

  // ── 续费 ──
  const openRenew = () => {
    renewForm.resetFields()
    renewForm.setFieldsValue({ days: 30 })
    setRenewOpen(true)
  }

  const submitRenew = async () => {
    const v = await renewForm.validateFields()
    setSaving(true)
    try {
      const { data: r, error: e } = await supabase.rpc('ym_renew_plan', {
        p_target: p.id,
        p_days: Math.round(Number(v.days) || 30),
      })
      if (e) throw e
      message.success(r ? `已续费 ${v.days} 天，新到期日 ${fmtDay(r)}` : '作者账号不需要续费')
      setRenewOpen(false)
      await refresh()
    } catch (e) {
      message.error(e?.message || '续费失败')
    } finally {
      setSaving(false)
    }
  }

  // ── 重置密码 ──
  const submitPwd = async () => {
    const v = await pwdForm.validateFields()
    setSaving(true)
    try {
      const res = await userAdmin('reset_password', { user_id: p.id, password: v.password })
      message.success(res.message || '密码已重置')
      setPwdOpen(false)
      await refresh()
    } catch (e) {
      message.error(e?.message || '重置失败')
    } finally {
      setSaving(false)
    }
  }

  // ── 在保时间（作者改管理员） ──
  const openSupport = () => {
    supportForm.resetFields()
    supportForm.setFieldsValue({
      support: p.support_until ? dayjs(p.support_until) : null,
      server: p.server_until ? dayjs(p.server_until) : null,
    })
    setSupportOpen(true)
  }

  const submitSupport = async () => {
    const v = await supportForm.validateFields()
    setSaving(true)
    try {
      const { data: r, error: e } = await supabase.rpc('ym_set_support', {
        p_user: p.id,
        p_support_until: v.support ? v.support.toISOString() : null,
        p_server_until: v.server ? v.server.toISOString() : null,
      })
      if (e) throw e
      const row = Array.isArray(r) ? r[0] : r
      if (!row?.ok) throw new Error(row?.message || '保存失败')
      message.success(row.message || '已保存')
      setSupportOpen(false)
      await refresh()
    } catch (e) {
      message.error(e?.message || '保存失败')
    } finally {
      setSaving(false)
    }
  }

  // ── 绑定模型组（快速/深度共用一套模型组密钥） ──
  const boundProfile = (profile) => {
    const raw = String(profile?.agent_model_fast || profile?.agent_model_deep || '').trim()
    if (!raw) return null
    return (
      profiles.find((x) => x && x.id === raw) ||
      profiles.find(
        (x) => x && ((x.vision_model || '').trim() === raw || (x.text_model || '').trim() === raw)
      ) ||
      null
    )
  }

  const boundProfileId = (profile) => {
    const hit = boundProfile(profile)
    return hit && hit.active && String(hit.api_key || '').trim() ? hit.id : ''
  }

  const profileOptions = [
    { value: '', label: '全局默认（未绑定模型组）' },
    ...profiles
      .filter((x) => x && x.active && String(x.api_key || '').trim())
      .map((x) => ({
        value: x.id,
        label: `${x.name || '未命名'}（${x.vision_model || x.text_model || '模型'}）`,
      })),
  ]

  const openAgent = () => {
    agentForm.resetFields()
    agentForm.setFieldsValue({ profile_id: boundProfileId(p) })
    setAgentOpen(true)
  }

  const submitAgent = async () => {
    const v = await agentForm.validateFields()
    setSaving(true)
    try {
      const { data: r, error: e } = await supabase.rpc('ym_bind_user_model_profile', {
        p_user_id: p.id,
        p_profile_id: v.profile_id || null,
      })
      if (e) throw e
      const row = Array.isArray(r) ? r[0] : r
      if (row?.ok === false) throw new Error(row?.message || '保存失败')
      message.success(row?.message || '已保存')
      setAgentOpen(false)
      await refresh()
    } catch (e) {
      message.error(e?.message || '保存失败')
    } finally {
      setSaving(false)
    }
  }

  // ── 吊销/恢复设备密钥 ──
  const revokeDevices = async (revoke) => {
    setActing(revoke ? 'revoke-on' : 'revoke-off')
    try {
      const { data: r, error: e } = await supabase.rpc('ym_staff_revoke_user_devices', {
        p_user: p.id,
        p_revoke: revoke,
      })
      if (e) throw e
      message.success(r?.message || (revoke ? '已吊销' : '已恢复'))
      await refresh()
    } catch (e) {
      message.error(e?.message || '操作失败')
    } finally {
      setActing('')
    }
  }

  const changeRole = (role) => {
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
          const res = await userAdmin('set_role', { user_id: p.id, role })
          message.success(res.message || '已更新')
          await refresh()
        } catch (e) {
          message.error(e?.message || '操作失败')
        }
      },
    })
  }

  const removeUser = () => {
    modal.confirm({
      title: '删除该账号？',
      content: '会同时删除其登录（Supabase Auth）与白名单记录，不可恢复；历史配置/审计仍保留。',
      okText: '删除',
      okButtonProps: { danger: true },
      cancelText: '取消',
      onOk: async () => {
        try {
          const res = await userAdmin('delete', { user_id: p.id })
          message.success(res.message || '已删除')
          onChanged?.()
          onClose?.()
        } catch (e) {
          message.error(e?.message || '删除失败')
        }
      },
    })
  }

  // ── 表格列 ──
  const leaseCols = [
    { title: '设备', dataIndex: 'device_id', ellipsis: true, render: (v, r) => <span style={{ fontSize: 12 }}>{r.device_hint || ''} {v ? String(v).slice(0, 16) + '…' : '—'}</span> },
    { title: '状态', dataIndex: 'status', width: 80, render: (v) => <Tag color={v === '在线' ? 'green' : v === '已吊销' ? 'red' : 'default'}>{v}</Tag> },
    { title: '心跳数', dataIndex: 'heartbeat_count', width: 80 },
    { title: '最后心跳', dataIndex: 'last_seen_at', width: 150, render: (v) => <span style={{ fontSize: 12 }}>{fmtDate(v)}</span> },
    { title: '签发', dataIndex: 'issued_at', width: 150, render: (v) => <span style={{ fontSize: 12 }}>{fmtDate(v)}</span> },
    { title: '到期', dataIndex: 'expires_at', width: 150, render: (v) => <span style={{ fontSize: 12 }}>{fmtDate(v)}</span> },
  ]

  const deviceCols = [
    { title: '设备指纹', dataIndex: 'device_id', ellipsis: true, render: (v) => <Text code style={{ fontSize: 11 }}>{String(v || '').slice(0, 24)}…</Text> },
    { title: '设备名', dataIndex: 'device_name', width: 120, render: (v) => v || '—' },
    { title: '登录时间', dataIndex: 'login_at', width: 150, render: (v) => fmtDate(v) },
    { title: '最后活跃', dataIndex: 'last_seen_at', width: 150, render: (v) => fmtDate(v) },
  ]

  const usageDailyCols = [
    { title: '日期', dataIndex: 'day', width: 110 },
    { title: '调用次数', dataIndex: 'calls', width: 100, render: (v) => n(v) },
    { title: '输入 Tokens', dataIndex: 'tokens_in', width: 120, render: (v) => n(v) },
    { title: '输出 Tokens', dataIndex: 'tokens_out', width: 120, render: (v) => n(v) },
    { title: '成本(μ)', dataIndex: 'cost_micro', render: (v) => n(v) },
  ]

  const usageModelCols = [
    { title: '模型', dataIndex: 'model', ellipsis: true },
    { title: '渠道', dataIndex: 'channel', width: 90 },
    { title: '调用', dataIndex: 'calls', width: 80, render: (v) => n(v) },
    { title: '输入', dataIndex: 'tokens_in', width: 100, render: (v) => n(v) },
    { title: '输出', dataIndex: 'tokens_out', width: 100, render: (v) => n(v) },
    { title: '成本(μ)', dataIndex: 'cost_micro', width: 100, render: (v) => n(v) },
  ]

  const computeCols = [
    { title: '时间', dataIndex: 'created_at', width: 150, render: (v) => <span style={{ fontSize: 12 }}>{fmtDate(v)}</span> },
    { title: '变动', dataIndex: 'delta', width: 90, render: (v) => <Text type={Number(v) >= 0 ? 'success' : 'danger'}>{Number(v) > 0 ? '+' : ''}{n(v)}</Text> },
    { title: '变动后', dataIndex: 'balance_after', width: 90, render: (v) => n(v) },
    { title: '原因', dataIndex: 'reason', width: 140, render: (v, r) => `${v || '—'}${r.actor_role ? ` · ${r.actor_role}` : ''}` },
    { title: '备注', dataIndex: 'note', ellipsis: true, render: (v) => v || '—' },
  ]

  const orderCols = [
    { title: '订单号', dataIndex: 'order_no', width: 190, render: (v) => <Text code style={{ fontSize: 11 }}>{v}</Text> },
    { title: '商品', dataIndex: 'product_name', ellipsis: true },
    { title: '金额', dataIndex: 'amount', width: 80, render: (v) => `¥${v ?? '—'}` },
    { title: '状态', dataIndex: 'status', width: 90, render: (v) => <Tag color={v === 'paid' ? 'green' : v === 'pending' ? 'orange' : 'default'}>{v}</Tag> },
    { title: '下单时间', dataIndex: 'created_at', width: 150, render: (v) => <span style={{ fontSize: 12 }}>{fmtDate(v)}</span> },
  ]

  const replyCols = [
    { title: '时间', dataIndex: 'created_at', width: 140, render: (v) => <span style={{ fontSize: 12 }}>{fmtDate(v)}</span> },
    { title: '平台', dataIndex: 'platform', width: 80 },
    { title: '对象', dataIndex: 'peer', width: 110, ellipsis: true },
    { title: '状态', dataIndex: 'status', width: 80, render: (v, r) => <Tooltip title={r.reason || ''}><Tag color={v === 'sent' ? 'green' : 'default'}>{v || '—'}</Tag></Tooltip> },
    { title: '对方消息', dataIndex: 'incoming', ellipsis: true, render: (v) => <span style={{ fontSize: 12 }}>{v || '—'}</span> },
    { title: '回复', dataIndex: 'reply', ellipsis: true, render: (v) => <span style={{ fontSize: 12 }}>{v || '—'}</span> },
  ]

  const logCols = [
    { title: '时间', dataIndex: 'created_at', width: 140, render: (v) => <span style={{ fontSize: 12 }}>{fmtDate(v)}</span> },
    { title: '级别', dataIndex: 'level', width: 70, render: (v) => <Tag color={v === 'error' ? 'red' : v === 'warn' ? 'orange' : 'default'}>{v}</Tag> },
    { title: '类型', dataIndex: 'kind', width: 90 },
    { title: '内容', dataIndex: 'line', ellipsis: true, render: (v) => <span style={{ fontSize: 11 }}>{v}</span> },
  ]

  const auditCols = [
    { title: '时间', dataIndex: 'created_at', width: 145, render: (v) => <span style={{ fontSize: 12 }}>{fmtDate(v)}</span> },
    { title: '动作', dataIndex: 'action', width: 130, render: (v) => <Tag>{v}</Tag> },
    { title: '操作者', key: 'actor', width: 150, ellipsis: true, render: (_, r) => r.actor_email || r.author_email || '—' },
    { title: '详情', dataIndex: 'detail', ellipsis: true, render: (v) => <span style={{ fontSize: 12 }}>{v || '—'}</span> },
  ]

  const bindCols = [
    { title: '渠道', dataIndex: 'channel', width: 100 },
    { title: '账号名', dataIndex: 'account_name' },
    { title: '绑定时间', dataIndex: 'bound_at', width: 160, render: (v) => fmtDate(v) },
  ]

  const usageTotal = data?.usage_total || {}
  const agent = data?.agent
  const settings = data?.settings

  return (
    <Drawer
      open={open}
      onClose={onClose}
      width={980}
      destroyOnClose
      title={
        <Space wrap>
          <Text strong style={{ fontSize: 16 }}>{data?.account || p.email || '账号详情'}</Text>
          {p.nickname && <Text type="secondary">{p.nickname}</Text>}
          {p.role && <Tag color={ROLE_COLOR[p.role] || 'default'}>{ROLE_LABEL[p.role] || p.role}</Tag>}
          {p.active === false ? <Tag color="red">已停用</Tag> : <Tag color="green">正常</Tag>}
        </Space>
      }
      extra={
        <Button icon={<ReloadOutlined />} onClick={load} loading={loading}>
          刷新
        </Button>
      }
    >
      {error && <Alert type="error" showIcon message="读取账号详情失败" description={error} style={{ marginBottom: 12 }} />}
      {loading && !data && <div style={{ color: '#8a94a6', padding: 24 }}>加载中…</div>}

      {data && (
        <Space direction="vertical" size={14} style={{ width: '100%' }}>
          {/* 快捷管理动作 */}
          <Card size="small" title="自由管理该账号">
            <Space wrap size={[8, 8]}>
              <Button size="small" type="primary" icon={<EditOutlined />} onClick={openEdit} disabled={locked}>
                编辑资料 / 状态
              </Button>
              <Button size="small" icon={<ThunderboltOutlined />} onClick={openCompute} disabled={locked}>
                调整算力
              </Button>
              {p.role !== 'author' && (
                <Button size="small" icon={<CalendarOutlined />} onClick={openRenew} disabled={locked}>
                  续费
                </Button>
              )}
              <Button size="small" icon={<KeyOutlined />} onClick={() => { pwdForm.resetFields(); setPwdOpen(true) }} disabled={locked}>
                重置密码
              </Button>
              <Button
                size="small"
                icon={<RobotOutlined />}
                onClick={openAgent}
                disabled={locked}
              >
                模型组
              </Button>
              <Popconfirm
                title="吊销该账号全部设备密钥？"
                description="吊销后客户端在下次心跳会停止服务；可随时恢复。"
                okText="吊销"
                cancelText="取消"
                okButtonProps={{ danger: true }}
                onConfirm={() => revokeDevices(true)}
                disabled={locked}
              >
                <Button size="small" danger icon={<StopOutlined />} loading={acting === 'revoke-on'} disabled={locked}>
                  吊销全部设备
                </Button>
              </Popconfirm>
              <Button size="small" icon={<SafetyCertificateOutlined />} loading={acting === 'revoke-off'} onClick={() => revokeDevices(false)} disabled={locked}>
                恢复设备
              </Button>
              {isAuthor && p.role === 'admin' && (
                <Button size="small" icon={<SafetyCertificateOutlined />} onClick={openSupport}>
                  在保/售后时间
                </Button>
              )}
              {isAuthor && !locked && (
                <Button
                  size="small"
                  icon={<UserSwitchOutlined />}
                  onClick={() => changeRole(p.role === 'admin' ? 'user' : 'admin')}
                >
                  {p.role === 'admin' ? '降为普通用户' : '升为管理员'}
                </Button>
              )}
              {isAuthor && !locked && (
                <Button size="small" danger icon={<DeleteOutlined />} onClick={removeUser}>
                  删除账号
                </Button>
              )}
            </Space>
            {p.active === false && (
              <Alert
                style={{ marginTop: 10 }}
                type="warning"
                showIcon
                message={`已停用${p.disabled_reason ? '：' + p.disabled_reason : ''}`}
                description="在「编辑资料」里打开状态开关即可恢复启用。"
              />
            )}
          </Card>

          {/* 关键指标 */}
          <Row gutter={[12, 12]}>
            <Col xs={12} sm={6}>
              <Card size="small"><Statistic title="算力余额" value={Number(p.compute_balance || 0)} /></Card>
            </Col>
            <Col xs={12} sm={6}>
            </Col>
            <Col xs={12} sm={6}>
              <Card size="small"><Statistic title="服务到期" value={p.role === 'author' ? '不限' : fmtDay(p.plan_expire_at)} suffix={expireDays !== null && p.role !== 'author' ? (expireDays <= 0 ? `已过期 ${-expireDays} 天` : `剩 ${expireDays} 天`) : ''} valueStyle={{ fontSize: 16, color: expireDays !== null && expireDays <= 0 ? '#cf1322' : undefined }} /></Card>
            </Col>
            <Col xs={12} sm={6}>
              <Card size="small"><Statistic title="在线设备 / 历史设备" value={data.online_devices ?? 0} suffix={`/ ${(data.devices || []).length}`} /></Card>
            </Col>
          </Row>

          {/* 基础资料 */}
          <Card size="small" title="基础资料">
            <Descriptions size="small" column={2} bordered>
              <Descriptions.Item label="账号">{data.account || '—'}</Descriptions.Item>
              <Descriptions.Item label="昵称">{p.nickname || '—'}</Descriptions.Item>
              <Descriptions.Item label="角色"><Tag color={ROLE_COLOR[p.role] || 'default'}>{ROLE_LABEL[p.role] || p.role}</Tag></Descriptions.Item>
              <Descriptions.Item label="状态">{p.active === false ? <Tag color="red">已停用</Tag> : <Tag color="green">正常</Tag>}</Descriptions.Item>
              <Descriptions.Item label="手机号">{p.phone || '—'}</Descriptions.Item>
              <Descriptions.Item label="登录邮箱">{p.email || '—'}</Descriptions.Item>
              <Descriptions.Item label="归属上级">
                {p.owner_id ? (data.owner && data.owner !== null ? `${data.owner.nickname || ''} (${data.owner.account || ''}) · ${ROLE_LABEL[data.owner.role] || data.owner.role}` : String(p.owner_id).slice(0, 8) + '…') : (p.role === 'author' ? '作者（最高）' : '无（直营/未归属）')}
              </Descriptions.Item>
              <Descriptions.Item label="名下账号数">{data.sub_count ?? 0}</Descriptions.Item>
              <Descriptions.Item label="注册时间">{fmtDate(p.created_at)}</Descriptions.Item>
              <Descriptions.Item label="最近登录">{fmtDate(p.last_login_at || data.auth?.last_sign_in_at)}</Descriptions.Item>
              <Descriptions.Item label="Auth 创建">{fmtDate(data.auth?.created_at)}</Descriptions.Item>
              <Descriptions.Item label="邮箱确认">{data.auth?.email_confirmed_at ? fmtDate(data.auth.email_confirmed_at) : '未确认'}</Descriptions.Item>
              <Descriptions.Item label="登录白名单">{data.in_whitelist ? <Tag color="green">在名单</Tag> : <Tag>不在名单</Tag>}</Descriptions.Item>
              <Descriptions.Item label="自带密钥">{p.allow_own_key ? <Tag color="blue">允许</Tag> : <Tag>禁止</Tag>}</Descriptions.Item>
              <Descriptions.Item label="可自定价">{p.can_set_price ? <Tag color="gold">是</Tag> : <Tag>否</Tag>}</Descriptions.Item>
              <Descriptions.Item label="算力分成">{p.compute_fraction ?? '—'}</Descriptions.Item>
              <Descriptions.Item label="备注" span={2}>{p.note || '—'}</Descriptions.Item>
              <Descriptions.Item label="停用原因" span={2}>{p.disabled_reason || '—'}</Descriptions.Item>
            </Descriptions>
          </Card>

          {/* 套餐 / 算力 / 在保 */}
          <Card size="small" title="套餐 · 算力 · 在保">
            <Descriptions size="small" column={2} bordered>
              <Descriptions.Item label="套餐开始">{fmtDate(p.plan_started_at)}</Descriptions.Item>
              <Descriptions.Item label="套餐到期">
                {p.role === 'author' ? '不限' : `${fmtDate(p.plan_expire_at)}${expireDays !== null ? (expireDays <= 0 ? `（已过期 ${-expireDays} 天）` : `（剩 ${expireDays} 天）`) : ''}`}
              </Descriptions.Item>
              <Descriptions.Item label="最近支付">{p.plan_last_paid_cents != null ? `¥${(Number(p.plan_last_paid_cents) / 100).toFixed(2)}` : '—'}</Descriptions.Item>
              <Descriptions.Item label="算力余额">{n(p.compute_balance)}</Descriptions.Item>
              <Descriptions.Item label="累计赠送 / 累计消耗">{n(p.compute_granted)} / {n(p.compute_used)}</Descriptions.Item>
              <Descriptions.Item label="售后到期">
                {p.support_until ? `${fmtDay(p.support_until)}${supportDays !== null ? (supportDays <= 0 ? `（已过期 ${-supportDays} 天）` : `（剩 ${supportDays} 天）`) : ''}` : '—'}
              </Descriptions.Item>
              <Descriptions.Item label="服务器在保">{fmtDay(p.server_until)}</Descriptions.Item>
              <Descriptions.Item label="绑定模型组">
                {(() => {
                  const hit = boundProfile(p)
                  if (!hit) {
                    const raw = String(p.agent_model_fast || p.agent_model_deep || '').trim()
                    return raw || '全局默认'
                  }
                  return `${hit.name || '未命名'}${hit.active ? '' : '（未上线）'}`
                })()}
              </Descriptions.Item>
              <Descriptions.Item label="VIP 等级 / 到期">{(p.vip_level || '—') + ' / ' + fmtDay(p.vip_expire_at)}</Descriptions.Item>
            </Descriptions>
          </Card>

          {/* 客户端设置 */}
          <Card size="small" title="客户端 / 智能体设置">
            {agent || settings ? (
              <Descriptions size="small" column={2} bordered>
                <Descriptions.Item label="识图模型">{agent?.vision_model || '—'}</Descriptions.Item>
                <Descriptions.Item label="文本模型">{agent?.text_model || '—'}</Descriptions.Item>
                <Descriptions.Item label="温度 / 最大回复">{agent ? `${agent.temperature ?? '—'} / ${agent.max_tokens ?? '—'}` : '—'}</Descriptions.Item>
                <Descriptions.Item label="打字速度 / 自动发送">{agent ? `${agent.typing_speed ?? '—'} / ${agent.auto_send ? '开' : '关'}` : '—'}</Descriptions.Item>
                <Descriptions.Item label="自带模型密钥">
                  {agent ? <Space size={4}><Tag color={agent.has_vision_key ? 'blue' : 'default'}>识图{agent.has_vision_key ? '有' : '无'}</Tag><Tag color={agent.has_text_key ? 'blue' : 'default'}>文本{agent.has_text_key ? '有' : '无'}</Tag></Space> : '—'}
                </Descriptions.Item>
                <Descriptions.Item label="自定义提示词">{agent?.has_system_prompt ? '已设置' : '未设置'}</Descriptions.Item>
                <Descriptions.Item label="主动消息配置">{agent?.proactive ? JSON.stringify(agent.proactive).slice(0, 80) : '—'}</Descriptions.Item>
                <Descriptions.Item label="最后更新">{fmtDate(agent?.updated_at)}</Descriptions.Item>
                <Descriptions.Item label="客户端 API 地址">{settings?.api_base || '默认'}</Descriptions.Item>
                <Descriptions.Item label="超时 / 截图保留">{settings ? `${settings.response_timeout ?? '—'}s / ${settings.screenshot_retention ?? '—'}天` : '—'}</Descriptions.Item>
                <Descriptions.Item label="日志级别 / 调试">{settings ? `${settings.log_level || '—'} / 调试${settings.debug_log ? '开' : '关'}` : '—'}</Descriptions.Item>
                <Descriptions.Item label="远程追踪">{settings ? (settings.remote_trace ? '开' : '关') : '—'}</Descriptions.Item>
              </Descriptions>
            ) : (
              <Text type="secondary">该账号还没有客户端/智能体设置记录</Text>
            )}
          </Card>

          {/* 设备与租约 */}
          <Card size="small" title={`在线设备与密钥租约（在线 ${data.online_devices ?? 0}）`}>
            <Paragraph type="secondary" style={{ fontSize: 12, marginBottom: 8 }}>最近 10 条密钥租约</Paragraph>
            <Table rowKey={(r, i) => `${r.device_id}-${i}`} size="small" columns={leaseCols} dataSource={data.leases || []} pagination={false} locale={{ emptyText: '暂无租约记录' }} scroll={{ x: 760 }} />
            <Paragraph type="secondary" style={{ fontSize: 12, margin: '12px 0 8px' }}>登录过的设备</Paragraph>
            <Table rowKey={(r, i) => `${r.device_id}-${i}`} size="small" columns={deviceCols} dataSource={data.devices || []} pagination={false} locale={{ emptyText: '暂无设备记录' }} scroll={{ x: 700 }} />
          </Card>

          {/* 用量与算力流水 */}
          <Card size="small" title="模型用量与算力流水">
            <Space size={24} wrap style={{ marginBottom: 10 }}>
              <Text>累计调用：<Text strong>{n(usageTotal.calls)}</Text> 次</Text>
              <Text>输入 Tokens：<Text strong>{n(usageTotal.tokens_in)}</Text></Text>
              <Text>输出 Tokens：<Text strong>{n(usageTotal.tokens_out)}</Text></Text>
              <Text>累计成本(μ)：<Text strong>{n(usageTotal.cost_micro)}</Text></Text>
            </Space>
            <Paragraph type="secondary" style={{ fontSize: 12, marginBottom: 6 }}>近 14 天每日用量</Paragraph>
            <Table rowKey="day" size="small" columns={usageDailyCols} dataSource={data.usage_daily || []} pagination={false} locale={{ emptyText: '近 14 天无调用' }} scroll={{ x: 620 }} />
            <Paragraph type="secondary" style={{ fontSize: 12, margin: '12px 0 6px' }}>近 30 天按模型/渠道汇总</Paragraph>
            <Table rowKey={(r, i) => `${r.model}-${r.channel}-${i}`} size="small" columns={usageModelCols} dataSource={data.usage_models || []} pagination={false} locale={{ emptyText: '无记录' }} scroll={{ x: 640 }} />
            <Paragraph type="secondary" style={{ fontSize: 12, margin: '12px 0 6px' }}>最近 20 条算力流水</Paragraph>
            <Table rowKey={(r, i) => `${r.created_at}-${i}`} size="small" columns={computeCols} dataSource={data.compute_logs || []} pagination={false} locale={{ emptyText: '暂无算力流水' }} scroll={{ x: 700 }} />
          </Card>

          {/* 订单 */}
          <Card size="small" title={`订单（${(data.orders || []).length}）`}>
            <Table rowKey="id" size="small" columns={orderCols} dataSource={data.orders || []} pagination={false} locale={{ emptyText: '暂无订单' }} scroll={{ x: 700 }} />
          </Card>

          {/* 回复记录 + 客户端日志 */}
          <Card size="small" title={`最近回复记录（累计 ${data.reply_total ?? 0} 条）`}>
            <Table rowKey="id" size="small" columns={replyCols} dataSource={data.reply_logs || []} pagination={false} locale={{ emptyText: '暂无回复记录' }} scroll={{ x: 860 }} />
            <Paragraph type="secondary" style={{ fontSize: 12, margin: '12px 0 6px' }}>最近 12 条客户端日志</Paragraph>
            <Table rowKey={(r, i) => `${r.created_at}-${i}`} size="small" columns={logCols} dataSource={data.client_logs || []} pagination={false} locale={{ emptyText: '暂无客户端日志' }} scroll={{ x: 760 }} />
          </Card>

          {/* 绑定渠道 + 审计 */}
          <Card size="small" title={`渠道绑定（${(data.bindings || []).length}）`}>
            <Table rowKey="id" size="small" columns={bindCols} dataSource={data.bindings || []} pagination={false} locale={{ emptyText: '暂无渠道绑定' }} />
            <Paragraph type="secondary" style={{ fontSize: 12, margin: '12px 0 6px' }}>
              <HistoryOutlined /> 最近 20 条操作审计
            </Paragraph>
            <Table rowKey={(r, i) => `${r.created_at}-${i}`} size="small" columns={auditCols} dataSource={data.audit || []} pagination={false} locale={{ emptyText: '暂无审计记录' }} scroll={{ x: 720 }} />
          </Card>
        </Space>
      )}

      {/* 编辑资料 */}
      <Modal
        open={editOpen}
        title={`编辑资料 · ${data?.account || ''}`}
        onCancel={() => setEditOpen(false)}
        onOk={submitEdit}
        confirmLoading={saving}
        okText="保存"
        cancelText="取消"
        width={620}
        destroyOnClose
      >
        <Form form={editForm} layout="vertical" style={{ marginTop: 12 }}>
          <Space style={{ display: 'flex' }} size={16}>
            <Form.Item name="nickname" label="昵称" style={{ flex: 1 }}>
              <Input placeholder="昵称" />
            </Form.Item>
            <Form.Item name="phone" label="手机号" style={{ flex: 1 }}>
              <Input placeholder="选填" />
            </Form.Item>
          </Space>
          <Form.Item name="plan_expire" label="服务到期时间">
            <DatePicker showTime style={{ width: '100%' }} format="YYYY-MM-DD HH:mm" />
          </Form.Item>
          <Space style={{ display: 'flex' }} size={24}>
            <Form.Item name="active" label="启用状态" valuePropName="checked">
              <Switch checkedChildren="启用" unCheckedChildren="停用" />
            </Form.Item>
            <Form.Item name="allow_own_key" label="允许自带密钥" valuePropName="checked">
              <Switch checkedChildren="允许" unCheckedChildren="禁止" />
            </Form.Item>
          </Space>
          <Form.Item name="note" label="备注">
            <Input.TextArea rows={2} placeholder="客户名、特殊说明等" />
          </Form.Item>
        </Form>
      </Modal>

      {/* 调整算力 */}
      <Modal
        open={computeOpen}
        title={`调整算力 · ${data?.account || ''}`}
        onCancel={() => setComputeOpen(false)}
        onOk={submitCompute}
        confirmLoading={saving}
        okText="确认调整"
        cancelText="取消"
        destroyOnClose
      >
        <Alert style={{ marginBottom: 12 }} type="info" showIcon message={`当前余额：${n(p.compute_balance)}`} />
        <Form form={computeForm} layout="vertical">
          <Form.Item name="delta" label="变动数量（正数增加，负数扣减）" rules={[{ required: true, message: '请填数量' }]}>
            <InputNumber style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="note" label="备注">
            <Input placeholder="选填" />
          </Form.Item>
        </Form>
      </Modal>

      {/* 续费 */}
      <Modal
        open={renewOpen}
        title={`续费 · ${data?.account || ''}`}
        onCancel={() => setRenewOpen(false)}
        onOk={submitRenew}
        confirmLoading={saving}
        okText="确认续费"
        cancelText="取消"
        destroyOnClose
      >
        <Form form={renewForm} layout="vertical">
          <Form.Item name="days" label="续费天数" extra="未到期从原到期日往后加；已过期从现在算" rules={[{ required: true, message: '请填天数' }]}>
            <InputNumber min={1} max={3650} style={{ width: '100%' }} />
          </Form.Item>
        </Form>
      </Modal>

      {/* 重置密码 */}
      <Modal
        open={pwdOpen}
        title={`重置密码 · ${data?.account || ''}`}
        onCancel={() => setPwdOpen(false)}
        onOk={submitPwd}
        confirmLoading={saving}
        okText="重置"
        cancelText="取消"
        destroyOnClose
      >
        <Form form={pwdForm} layout="vertical">
          <Form.Item name="password" label="新密码" rules={[{ required: true, message: '请填新密码' }, { min: 8, message: '至少 8 位' }]}>
            <Input.Password placeholder="至少 8 位" autoComplete="new-password" />
          </Form.Item>
        </Form>
      </Modal>

      {/* 在保时间 */}
      <Modal
        open={supportOpen}
        title={`在保 / 售后时间 · ${p.nickname || data?.account || ''}`}
        onCancel={() => setSupportOpen(false)}
        onOk={submitSupport}
        confirmLoading={saving}
        okText="保存"
        cancelText="取消"
        destroyOnClose
      >
        <Form form={supportForm} layout="vertical">
          <Form.Item name="support" label="售后到期">
            <DatePicker showTime style={{ width: '100%' }} format="YYYY-MM-DD HH:mm" />
          </Form.Item>
          <Form.Item name="server" label="服务器在保到期">
            <DatePicker showTime style={{ width: '100%' }} format="YYYY-MM-DD HH:mm" />
          </Form.Item>
        </Form>
      </Modal>

      {/* 绑定模型组 */}
      <Modal
        open={agentOpen}
        title={`绑定模型组 · ${data?.account || ''}`}
        onCancel={() => setAgentOpen(false)}
        onOk={submitAgent}
        confirmLoading={saving}
        okText="保存"
        cancelText="取消"
        destroyOnClose
      >
        <Form form={agentForm} layout="vertical">
          <Form.Item
            name="profile_id"
            label="模型组"
            extra="绑定后该账号的快速/深度模式共用这套模型组；留空使用全局默认模型，客户端下次取密钥生效"
          >
            <Select options={profileOptions} placeholder="选择模型组" allowClear />
          </Form.Item>
        </Form>
      </Modal>
    </Drawer>
  )
}

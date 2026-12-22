// 在线设备监控 —— 作者看全部，管理员看自己名下
import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Alert,
  App,
  Badge,
  Button,
  Card,
  Col,
  Popconfirm,
  Row,
  Segmented,
  Space,
  Statistic,
  Table,
  Tag,
  Tooltip,
  Typography,
} from 'antd'
import { DisconnectOutlined, ReloadOutlined, SafetyCertificateOutlined, StopOutlined } from '@ant-design/icons'
import { ROLE_COLOR, ROLE_LABEL, modelAdmin, userAdmin } from '../lib/adminApi'
import { isAuthorAccount } from '../lib/roles'
import { supabase } from '../lib/supabase'

const { Text } = Typography

function fmtDate(v) {
  if (!v) return '-'
  try {
    return new Date(v).toLocaleString('zh-CN', { hour12: false })
  } catch {
    return String(v)
  }
}

function ago(v) {
  if (!v) return '从未'
  const ms = Date.now() - Date.parse(v)
  if (!Number.isFinite(ms)) return '-'
  const s = Math.floor(ms / 1000)
  if (s < 60) return `${s} 秒前`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m} 分钟前`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h} 小时前`
  return `${Math.floor(h / 24)} 天前`
}

export default function DevicePanel() {
  const { message } = App.useApp()
  const [loading, setLoading] = useState(true)
  const [devices, setDevices] = useState([])
  const [summary, setSummary] = useState({ online: 0, total: 0, window_seconds: 900 })
  const [filter, setFilter] = useState('online')
  const [error, setError] = useState('')

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true)
    setError('')
    try {
      const res = await modelAdmin('devices', { limit: 300 })
      setDevices(res.devices || [])
      setSummary({
        online: res.online ?? 0,
        total: res.total ?? 0,
        window_seconds: res.window_seconds ?? 900,
      })
    } catch (e) {
      setError(e.message || String(e))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
    // 30 秒静默刷新，后台不需要手动点
    const timer = setInterval(() => load(true), 30_000)
    return () => clearInterval(timer)
  }, [load])

  const filtered = useMemo(() => {
    if (filter === 'online') return devices.filter((d) => d.online)
    if (filter === 'offline') return devices.filter((d) => !d.online && !d.revoked)
    if (filter === 'revoked') return devices.filter((d) => d.revoked)
    return devices
  }, [devices, filter])

  const revokeLease = async (row) => {
    if (isAuthorAccount(row)) {
      message.warning('作者账号受保护，管理员不能操作')
      return
    }
    try {
      const res = await modelAdmin('revoke_user', { user_id: row.user_id })
      message.success(res.message || '已吊销')
      load(true)
    } catch (e) {
      message.error(e.message || '吊销失败')
    }
  }

  // 恢复该用户全部设备授权（租约 revoked=true 的行）；下一次心跳（≤30 秒）自动恢复
  const restoreLease = async (row) => {
    if (isAuthorAccount(row)) {
      message.warning('作者账号受保护，管理员不能操作')
      return
    }
    try {
      const { data, error: e } = await supabase.rpc('ym_staff_revoke_user_devices', {
        p_user: row.user_id,
        p_revoke: false,
      })
      if (e) throw e
      message.success(data?.message || '已恢复')
      load(true)
    } catch (e) {
      message.error(e.message || '恢复失败')
    }
  }

  const disableAccount = async (row) => {
    if (isAuthorAccount(row)) {
      message.warning('作者账号受保护，管理员不能操作')
      return
    }
    try {
      const res = await userAdmin('set_active', {
        user_id: row.user_id,
        active: false,
        reason: '作者后台风控停用',
      })
      message.success(res.message || '已停用')
      load(true)
    } catch (e) {
      message.error(e.message || '停用失败')
    }
  }

  const columns = [
    {
      title: '账号',
      dataIndex: 'nickname',
      width: 170,
      render: (v, row) => (
        <Space direction="vertical" size={0}>
          <Space size={4}>
            <Text strong>{v || row.email || '未命名'}</Text>
            <Tag color={ROLE_COLOR[row.role] || 'default'}>
              {ROLE_LABEL[row.role] || row.role}
            </Tag>
            {isAuthorAccount(row) && <Tag color="gold">受保护</Tag>}
          </Space>
          {!row.account_active && <Tag color="red">账号已停用</Tag>}
        </Space>
      ),
    },
    {
      title: '状态',
      dataIndex: 'online',
      width: 100,
      render: (v, row) => {
        if (row.revoked) return <Badge status="default" text="已吊销" />
        if (v) return <Badge status="processing" text="在线" />
        return <Badge status="warning" text="离线" />
      },
    },
    {
      title: '设备',
      dataIndex: 'device_id',
      width: 200,
      render: (v, row) => (
        <Space direction="vertical" size={0}>
          <Text style={{ fontFamily: 'monospace', fontSize: 12 }}>{v ? String(v).slice(0, 16) : '未上报'}</Text>
          <Text type="secondary" style={{ fontSize: 11 }}>
            {row.device_hint || '-'}
          </Text>
        </Space>
      ),
    },
    {
      title: '最后心跳',
      dataIndex: 'last_seen_at',
      width: 150,
      sorter: (a, b) => Date.parse(a.last_seen_at || 0) - Date.parse(b.last_seen_at || 0),
      render: (v) => (
        <Tooltip title={fmtDate(v)}>
          <Text type={v ? undefined : 'secondary'}>{ago(v)}</Text>
        </Tooltip>
      ),
    },
    {
      title: '心跳次数',
      dataIndex: 'heartbeat_count',
      width: 100,
      align: 'right',
      render: (v) => <Text>{Number(v) || 0}</Text>,
    },
    {
      title: '租约到期',
      dataIndex: 'expires_at',
      width: 165,
      render: (v) => <Text type="secondary" style={{ fontSize: 12 }}>{fmtDate(v)}</Text>,
    },
    {
      title: '操作',
      width: 200,
      fixed: 'right',
      render: (_, row) => {
        const protectedAuthor = isAuthorAccount(row)
        if (protectedAuthor) return <Tag color="gold">作者账号受保护</Tag>
        return (
          <Space size={4} wrap>
            {row.revoked ? (
              <Popconfirm
                title="恢复该用户的设备授权？"
                description="恢复后下一次心跳（≤30 秒）自动恢复正常使用"
                okText="恢复"
                cancelText="取消"
                onConfirm={() => restoreLease(row)}
              >
                <Button size="small" icon={<SafetyCertificateOutlined />}>
                  恢复授权
                </Button>
              </Popconfirm>
            ) : (
              <Popconfirm
                title="吊销该用户的密钥？"
                description="下一次心跳就会失败，客户端立即停引擎"
                okText="吊销"
                okButtonProps={{ danger: true }}
                cancelText="取消"
                onConfirm={() => revokeLease(row)}
              >
                <Button size="small" icon={<DisconnectOutlined />}>
                  吊销密钥
                </Button>
              </Popconfirm>
            )}
            <Popconfirm
              title="停用该账号？"
              description="账号无法再登录，密钥同时作废"
              okText="停用"
              okButtonProps={{ danger: true }}
              cancelText="取消"
              onConfirm={() => disableAccount(row)}
              disabled={!row.account_active}
            >
              <Button size="small" danger icon={<StopOutlined />} disabled={!row.account_active}>
                封号
              </Button>
            </Popconfirm>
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
        message="无法加载设备列表"
        description={
          <Space direction="vertical">
            <Text>{error}</Text>
            <Button size="small" onClick={() => load()}>
              重试
            </Button>
          </Space>
        }
      />
    )
  }

  const onlineMin = Math.round((summary.window_seconds || 900) / 60)

  return (
    <Space direction="vertical" size={16} style={{ width: '100%' }}>
      <Row gutter={[16, 16]}>
        <Col xs={12} sm={8}>
          <Card size="small">
            <Statistic
              title="当前在线"
              value={summary.online}
              valueStyle={{ color: '#1677ff' }}
              suffix={`/ ${summary.total}`}
            />
          </Card>
        </Col>
        <Col xs={12} sm={8}>
          <Card size="small">
            <Statistic title="租约总数" value={summary.total} />
          </Card>
        </Col>
        <Col xs={24} sm={8}>
          <Card size="small">
            <Statistic title="在线判定窗口" value={onlineMin} suffix="分钟" />
          </Card>
        </Col>
      </Row>

      <Alert
        type="info"
        showIcon
        message={`${onlineMin} 分钟内有过心跳即视为在线`}
        description={
          <Text type="secondary" style={{ fontSize: 12 }}>
            吊销密钥后，客户端在下一轮心跳（默认 5 分钟）拿到拒绝，随即停引擎并清除内存密钥。
            封号会让账号无法再登录，也会连带作废现有密钥。
          </Text>
        }
      />

      <Card
        size="small"
        title="设备与租约"
        extra={
          <Space wrap>
            <Segmented
              size="small"
              value={filter}
              onChange={setFilter}
              options={[
                { label: `在线 ${devices.filter((d) => d.online).length}`, value: 'online' },
                { label: '离线', value: 'offline' },
                { label: '已吊销', value: 'revoked' },
                { label: '全部', value: 'all' },
              ]}
            />
            <Button icon={<ReloadOutlined />} onClick={() => load()} loading={loading}>
              刷新
            </Button>
          </Space>
        }
      >
        <Table
          rowKey="lease_id"
          size="small"
          loading={loading}
          columns={columns}
          dataSource={filtered}
          scroll={{ x: 1150 }}
          pagination={{ pageSize: 20, showSizeChanger: false, showTotal: (t) => `共 ${t} 条` }}
        />
      </Card>
    </Space>
  )
}

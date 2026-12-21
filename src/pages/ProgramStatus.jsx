import React, { useEffect, useMemo, useState, useCallback } from 'react'
import { Card, Table, Tag, Button, Space, Statistic, Row, Col, Alert, App, Tooltip, Popconfirm, Segmented, Input } from 'antd'
import {
  ReloadOutlined,
  DesktopOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  ClockCircleOutlined,
  StopOutlined,
  DisconnectOutlined,
  UndoOutlined,
} from '@ant-design/icons'
import dayjs from 'dayjs'
import { supabase } from '../lib/supabase'
import { isAuthorAccount } from '../lib/roles'
import StaffHeader from '../components/StaffHeader'

/** 程序运行状态：普通用户看自己的客户端；作者/管理员看全网 */
export default function ProgramStatus({ staff = false }) {
  const { message } = App.useApp()
  const [isAuthor, setIsAuthor] = useState(false)
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  // 默认只看最近 24 小时：这张表被多个产品共用，全量有几百条历史设备
  const [scope, setScope] = useState('recent')
  const [keyword, setKeyword] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const rpc = staff ? 'ym_staff_devices' : 'ym_my_devices'
      const { data, error: rpcError } = await supabase.rpc(rpc)
      if (rpcError) throw rpcError
      setRows(Array.isArray(data) ? data : [])
    } catch (e) {
      setError(e?.message || String(e))
      setRows([])
    } finally {
      setLoading(false)
    }
  }, [staff])

  useEffect(() => {
    supabase.rpc('ym_is_author').then(({ data }) => setIsAuthor(data === true))
    load()
    // 状态页每 20 秒自动刷新，心跳是 30 秒一次，够用
    const timer = setInterval(load, 20000)
    return () => clearInterval(timer)
  }, [load])

  const setRevoke = async (row, revoke) => {
    if (isAuthorAccount(row)) {
      message.warning('作者账号受保护，管理员不能操作')
      return
    }
    try {
      const { data, error: rpcError } = await supabase.rpc('ym_staff_revoke_device', {
        p_device_id: row.device_id,
        p_revoke: revoke,
      })
      if (rpcError) throw rpcError
      message.success(data?.message || (revoke ? '已吊销' : '已恢复'))
      load()
    } catch (e) {
      message.error(e?.message || '操作失败')
    }
  }

  const statusColor = {
    在线: 'green',
    离线: 'orange',
    已过期: 'red',
    已吊销: 'red',
    未连接: 'default',
  }

  const appLabel = {
    wechat: '微信',
    wework: '企业微信',
    douyin: '抖音',
    xiaohongshu: '小红书',
    tiktok: 'TikTok',
    boss: 'BOSS 直聘',
    qianniu: '千牛',
    whatsapp: 'WhatsApp',
  }

  const phaseLabel = {
    STOPPED: '已停止',
    STARTING: '启动中',
    SWITCHING_UNREAD: '检测未读',
    CAPTURING_CURRENT_CHAT: '截取聊天',
    RESPONSE_ACTIVE: '生成回复',
    EXECUTING: '发送中',
    POLLING: '轮询中',
  }

  // 不依赖 dayjs 的 relativeTime 插件（项目没注册），自己算相对时间
  const fromNow = (v) => {
    const sec = Math.max(0, Math.floor((Date.now() - new Date(v).getTime()) / 1000))
    if (sec < 60) return `${sec} 秒前`
    if (sec < 3600) return `${Math.floor(sec / 60)} 分钟前`
    if (sec < 86400) return `${Math.floor(sec / 3600)} 小时前`
    return `${Math.floor(sec / 86400)} 天前`
  }

  // 列表过滤：默认只留最近 24 小时有动静的，避免几百条历史设备把当前在线挤下去
  const visible = useMemo(() => {
    const dayAgo = Date.now() - 24 * 3600 * 1000
    let list = rows
    if (scope === 'online') list = list.filter((r) => r.status === '在线')
    else if (scope === 'recent')
      list = list.filter((r) => r.last_seen_at && new Date(r.last_seen_at).getTime() >= dayAgo)
    else if (scope === 'revoked') list = list.filter((r) => r.revoked)
    const kw = keyword.trim().toLowerCase()
    if (kw) {
      list = list.filter((r) =>
        [r.email, r.nickname, r.device_id, r.device_hint, r.window_title, r.last_action]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(kw)),
      )
    }
    return list
  }, [rows, scope, keyword])

  const online = rows.filter((r) => r.status === '在线').length
  const offline = rows.filter((r) => r.status === '离线').length
  const totalHeartbeat = rows.reduce((s, r) => s + (Number(r.heartbeat_count) || 0), 0)

  const columns = [
    ...(staff
      ? [
          {
            title: '账号',
            dataIndex: 'email',
            width: 190,
            render: (v, r) => (
              <div>
                <div style={{ fontSize: 12 }}>{v || r.nickname || '—'}</div>
                <div style={{ fontSize: 11, color: '#8a94a6' }}>
                  {r.role === 'author' ? '作者' : r.role === 'admin' ? '管理员' : '用户'}
                </div>
              </div>
            ),
          },
        ]
      : []),
    {
      title: '设备',
      dataIndex: 'device_id',
      width: 130,
      render: (v, r) => (
        <Tooltip title={v || ''}>
          <span style={{ fontFamily: 'monospace', fontSize: 12, whiteSpace: 'nowrap' }}>
            {(v || '—').slice(0, 12)}
          </span>
        </Tooltip>
      ),
    },
    {
      title: '状态',
      dataIndex: 'status',
      width: 90,
      render: (v) => <Tag color={statusColor[v] || 'default'}>{v || '未知'}</Tag>,
    },
    {
      title: '最近心跳',
      dataIndex: 'last_seen_at',
      width: 150,
      render: (v) =>
        v ? (
          <span style={{ fontSize: 12 }}>
            {dayjs(v).format('MM-DD HH:mm:ss')}
            <div style={{ fontSize: 11, color: '#8a94a6' }}>
              {fromNow(v)}
            </div>
          </span>
        ) : (
          '—'
        ),
    },
    {
      title: '当前应用',
      dataIndex: 'last_app_type',
      width: 90,
      render: (v) => appLabel[v] || v || '—',
    },
    {
      title: '引擎阶段',
      dataIndex: 'last_phase',
      width: 100,
      render: (v) => (v ? <Tag color={v === 'STOPPED' ? 'default' : 'processing'}>{phaseLabel[v] || v}</Tag> : '—'),
    },
    {
      title: '最后动作',
      dataIndex: 'last_action',
      width: 220,
      ellipsis: true,
      render: (v) => v || '—',
    },
    {
      title: '最后错误',
      dataIndex: 'last_error',
      width: 220,
      ellipsis: true,
      render: (v) => (v ? <span style={{ color: '#cf1322' }}>{v}</span> : '—'),
    },
    {
      title: '客户端版本',
      dataIndex: 'client_version',
      width: 100,
      render: (v) => (v ? `v${String(v).replace(/^v/, '')}` : '—'),
    },
    {
      title: '状态更新',
      dataIndex: 'status_updated_at',
      width: 130,
      render: (v) => (v ? fromNow(v) : '—'),
    },
    {
      title: '心跳次数',
      dataIndex: 'heartbeat_count',
      width: 90,
      render: (v) => Number(v) || 0,
    },
    {
      title: '窗口标题',
      dataIndex: 'window_title',
      width: 160,
      ellipsis: true,
      render: (v) => v || '—',
    },
    {
      title: '密钥到期',
      dataIndex: 'expires_at',
      width: 150,
      render: (v) => (v ? dayjs(v).format('MM-DD HH:mm:ss') : '—'),
    },
    ...(staff
      ? [
          {
            title: '限制',
            key: 'action',
            width: 120,
            fixed: 'right',
            render: (_, r) => {
              if (isAuthorAccount(r)) {
                return <Tag color="gold">作者账号受保护</Tag>
              }
              return r.revoked ? (
                <Popconfirm
                  title="恢复该设备授权？"
                  description="客户端下次心跳后即可继续使用。"
                  okText="恢复"
                  cancelText="取消"
                  onConfirm={() => setRevoke(r, false)}
                >
                  <Button size="small" type="link" icon={<UndoOutlined />}>
                    恢复
                  </Button>
                </Popconfirm>
              ) : (
                <Popconfirm
                  title="吊销该设备授权？"
                  description="客户端 30 秒内停止识别与回复，需恢复才能继续用。"
                  okText="吊销"
                  cancelText="取消"
                  okButtonProps={{ danger: true }}
                  onConfirm={() => setRevoke(r, true)}
                >
                  <Button size="small" type="link" danger icon={<DisconnectOutlined />}>
                    吊销
                  </Button>
                </Popconfirm>
              )
            },
          },
        ]
      : []),
  ]

  return (
    <div>
      <StaffHeader
        isAuthor={staff && isAuthor}
        title={staff ? '程序运行状态' : '我的客户端运行状态'}
        subtitle="当前谁在用、用的哪个程序、引擎在干什么"
      />
      <div style={{ padding: 24 }}>
      <Row gutter={16} style={{ marginBottom: 16 }}>
        <Col span={6}>
          <Card size="small">
            <Statistic
              title="客户端总数"
              value={rows.length}
              prefix={<DesktopOutlined />}
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card size="small">
            <Statistic
              title="当前在线"
              value={online}
              prefix={<CheckCircleOutlined />}
              valueStyle={{ color: '#3f8600' }}
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card size="small">
            <Statistic
              title="离线"
              value={offline}
              prefix={<CloseCircleOutlined />}
              valueStyle={{ color: '#cf7800' }}
            />
          </Card>
        </Col>
        <Col span={6}>
          <Card size="small">
            <Statistic
              title="累计心跳"
              value={totalHeartbeat}
              prefix={<ClockCircleOutlined />}
            />
          </Card>
        </Col>
      </Row>

      <Card
        title={staff ? '全网客户端运行状态' : '我的客户端运行状态'}
        extra={
          <Space>
            <Segmented
              value={scope}
              onChange={setScope}
              options={[
                { label: '最近24小时', value: 'recent' },
                { label: '在线', value: 'online' },
                { label: '已吊销', value: 'revoked' },
                { label: '全部', value: 'all' },
              ]}
            />
            <Input
              allowClear
              placeholder="搜账号 / 设备 / 窗口"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              style={{ width: 190 }}
            />
            <Button icon={<ReloadOutlined />} onClick={load} loading={loading}>
              刷新
            </Button>
          </Space>
        }
      >
        {error && (
          <Alert
            type="error"
            showIcon
            message="读取失败"
            description={error}
            style={{ marginBottom: 12 }}
          />
        )}
        {!error && rows.length === 0 && !loading && (
          <Alert
            type="info"
            showIcon
            icon={<StopOutlined />}
            message="暂无运行记录"
            description="在客户端登录并启动引擎后，这里会显示设备、在线状态、当前应用、引擎阶段、最后动作/错误和心跳记录。"
          />
        )}
        {!error && rows.length > 0 && visible.length === 0 && (
          <Alert
            type="info"
            showIcon
            message="当前筛选没有记录"
            description={`共 ${rows.length} 条设备记录，切到「全部」可以看到历史设备。`}
            style={{ marginBottom: 12 }}
          />
        )}
        <Table
          rowKey={(r) => `${r.device_id || 'x'}-${r.issued_at || ''}`}
          columns={columns}
          dataSource={visible}
          loading={loading}
          pagination={{ pageSize: 20, size: 'small', showSizeChanger: false }}
          size="small"
          scroll={{ x: 1380 }}
        />
      </Card>
      </div>
    </div>
  )
}

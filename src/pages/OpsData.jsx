import React, { useCallback, useEffect, useState } from 'react'
import {
  Alert,
  App,
  Button,
  Card,
  DatePicker,
  Input,
  Select,
  Space,
  Table,
  Tabs,
  Tag,
  Typography,
} from 'antd'
import {
  ReloadOutlined,
  SearchOutlined,
  ThunderboltOutlined,
  DesktopOutlined,
  WalletOutlined,
} from '@ant-design/icons'
import dayjs from 'dayjs'
import { supabase } from '../lib/supabase'

const { Text } = Typography
const { RangePicker } = DatePicker

function fmt(value) {
  if (!value) return '-'
  try {
    return dayjs(value).format('YYYY-MM-DD HH:mm:ss')
  } catch {
    return String(value)
  }
}

/** 账号短显示：优先昵称，其次邮箱，最后截断 id */
function who(row) {
  return row?.nickname || row?.email || (row?.user_id ? String(row.user_id).slice(0, 8) + '…' : '-')
}

/**
 * 运营数据：作者/管理员专用。
 * 三项数据全部来自真实云端 RPC（security definer，函数内二次鉴权）：
 *   - admin_user_models()        用户当前选用的模型
 *   - admin_client_logs(...)     客户端运行日志（59893+ 条真实数据）
 *   - admin_compute_detail(...)  全局算力扣费明细（带客户邮箱）
 * 任何一项读不到都会明确显示错误，不拿空表或假数据冒充。
 */
export default function OpsData() {
  const { message } = App.useApp()

  const [models, setModels] = useState([])
  const [modelsErr, setModelsErr] = useState('')
  const [modelsLoading, setModelsLoading] = useState(false)

  const [logs, setLogs] = useState([])
  const [logsTotal, setLogsTotal] = useState(0)
  const [logsErr, setLogsErr] = useState('')
  const [logsLoading, setLogsLoading] = useState(false)
  const [logKind, setLogKind] = useState('')
  const [logLevel, setLogLevel] = useState('')
  const [logQuery, setLogQuery] = useState('')
  const [logRange, setLogRange] = useState(null)

  const [compute, setCompute] = useState([])
  const [computeErr, setComputeErr] = useState('')
  const [computeLoading, setComputeLoading] = useState(false)

  const loadModels = useCallback(async () => {
    setModelsLoading(true)
    setModelsErr('')
    try {
      const { data, error } = await supabase.rpc('admin_user_models')
      if (error) {
        setModelsErr(error.message || '读取失败')
        setModels([])
      } else {
        setModels(Array.isArray(data) ? data : [])
      }
    } catch (e) {
      setModelsErr(String(e))
      setModels([])
    } finally {
      setModelsLoading(false)
    }
  }, [])

  const loadLogs = useCallback(async () => {
    setLogsLoading(true)
    setLogsErr('')
    try {
      const payload = { p_limit: 200 }
      if (logKind) payload.p_kind = logKind
      if (logLevel) payload.p_level = logLevel
      if (logQuery.trim()) payload.p_q = logQuery.trim()
      if (logRange && logRange[0]) payload.p_from = logRange[0].startOf('day').toISOString()
      if (logRange && logRange[1]) payload.p_to = logRange[1].endOf('day').toISOString()
      const { data, error } = await supabase.rpc('admin_client_logs', payload)
      if (error) {
        setLogsErr(error.message || '读取失败')
        setLogs([])
        setLogsTotal(0)
      } else {
        setLogs(Array.isArray(data?.items) ? data.items : [])
        setLogsTotal(Number(data?.total) || 0)
      }
    } catch (e) {
      setLogsErr(String(e))
      setLogs([])
      setLogsTotal(0)
    } finally {
      setLogsLoading(false)
    }
  }, [logKind, logLevel, logQuery, logRange])

  const loadCompute = useCallback(async () => {
    setComputeLoading(true)
    setComputeErr('')
    try {
      const { data, error } = await supabase.rpc('admin_compute_detail', { p_limit: 200 })
      if (error) {
        setComputeErr(error.message || '读取失败')
        setCompute([])
      } else {
        setCompute(Array.isArray(data) ? data : [])
      }
    } catch (e) {
      setComputeErr(String(e))
      setCompute([])
    } finally {
      setComputeLoading(false)
    }
  }, [])

  useEffect(() => {
    loadModels()
    loadLogs()
    loadCompute()
    // 仅在首次挂载时加载；筛选条件用各自的“查询”按钮触发
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const modelColumns = [
    { title: '客户', key: 'who', render: (_, r) => who(r), width: 200 },
    { title: '邮箱', dataIndex: 'email', key: 'email', ellipsis: true },
    { title: '当前模型', dataIndex: 'model_id', key: 'model_id', render: (v) => <Text code>{v || '-'}</Text> },
    {
      title: '模式',
      dataIndex: 'mode',
      key: 'mode',
      width: 90,
      render: (v) => <Tag color={v === 'think' ? 'purple' : 'blue'}>{v || 'fast'}</Tag>,
    },
    { title: '更新时间', dataIndex: 'updated_at', key: 'updated_at', width: 180, render: fmt },
  ]

  const logColumns = [
    { title: '时间', dataIndex: 'created_at', key: 'created_at', width: 180, render: fmt },
    { title: '客户', key: 'who', width: 160, render: (_, r) => who(r) },
    {
      title: '级别',
      dataIndex: 'level',
      key: 'level',
      width: 80,
      render: (v) => (
        <Tag color={v === 'error' ? 'red' : v === 'warn' ? 'orange' : 'default'}>{v || '-'}</Tag>
      ),
    },
    { title: '类型', dataIndex: 'kind', key: 'kind', width: 110, render: (v) => v || '-' },
    { title: '设备', dataIndex: 'device_id', key: 'device_id', width: 150, render: (v) => (v ? String(v).slice(0, 12) + '…' : '-') },
    { title: '内容', dataIndex: 'line', key: 'line', ellipsis: true },
  ]

  const computeColumns = [
    { title: '时间', dataIndex: 'created_at', key: 'created_at', width: 180, render: fmt },
    { title: '客户', key: 'who', width: 180, render: (_, r) => who(r) },
    {
      title: '变动',
      dataIndex: 'delta',
      key: 'delta',
      width: 100,
      render: (v) => (
        <Text style={{ color: Number(v) < 0 ? '#cf1322' : '#2e7d32', fontWeight: 600 }}>
          {Number(v) > 0 ? '+' : ''}{v}
        </Text>
      ),
    },
    { title: '变动后余额', dataIndex: 'balance_after', key: 'balance_after', width: 110 },
    { title: '原因', dataIndex: 'reason', key: 'reason', width: 140, render: (v) => <Tag>{v || '-'}</Tag> },
    { title: '说明', dataIndex: 'note', key: 'note', ellipsis: true, render: (v) => v || '-' },
    { title: '操作人角色', dataIndex: 'actor_role', key: 'actor_role', width: 110, render: (v) => v || '-' },
  ]

  return (
    <div style={{ padding: 24 }}>
      <div style={{ marginBottom: 16 }}>
        <h2 style={{ margin: 0 }}>运营数据</h2>
        <Text type="secondary">
          用户选模、客户端运行日志、算力扣费明细，均来自真实上报数据。
        </Text>
      </div>

      <Tabs
        defaultActiveKey="models"
        items={[
          {
            key: 'models',
            label: <span><DesktopOutlined /> 用户选模</span>,
            children: (
              <Card
                size="small"
                title="各客户当前选用的模型"
                extra={<Button icon={<ReloadOutlined />} size="small" onClick={loadModels} loading={modelsLoading}>刷新</Button>}
              >
                {modelsErr && <Alert type="error" showIcon message={'读取失败：' + modelsErr} style={{ marginBottom: 12 }} />}
                <Table
                  rowKey={(r) => r.user_id + '_' + (r.model_id || '')}
                  dataSource={models}
                  columns={modelColumns}
                  loading={modelsLoading}
                  size="small"
                  scroll={{ x: 900 }}
                  pagination={{ pageSize: 20, showSizeChanger: true }}
                  locale={{ emptyText: '暂无数据（客户端升级到新版并开始上报后会出现）' }}
                />
              </Card>
            ),
          },
          {
            key: 'logs',
            label: <span><DesktopOutlined /> 运行日志</span>,
            children: (
              <Card
                size="small"
                title={<span>客户端运行日志 <Text type="secondary">共 {logsTotal} 条</Text></span>}
                extra={<Button icon={<ReloadOutlined />} size="small" onClick={loadLogs} loading={logsLoading}>查询</Button>}
              >
                <Space wrap style={{ marginBottom: 12 }}>
                  <Select
                    allowClear
                    placeholder="类型"
                    style={{ width: 130 }}
                    value={logKind || undefined}
                    onChange={(v) => setLogKind(v || '')}
                    options={[
                      { value: 'engine', label: 'engine' },
                      { value: 'reply', label: 'reply' },
                      { value: 'auth', label: 'auth' },
                      { value: 'env_block', label: 'env_block' },
                    ]}
                  />
                  <Select
                    allowClear
                    placeholder="级别"
                    style={{ width: 110 }}
                    value={logLevel || undefined}
                    onChange={(v) => setLogLevel(v || '')}
                    options={[
                      { value: 'info', label: 'info' },
                      { value: 'warn', label: 'warn' },
                      { value: 'error', label: 'error' },
                      { value: 'block', label: 'block' },
                    ]}
                  />
                  <Input
                    allowClear
                    prefix={<SearchOutlined />}
                    placeholder="搜索日志内容"
                    style={{ width: 220 }}
                    value={logQuery}
                    onChange={(e) => setLogQuery(e.target.value)}
                    onPressEnter={loadLogs}
                  />
                  <RangePicker value={logRange} onChange={setLogRange} />
                </Space>
                {logsErr && <Alert type="error" showIcon message={'读取失败：' + logsErr} style={{ marginBottom: 12 }} />}
                <Table
                  rowKey="id"
                  dataSource={logs}
                  columns={logColumns}
                  loading={logsLoading}
                  size="small"
                  scroll={{ x: 1100 }}
                  pagination={{ pageSize: 20, showSizeChanger: true }}
                  locale={{ emptyText: '没有符合条件的日志' }}
                />
              </Card>
            ),
          },
          {
            key: 'compute',
            label: <span><WalletOutlined /> 算力明细</span>,
            children: (
              <Card
                size="small"
                title="全网算力扣费明细"
                extra={<Button icon={<ReloadOutlined />} size="small" onClick={loadCompute} loading={computeLoading}>刷新</Button>}
              >
                {computeErr && <Alert type="error" showIcon message={'读取失败：' + computeErr} style={{ marginBottom: 12 }} />}
                <Table
                  rowKey="id"
                  dataSource={compute}
                  columns={computeColumns}
                  loading={computeLoading}
                  size="small"
                  scroll={{ x: 1000 }}
                  pagination={{ pageSize: 20, showSizeChanger: true }}
                  locale={{ emptyText: '暂无算力明细' }}
                />
              </Card>
            ),
          },
        ]}
      />
    </div>
  )
}

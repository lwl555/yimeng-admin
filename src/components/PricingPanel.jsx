// 定价管理 —— 作者与管理员都可自由调整（数据库 RPC ym_plan_upsert / ym_plan_delete 校验 staff）
import React, { useCallback, useEffect, useState } from 'react'
import {
  Alert,
  App,
  Button,
  Card,
  Input,
  InputNumber,
  Popconfirm,
  Space,
  Switch,
  Table,
  Tag,
  Typography,
} from 'antd'
import { SaveOutlined, ReloadOutlined, PlusOutlined, DeleteOutlined } from '@ant-design/icons'
import { supabase } from '../lib/supabase'

const { Text } = Typography

export default function PricingPanel() {
  const { message } = App.useApp()
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [savingId, setSavingId] = useState(null)
  const [draft, setDraft] = useState({})
  const [creating, setCreating] = useState(null)

  const load = useCallback(async () => {
    setLoading(true)
    const { data, error } = await supabase.from('ym_plans').select('*').order('sort')
    if (error) message.error(error.message)
    setRows(data || [])
    setLoading(false)
  }, [message])

  useEffect(() => {
    load()
  }, [load])

  const edit = (row) => {
    setDraft((prev) => ({
      ...prev,
      [row.id]: {
        ...row,
        featuresText: (row.features || []).join('\n'),
        isNew: false,
      },
    }))
  }

  const startCreate = () => {
    const tmpId = `__new_${Date.now()}`
    setCreating(tmpId)
    setDraft((prev) => ({
      ...prev,
      [tmpId]: {
        id: null,
        name: '',
        price: 19.9,
        days: 30,
        points: 0,
        featuresText: '',
        recommended: false,
        active: true,
        sort: (rows.reduce((m, r) => Math.max(m, Number(r.sort) || 0), 0) || 0) + 1,
        isNew: true,
      },
    }))
  }

  const patch = (id, key, value) => {
    setDraft((prev) => ({ ...prev, [id]: { ...prev[id], [key]: value } }))
  }

  const dropDraft = (id) => {
    setDraft((prev) => {
      const next = { ...prev }
      delete next[id]
      return next
    })
    if (id === creating) setCreating(null)
  }

  const save = async (rowId) => {
    const d = draft[rowId]
    if (!d) return
    if (!String(d.name || '').trim()) {
      message.warning('请填套餐名称')
      return
    }
    setSavingId(rowId)
    try {
      const { error } = await supabase.rpc('ym_plan_upsert', {
        p_id: d.id || null,
        p_name: String(d.name).trim(),
        p_price: Number(d.price) || 0,
        p_days: Number(d.days) || 30,
        p_points: Number(d.points) || 0,
        p_features: String(d.featuresText || '')
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
        p_recommended: !!d.recommended,
        p_active: !!d.active,
        p_sort: Number(d.sort) || 0,
      })
      if (error) throw error
      message.success('已保存')
      dropDraft(rowId)
      load()
    } catch (e) {
      message.error(e.message || '保存失败')
    } finally {
      setSavingId(null)
    }
  }

  const toggleActive = async (row, active) => {
    try {
      const { error } = await supabase.rpc('ym_plan_upsert', { p_id: row.id, p_active: active })
      if (error) throw error
      message.success(active ? '已上架' : '已下架')
      load()
    } catch (e) {
      message.error(e.message || '操作失败')
    }
  }

  const toggleRecommended = async (row, recommended) => {
    try {
      const { error } = await supabase.rpc('ym_plan_upsert', { p_id: row.id, p_recommended: recommended })
      if (error) throw error
      message.success(recommended ? '已设为推荐' : '已取消推荐')
      load()
    } catch (e) {
      message.error(e.message || '操作失败')
    }
  }

  const remove = async (row) => {
    try {
      const { error } = await supabase.rpc('ym_plan_delete', { p_id: row.id })
      if (error) throw error
      message.success('已删除')
      load()
    } catch (e) {
      message.error(e.message || '删除失败')
    }
  }

  const dataSource = [
    ...rows.map((r) => ({ ...r, __rowKey: r.id, ...(draft[r.id] || {}) })),
    ...Object.entries(draft)
      .filter(([k]) => k.startsWith('__new_'))
      .map(([k, d]) => ({ id: null, __rowKey: k, __new: true, ...d })),
  ]

  const columns = [
    {
      title: '套餐名',
      dataIndex: 'name',
      width: 170,
      render: (v, row) => {
        const d = draft[row.__rowKey]
        if (!d) return <Text strong>{v}</Text>
        return (
          <Input
            value={d.name}
            placeholder="套餐名称"
            onChange={(e) => patch(row.__rowKey, 'name', e.target.value)}
          />
        )
      },
    },
    {
      title: '套餐 ID',
      dataIndex: 'id',
      width: 110,
      render: (v, row) => (row.__new ? <Tag>新建</Tag> : <Text code style={{ fontSize: 11 }}>{v}</Text>),
    },
    {
      title: '价格（元/期）',
      dataIndex: 'price',
      width: 140,
      render: (v, row) => {
        const d = draft[row.__rowKey]
        if (!d) return <Text strong>¥{v}</Text>
        return (
          <InputNumber
            min={0}
            step={0.1}
            precision={2}
            value={d.price}
            onChange={(val) => patch(row.__rowKey, 'price', val)}
            style={{ width: '100%' }}
          />
        )
      },
    },
    {
      title: '周期（天）',
      dataIndex: 'days',
      width: 110,
      render: (v, row) => {
        const d = draft[row.__rowKey]
        if (!d) return <Text>{v} 天</Text>
        return (
          <InputNumber
            min={1}
            max={3650}
            value={d.days}
            onChange={(val) => patch(row.__rowKey, 'days', val)}
            style={{ width: '100%' }}
          />
        )
      },
    },
    {
      title: '赠送点数',
      dataIndex: 'points',
      width: 110,
      render: (v, row) => {
        const d = draft[row.__rowKey]
        if (!d) return <Text>{v ?? 0}</Text>
        return (
          <InputNumber
            min={0}
            value={d.points}
            onChange={(val) => patch(row.__rowKey, 'points', val)}
            style={{ width: '100%' }}
          />
        )
      },
    },
    {
      title: '包含内容（每行一条）',
      dataIndex: 'features',
      render: (v, row) => {
        const d = draft[row.__rowKey]
        if (!d) {
          return (
            <Space direction="vertical" size={0}>
              {(v || []).map((f, i) => (
                <Text key={i} type="secondary" style={{ fontSize: 12 }}>
                  · {f}
                </Text>
              ))}
            </Space>
          )
        }
        return (
          <Input.TextArea
            rows={5}
            value={d.featuresText}
            onChange={(e) => patch(row.__rowKey, 'featuresText', e.target.value)}
            placeholder="每行一条"
          />
        )
      },
    },
    {
      title: '排序',
      dataIndex: 'sort',
      width: 90,
      render: (v, row) => {
        const d = draft[row.__rowKey]
        if (!d) return <Text>{v ?? 0}</Text>
        return (
          <InputNumber
            min={0}
            value={d.sort}
            onChange={(val) => patch(row.__rowKey, 'sort', val)}
            style={{ width: '100%' }}
          />
        )
      },
    },
    {
      title: '推荐',
      dataIndex: 'recommended',
      width: 80,
      render: (v, row) => {
        const d = draft[row.__rowKey]
        if (d) {
          return <Switch size="small" checked={!!d.recommended} onChange={(val) => patch(row.__rowKey, 'recommended', val)} />
        }
        return <Switch size="small" checked={!!v} onChange={(val) => toggleRecommended(row, val)} />
      },
    },
    {
      title: '状态',
      dataIndex: 'active',
      width: 100,
      render: (v, row) => {
        const d = draft[row.__rowKey]
        if (d) {
          return (
            <Space size={4}>
              <Switch
                size="small"
                checked={!!d.active}
                checkedChildren="上架"
                unCheckedChildren="下架"
                onChange={(val) => patch(row.__rowKey, 'active', val)}
              />
            </Space>
          )
        }
        return (
          <Space size={4}>
            <Switch
              size="small"
              checked={!!v}
              checkedChildren="上架"
              unCheckedChildren="下架"
              onChange={(val) => toggleActive(row, val)}
            />
            {v ? <Tag color="green">在售</Tag> : <Tag>下架</Tag>}
          </Space>
        )
      },
    },
    {
      title: '操作',
      width: 190,
      fixed: 'right',
      render: (_, row) => {
        const d = draft[row.__rowKey]
        if (d) {
          return (
            <Space size={4}>
              <Button
                size="small"
                type="primary"
                icon={<SaveOutlined />}
                loading={savingId === row.__rowKey}
                onClick={() => save(row.__rowKey)}
              >
                保存
              </Button>
              <Button size="small" onClick={() => dropDraft(row.__rowKey)}>
                取消
              </Button>
            </Space>
          )
        }
        return (
          <Space size={4}>
            <Button size="small" onClick={() => edit(row)}>
              修改
            </Button>
            <Popconfirm
              title="删除这个套餐？"
              description="删除后客户端套餐页不再显示；已购买用户的到期时间不受影响。"
              okText="删除"
              okButtonProps={{ danger: true }}
              cancelText="取消"
              onConfirm={() => remove(row)}
            >
              <Button size="small" danger icon={<DeleteOutlined />} />
            </Popconfirm>
          </Space>
        )
      },
    },
  ]

  return (
    <Space direction="vertical" size={16} style={{ width: '100%' }}>
      <Alert
        type="info"
        showIcon
        message="作者与管理员都能自由调整套餐（新增 / 改价 / 周期 / 内容 / 上下架 / 推荐 / 排序 / 删除）"
        description={
          <Text type="secondary" style={{ fontSize: 12 }}>
            保存后客户端「服务订阅」页和续费弹窗会同步显示新价格；每次变更都会写入审计日志。
          </Text>
        }
      />

      <Card
        size="small"
        title={`当前套餐（${rows.length}）`}
        extra={
          <Space>
            <Button icon={<ReloadOutlined />} onClick={load} loading={loading}>
              刷新
            </Button>
            <Button type="primary" icon={<PlusOutlined />} onClick={startCreate}>
              新增套餐
            </Button>
          </Space>
        }
      >
        <Table
          rowKey="__rowKey"
          size="small"
          loading={loading}
          columns={columns}
          dataSource={dataSource}
          pagination={false}
          scroll={{ x: 1350 }}
        />
      </Card>

      <Alert
        type="warning"
        showIcon
        message="改价提醒"
        description={
          <Text style={{ fontSize: 12.5 }}>
            已经续过费的用户按当时的天数走完，不会因为改价而缩短。改价只影响之后的续费金额。
          </Text>
        }
      />
    </Space>
  )
}

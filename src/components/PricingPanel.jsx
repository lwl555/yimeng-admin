// 定价管理 —— 只在作者后台出现
//
// 数据库层已经用 RLS 限制「只有作者能写 ym_plans」，
// 即使管理员绕过界面直接调接口也会被拒。
import React, { useCallback, useEffect, useState } from 'react'
import { Alert, App, Button, Card, Form, Input, InputNumber, Space, Table, Tag, Typography } from 'antd'
import { SaveOutlined, ReloadOutlined } from '@ant-design/icons'
import { supabase } from '../lib/supabase'

const { Text } = Typography

export default function PricingPanel() {
  const { message } = App.useApp()
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [savingId, setSavingId] = useState(null)
  const [draft, setDraft] = useState({})
  const [form] = Form.useForm()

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
    setDraft((prev) => ({ ...prev, [row.id]: { ...row, featuresText: (row.features || []).join('\n') } }))
  }

  const patch = (id, key, value) => {
    setDraft((prev) => ({ ...prev, [id]: { ...prev[id], [key]: value } }))
  }

  const save = async (row) => {
    const d = draft[row.id]
    if (!d) return
    setSavingId(row.id)
    try {
      const { error } = await supabase
        .from('ym_plans')
        .update({
          name: d.name,
          price: Number(d.price),
          days: Number(d.days),
          features: String(d.featuresText || '')
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean),
        })
        .eq('id', row.id)
      if (error) throw error
      message.success('已保存')
      setDraft((prev) => {
        const next = { ...prev }
        delete next[row.id]
        return next
      })
      load()
    } catch (e) {
      message.error(e.message || '保存失败')
    } finally {
      setSavingId(null)
    }
  }

  const columns = [
    { title: '套餐', dataIndex: 'name', width: 150 },
    {
      title: '价格（元/期）',
      dataIndex: 'price',
      width: 160,
      render: (v, row) => {
        const d = draft[row.id]
        if (!d) return <Text strong>¥{v}</Text>
        return (
          <InputNumber
            min={0}
            step={0.1}
            precision={2}
            value={d.price}
            onChange={(val) => patch(row.id, 'price', val)}
            style={{ width: '100%' }}
          />
        )
      },
    },
    {
      title: '周期（天）',
      dataIndex: 'days',
      width: 120,
      render: (v, row) => {
        const d = draft[row.id]
        if (!d) return <Text>{v} 天</Text>
        return (
          <InputNumber
            min={1}
            max={3650}
            value={d.days}
            onChange={(val) => patch(row.id, 'days', val)}
            style={{ width: '100%' }}
          />
        )
      },
    },
    {
      title: '包含内容',
      dataIndex: 'features',
      render: (v, row) => {
        const d = draft[row.id]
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
            onChange={(e) => patch(row.id, 'featuresText', e.target.value)}
            placeholder="每行一条"
          />
        )
      },
    },
    {
      title: '状态',
      dataIndex: 'active',
      width: 90,
      render: (v) => (v ? <Tag color="green">上架</Tag> : <Tag>下架</Tag>),
    },
    {
      title: '操作',
      width: 150,
      render: (_, row) => {
        const editing = Boolean(draft[row.id])
        return editing ? (
          <Space size={4}>
            <Button
              size="small"
              type="primary"
              icon={<SaveOutlined />}
              loading={savingId === row.id}
              onClick={() => save(row)}
            >
              保存
            </Button>
            <Button
              size="small"
              onClick={() =>
                setDraft((prev) => {
                  const next = { ...prev }
                  delete next[row.id]
                  return next
                })
              }
            >
              取消
            </Button>
          </Space>
        ) : (
          <Button size="small" onClick={() => edit(row)}>
            修改
          </Button>
        )
      },
    },
  ]

  return (
    <Space direction="vertical" size={16} style={{ width: '100%' }}>
      <Alert
        type="info"
        showIcon
        message="定价只有作者能改"
        description={
          <Text type="secondary" style={{ fontSize: 12 }}>
            数据库层已限定：只有作者账号能写这张表，管理员即使绕过界面直接调接口也会被拒绝。
            改完价格后，客户端「服务订阅」页和续费弹窗会同步显示新价格。
          </Text>
        }
      />

      <Card
        size="small"
        title="当前套餐"
        extra={
          <Button icon={<ReloadOutlined />} onClick={load} loading={loading}>
            刷新
          </Button>
        }
      >
        <Table
          rowKey="id"
          size="small"
          loading={loading}
          columns={columns}
          dataSource={rows}
          pagination={false}
          scroll={{ x: 900 }}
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

import React, { useEffect, useState } from 'react'
import {
  Alert,
  Button,
  Card,
  Col,
  Empty,
  Input,
  Row,
  Space,
  Statistic,
  Table,
  Tag,
  Typography,
  App as AntApp,
} from 'antd'
import { ThunderboltOutlined, GiftOutlined, ReloadOutlined } from '@ant-design/icons'
import dayjs from 'dayjs'
import { supabase } from '../lib/supabase'

const { Text, Paragraph } = Typography

const REASON_LABEL = {
  redeem: '兑换码',
  admin_adjust: '管理员调整',
  author_adjust: '平台调整',
  grant: '发放',
  adjust: '调整',
  consume: '使用',
}

export default function MyCompute() {
  const { message } = AntApp.useApp()
  const [me, setMe] = useState(null)
  const [status, setStatus] = useState(null)
  const [products, setProducts] = useState([])
  const [logs, setLogs] = useState([])
  const [code, setCode] = useState('')
  const [redeeming, setRedeeming] = useState(false)
  const [loading, setLoading] = useState(true)

  const load = async () => {
    setLoading(true)
    try {
      const [c, s, p, l] = await Promise.all([
        supabase.rpc('ym_my_compute'),
        supabase.rpc('ym_my_status'),
        supabase
          .from('ym_compute_products')
          .select('id,name,credits,note,sort')
          .eq('active', true)
          .order('sort', { ascending: true }),
        supabase
          .from('ym_compute_logs')
          .select('id,delta,balance_after,reason,note,created_at')
          .order('created_at', { ascending: false })
          .limit(50),
      ])
      const row = Array.isArray(c.data) ? c.data[0] : c.data
      setMe(row || null)
      const st = Array.isArray(s.data) ? s.data[0] : s.data
      setStatus(st || null)
      setProducts(p.data || [])
      setLogs(l.data || [])
    } catch {
      /* 单项失败不阻塞 */
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const redeem = async () => {
    const v = code.trim()
    if (!v) return message.warning('先填兑换码')
    setRedeeming(true)
    try {
      const { data, error } = await supabase.rpc('ym_redeem_code', { p_code: v })
      if (error) throw error
      const row = Array.isArray(data) ? data[0] : data
      if (!row?.ok) {
        message.error(row?.message || '兑换失败')
        return
      }
      message.success(`兑换成功，+${row.credits} 算力，当前 ${row.balance}`)
      setCode('')
      load()
    } catch (e) {
      message.error(e?.message || '兑换失败')
    } finally {
      setRedeeming(false)
    }
  }

  const columns = [
    {
      title: '时间',
      dataIndex: 'created_at',
      width: 150,
      render: (v) => (v ? dayjs(v).format('MM-DD HH:mm') : '-'),
    },
    {
      title: '类型',
      dataIndex: 'reason',
      width: 120,
      render: (v) => <Tag>{REASON_LABEL[v] || v || '-'}</Tag>,
    },
    {
      title: '变动',
      dataIndex: 'delta',
      width: 100,
      render: (v) => (
        <Text type={Number(v) >= 0 ? 'success' : 'danger'}>
          {Number(v) > 0 ? '+' : ''}
          {Number(v).toLocaleString()}
        </Text>
      ),
    },
    { title: '余额', dataIndex: 'balance_after', width: 100, render: (v) => Number(v || 0).toLocaleString() },
    { title: '备注', dataIndex: 'note', ellipsis: true, render: (v) => v || '-' },
  ]

  return (
    <div>
      <div className="page-head">
        <div>
          <h2>我的算力</h2>
          <p>用多少算多少，用完可以找管理员补充，或使用兑换码</p>
        </div>
        <Button icon={<ReloadOutlined />} onClick={load} loading={loading}>
          刷新
        </Button>
      </div>

      <Row gutter={[14, 14]}>
        <Col xs={24} md={8}>
          <Card size="small">
            <Statistic
              title="当前算力"
              value={me?.balance ?? 0}
              prefix={<ThunderboltOutlined />}
              valueStyle={{ fontSize: 30 }}
            />
            <Paragraph type="secondary" style={{ margin: '8px 0 0', fontSize: 12.5 }}>
              累计获得 {Number(me?.granted || 0).toLocaleString()}，已使用{' '}
              {Number(me?.used || 0).toLocaleString()}
            </Paragraph>
          </Card>
        </Col>
        <Col xs={24} md={8}>
          <Card size="small">
            <Statistic
              title="服务状态"
              value={status?.plan_active === false ? '已暂停' : '正常'}
              valueStyle={{
                fontSize: 24,
                color: status?.plan_active === false ? '#cf1322' : '#2e7d32',
              }}
            />
            <Paragraph type="secondary" style={{ margin: '8px 0 0', fontSize: 12.5 }}>
              {status?.plan_active === false ? '额度或服务到期，请联系管理员' : '账号可以正常使用'}
            </Paragraph>
          </Card>
        </Col>
        <Col xs={24} md={8}>
          <Card size="small" title="兑换码" style={{ height: '100%' }}>
            <Space.Compact style={{ width: '100%' }}>
              <Input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                onPressEnter={redeem}
                placeholder="输入管理员给你的兑换码"
              />
              <Button type="primary" icon={<GiftOutlined />} loading={redeeming} onClick={redeem}>
                兑换
              </Button>
            </Space.Compact>
            <Paragraph type="secondary" style={{ margin: '8px 0 0', fontSize: 12 }}>
              兑换码只能使用一次，兑换后立刻到账。
            </Paragraph>
          </Card>
        </Col>
      </Row>

      <Card size="small" title="在售算力" style={{ marginTop: 14 }}>
        {products.length === 0 ? (
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂时没有上架的算力包" />
        ) : (
          <Row gutter={[12, 12]}>
            {products.map((p) => (
              <Col xs={24} sm={12} md={8} key={p.id}>
                <Card size="small" style={{ height: '100%' }}>
                  <Space direction="vertical" size={4} style={{ width: '100%' }}>
                    <Space style={{ justifyContent: 'space-between', width: '100%' }}>
                      <Text strong>{p.name}</Text>
                      <Tag color="blue">{Number(p.credits).toLocaleString()} 算力</Tag>
                    </Space>
                    {p.note && (
                      <Text type="secondary" style={{ fontSize: 12.5 }}>
                        {p.note}
                      </Text>
                    )}
                    <Text type="secondary" style={{ fontSize: 12 }}>
                      需要开通或补充，请联系你的管理员
                    </Text>
                  </Space>
                </Card>
              </Col>
            ))}
          </Row>
        )}
      </Card>

      <Alert
        type="info"
        showIcon
        style={{ marginTop: 14 }}
        message="算力用完了怎么办"
        description="直接找你的管理员说明用量，他会给你调额度或者发兑换码。额度到账后不用重启，下一次使用就会生效。"
      />

      <Card size="small" title="算力明细" style={{ marginTop: 14 }}>
        <Table
          rowKey="id"
          size="small"
          columns={columns}
          dataSource={logs}
          loading={loading}
          pagination={{ pageSize: 10, showSizeChanger: false }}
          scroll={{ x: 620 }}
        />
      </Card>
    </div>
  )
}

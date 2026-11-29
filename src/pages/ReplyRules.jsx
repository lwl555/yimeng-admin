import React, { useEffect, useMemo, useState } from 'react'
import {
  Card,
  Tabs,
  Tag,
  Input,
  Button,
  Space,
  Alert,
  Empty,
  Typography,
  Modal,
  App as AntApp,
  Popconfirm,
  Divider
} from 'antd'
import { PlusOutlined, ImportOutlined, DeleteOutlined, ReloadOutlined } from '@ant-design/icons'
import { supabase } from '../lib/supabase'

const { Text, Paragraph } = Typography

const PLATFORMS = [
  {
    key: 'wechat',
    label: '微信',
    hint: '名字要和微信里显示的一致（备注名优先）。改完请在客户端点一次「停止」再「启动」，新名单才会生效。'
  },
  {
    key: 'douyin',
    label: '抖音',
    hint: '名字要和抖音私信里显示的昵称一致。改完立即生效，客户端下次收到私信就会按新名单判断。'
  }
]

const MAX_PER_LIST = 200

export default function ReplyRules() {
  const { message } = AntApp.useApp()
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [platform, setPlatform] = useState('wechat')
  const [draft, setDraft] = useState({ black: '', white: '' })
  const [bulk, setBulk] = useState({ open: false, type: 'black', text: '' })

  const load = async () => {
    setLoading(true)
    try {
      const {
        data: { user }
      } = await supabase.auth.getUser()
      if (!user) {
        message.warning('登录已过期，请重新登录')
        return
      }
      const { data, error } = await supabase
        .from('ym_reply_rules')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: true })
      if (error) throw error
      setRows(data || [])
    } catch (e) {
      message.error('加载失败：' + (e?.message || e))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  const current = useMemo(
    () => rows.filter((r) => r.platform === platform),
    [rows, platform]
  )
  const black = current.filter((r) => r.list_type === 'black')
  const white = current.filter((r) => r.list_type === 'white')

  const add = async (type, raw) => {
    const value = String(raw || '').trim()
    if (!value) return
    const list = type === 'black' ? black : white
    if (list.length >= MAX_PER_LIST) {
      message.warning(`最多 ${MAX_PER_LIST} 条，请先删掉不用的`)
      return
    }
    if (list.some((r) => r.value.trim().toLowerCase() === value.toLowerCase())) {
      message.info(`「${value}」已经在名单里了`)
      return
    }

    const {
      data: { user }
    } = await supabase.auth.getUser()
    if (!user) return message.warning('登录已过期，请重新登录')

    const { error } = await supabase
      .from('ym_reply_rules')
      .insert({ user_id: user.id, platform, list_type: type, value })
    if (error) {
      if (String(error.code) === '23505') return message.info(`「${value}」已经在名单里了`)
      return message.error('添加失败：' + error.message)
    }
    setDraft((d) => ({ ...d, [type]: '' }))
    load()
  }

  const remove = async (id) => {
    const { error } = await supabase.from('ym_reply_rules').delete().eq('id', id)
    if (error) return message.error('删除失败：' + error.message)
    setRows((prev) => prev.filter((r) => r.id !== id))
  }

  const clearList = async (type) => {
    const {
      data: { user }
    } = await supabase.auth.getUser()
    if (!user) return
    const { error } = await supabase
      .from('ym_reply_rules')
      .delete()
      .eq('user_id', user.id)
      .eq('platform', platform)
      .eq('list_type', type)
    if (error) return message.error('清空失败：' + error.message)
    message.success('已清空')
    load()
  }

  const submitBulk = async () => {
    const names = bulk.text
      .split(/[\n,，、;；]+/)
      .map((s) => s.trim())
      .filter(Boolean)
    if (!names.length) return message.warning('没识别到名字')
    const list = bulk.type === 'black' ? black : white
    if (list.length + names.length > MAX_PER_LIST) {
      return message.warning(`加了会超过 ${MAX_PER_LIST} 条上限，请分批`)
    }

    const {
      data: { user }
    } = await supabase.auth.getUser()
    if (!user) return message.warning('登录已过期，请重新登录')

    const seen = new Set(list.map((r) => r.value.trim().toLowerCase()))
    const payload = []
    for (const v of names) {
      const k = v.toLowerCase()
      if (seen.has(k)) continue
      seen.add(k)
      payload.push({ user_id: user.id, platform, list_type: bulk.type, value: v })
    }
    if (!payload.length) {
      setBulk({ open: false, type: 'black', text: '' })
      return message.info('这些名字都已经在名单里了')
    }

    const { error } = await supabase.from('ym_reply_rules').insert(payload)
    if (error) return message.error('批量添加失败：' + error.message)
    message.success(`已添加 ${payload.length} 条`)
    setBulk({ open: false, type: 'black', text: '' })
    load()
  }

  const renderList = (type) => {
    const isBlack = type === 'black'
    const list = isBlack ? black : white
    const placeholder = isBlack ? '输入名字，回车添加' : '输入名字，回车添加（只回复名单里的人）'

    return (
      <div style={{ marginTop: 8 }}>
        <Space style={{ marginBottom: 8 }} wrap>
          <Text strong>{isBlack ? '黑名单 · 这些人一律不回' : '白名单 · 只回这些人'}</Text>
          <Tag color={isBlack ? 'red' : 'blue'}>{list.length} 人</Tag>
          {!isBlack && list.length === 0 && (
            <Text type="secondary">（留空 = 不限制，所有人都回）</Text>
          )}
          {list.length > 0 && (
            <Popconfirm
              title={`清空${isBlack ? '黑' : '白'}名单？`}
              description="只清当前平台的这一份，清完不可恢复"
              okText="清空"
              cancelText="算了"
              okButtonProps={{ danger: true }}
              onConfirm={() => clearList(type)}
            >
              <Button size="small" danger icon={<DeleteOutlined />}>
                清空
              </Button>
            </Popconfirm>
          )}
        </Space>

        <Space.Compact style={{ width: '100%', maxWidth: 480 }}>
          <Input
            value={draft[type]}
            placeholder={placeholder}
            maxLength={60}
            onChange={(e) => setDraft((d) => ({ ...d, [type]: e.target.value }))}
            onPressEnter={() => add(type, draft[type])}
          />
          <Button type="primary" icon={<PlusOutlined />} onClick={() => add(type, draft[type])}>
            添加
          </Button>
        </Space.Compact>

        <div style={{ marginTop: 12, minHeight: 40 }}>
          {list.length === 0 ? (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={isBlack ? '还没有人，等于谁都会回' : '空的，等于谁都会回'}
            />
          ) : (
            <Space size={[8, 8]} wrap>
              {list.map((r) => (
                <Tag
                  key={r.id}
                  color={isBlack ? 'red' : 'blue'}
                  closable
                  onClose={(e) => {
                    e.preventDefault()
                    remove(r.id)
                  }}
                  style={{ fontSize: 13, padding: '2px 8px' }}
                >
                  {r.value}
                </Tag>
              ))}
            </Space>
          )}
        </div>
      </div>
    )
  }

  const hint = PLATFORMS.find((p) => p.key === platform)?.hint

  return (
    <div>
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        message="不回复名单按平台分开配"
        description="黑名单优先级最高：既是黑名单又在白名单里，一律不回。白名单非空时，只回白名单里的人。名字按会话标题精确比对（不区分大小写）。"
      />
      <Card
        loading={loading}
        title="不回复名单"
        extra={
          <Button icon={<ReloadOutlined />} onClick={load}>
            刷新
          </Button>
        }
      >
        <Tabs
          activeKey={platform}
          onChange={setPlatform}
          items={PLATFORMS.map((p) => ({
            key: p.key,
            label: p.label,
            children: (
              <>
                <Paragraph type="secondary" style={{ marginBottom: 8 }}>
                  {p.hint}
                </Paragraph>
                {renderList('black')}
                <Divider />
                {renderList('white')}
                <div style={{ marginTop: 16 }}>
                  <Button
                    icon={<ImportOutlined />}
                    onClick={() => setBulk({ open: true, type: 'black', text: '' })}
                  >
                    批量粘贴添加
                  </Button>
                </div>
              </>
            )
          }))}
        />
      </Card>

      <Modal
        open={bulk.open}
        title="批量添加"
        onCancel={() => setBulk({ open: false, type: 'black', text: '' })}
        onOk={submitBulk}
        okText="添加"
        cancelText="取消"
      >
        <Space direction="vertical" style={{ width: '100%' }}>
          <Space>
            <Text>加到：</Text>
            <Button
              size="small"
              type={bulk.type === 'black' ? 'primary' : 'default'}
              onClick={() => setBulk((b) => ({ ...b, type: 'black' }))}
            >
              黑名单
            </Button>
            <Button
              size="small"
              type={bulk.type === 'white' ? 'primary' : 'default'}
              onClick={() => setBulk((b) => ({ ...b, type: 'white' }))}
            >
              白名单
            </Button>
          </Space>
          <Input.TextArea
            rows={8}
            value={bulk.text}
            placeholder={'一行一个名字，也可以用逗号隔开\n例如：\n张三\n李四\n王五'}
            onChange={(e) => setBulk((b) => ({ ...b, text: e.target.value }))}
          />
          <Text type="secondary">{hint}</Text>
        </Space>
      </Modal>
    </div>
  )
}

import React, { useEffect, useState } from 'react'
import { Card, List, Button, Tag, App, Space, Modal, QRCode, Alert, Descriptions } from 'antd'
import { WechatOutlined, LinkOutlined, DisconnectOutlined, ReloadOutlined } from '@ant-design/icons'
import { supabase } from '../lib/supabase'

const BINDINGS = [
  { key: 'wechat', name: '个人微信', icon: <WechatOutlined style={{ color: '#07c160' }} />, desc: '用于微信自动回复' },
  { key: 'wecom', name: '企业微信', icon: <WechatOutlined style={{ color: '#1677ff' }} />, desc: '企业客户管理' },
  { key: 'whatsapp', name: 'WhatsApp', icon: <LinkOutlined style={{ color: '#25d366' }} />, desc: '海外客户自动回复' },
]

export default function Account() {
  const { message } = App.useApp()
  const [bound, setBound] = useState({})
  const [qr, setQr] = useState(null)

  useEffect(() => {
    ;(async () => {
      try {
        const { data: { user } } = await supabase.auth.getUser()
        if (!user) {
          message.warning('登录已过期，请重新登录')
          return
        }
        const { data } = await supabase
          .from('ym_account_bindings')
          .select('*')
          .eq('user_id', user.id)
        const map = {}
        ;(data || []).forEach((b) => (map[b.channel] = b))
        setBound(map)
      } catch (e) {
        message.error('加载失败：' + (e?.message || e))
      }
    })()
  }, [])

  const bind = (item) => {
    // 生成一个绑定态二维码（真实场景需服务端生成带 nonce 的二维码并校验回调）
    const nonce = Math.random().toString(36).slice(2, 10)
    setQr({ item, nonce })
  }

  // 扫码完成后写入绑定关系（真实场景应由服务端回调写入，这里做前端闭环演示）
  const confirmBind = async () => {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      message.warning('登录已过期，请重新登录')
      return
    }
    const { error } = await supabase.from('ym_account_bindings').upsert(
      {
        user_id: user.id,
        channel: qr.item.key,
        account_name: qr.item.name,
        bound_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,channel' }
    )
    if (error) {
      message.error('绑定失败：' + error.message)
      return
    }
    setBound((b) => ({ ...b, [qr.item.key]: { channel: qr.item.key } }))
    setQr(null)
    message.success('绑定成功')
  }

  const unbind = async (key) => {
    const { data: { user } } = await supabase.auth.getUser()
    const { error } = await supabase
      .from('ym_account_bindings')
      .delete()
      .eq('user_id', user.id)
      .eq('channel', key)
    if (error) return message.error(error.message)
    setBound((b) => {
      const n = { ...b }
      delete n[key]
      return n
    })
    message.success('已解绑')
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h2>账号绑定</h2>
          <p>绑定即时通讯账号，用于接收消息并自动回复</p>
        </div>
        <Button icon={<ReloadOutlined />} onClick={() => window.location.reload()}>
          刷新状态
        </Button>
      </div>

      <Alert
        style={{ marginBottom: 18 }}
        type="warning"
        showIcon
        message="说明"
        description="绑定流程的二维码需要由你的服务端生成（携带 nonce 并校验回调）。这里展示的是界面交互流程。"
      />

      <Card variant="borderless">
        <List
          dataSource={BINDINGS}
          renderItem={(item) => {
            const b = bound[item.key]
            return (
              <List.Item
                actions={[
                  b ? (
                    <Button
                      key="un"
                      danger
                      icon={<DisconnectOutlined />}
                      onClick={() => unbind(item.key)}
                    >
                      解绑
                    </Button>
                  ) : (
                    <Button key="bind" type="primary" onClick={() => bind(item)}>
                      立即绑定
                    </Button>
                  ),
                ]}
              >
                <List.Item.Meta
                  avatar={<div style={{ fontSize: 26 }}>{item.icon}</div>}
                  title={
                    <Space>
                      {item.name}
                      {b ? <Tag color="green">已绑定</Tag> : <Tag>未绑定</Tag>}
                    </Space>
                  }
                  description={item.desc}
                />
              </List.Item>
            )
          }}
        />
      </Card>

      <Modal
        title={`绑定${qr?.item?.name || ''}`}
        open={!!qr}
        onCancel={() => setQr(null)}
        onOk={confirmBind}
        okText="我已完成扫码"
        cancelText="取消"
      >
        <div style={{ textAlign: 'center', padding: '12px 0' }}>
          <QRCode value={`bind://${qr?.item?.key}?nonce=${qr?.nonce}`} size={190} />
          <div style={{ marginTop: 12, color: '#8a94a6', fontSize: 13 }}>
            请使用{qr?.item?.name}扫描二维码完成绑定
          </div>
          <Descriptions
            size="small"
            column={1}
            style={{ marginTop: 18, textAlign: 'left' }}
            items={[{ key: 'n', label: '一次性 nonce', children: qr?.nonce }]}
          />
        </div>
      </Modal>
    </>
  )
}

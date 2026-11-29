import React, { useEffect, useState } from 'react'
import { Card, Form, Switch, Input, Button, App, Row, Col, Alert, Divider, Select } from 'antd'
import { SaveOutlined, ThunderboltOutlined } from '@ant-design/icons'
import { supabase } from '../lib/supabase'

export default function Proactive() {
  const { message } = App.useApp()
  const [form] = Form.useForm()
  const [saving, setSaving] = useState(false)

  const DEFAULTS = {
    enabled: false,
    interval_min: 30,
    mode: 'silent',
    notify_text: '',
  }

  useEffect(() => {
    ;(async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return
      const { data } = await supabase
        .from('ym_agent_settings')
        .select('proactive')
        .eq('user_id', user.id)
        .maybeSingle()
      // 注意：schema 里默认值是 {}，是 truthy，必须判断键数量再合并
      const saved = data?.proactive
      form.setFieldsValue(
        saved && Object.keys(saved).length ? { ...DEFAULTS, ...saved } : DEFAULTS
      )
    })()
  }, [form])

  const save = async () => {
    const v = await form.validateFields()
    setSaving(true)
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      setSaving(false)
      message.warning('登录已过期，请重新登录')
      return
    }
    // 过滤 undefined，避免把已有配置覆盖成空
    const proactive = Object.fromEntries(
      Object.entries(v).filter(([, x]) => x !== undefined)
    )
    const { error } = await supabase
      .from('ym_agent_settings')
      .upsert({ user_id: user.id, proactive }, { onConflict: 'user_id' })
    setSaving(false)
    if (error) message.error(error.message)
    else message.success('已保存')
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h2>主动智能</h2>
          <p>让 AI 主动检查未读消息并适时跟进，而非被动等待</p>
        </div>
        <Button type="primary" icon={<SaveOutlined />} loading={saving} onClick={save}>
          保存
        </Button>
      </div>

      <Alert
        style={{ marginBottom: 18 }}
        type="info"
        showIcon
        icon={<ThunderboltOutlined />}
        message="什么是主动智能"
        description="开启后，客户端会按设定间隔检查是否有需要跟进的消息，并按策略决定是否主动回复或提醒你。"
      />

      <Form form={form} layout="vertical">
        <Card variant="borderless">
          <Form.Item name="enabled" label="启用主动智能" valuePropName="checked">
            <Switch />
          </Form.Item>
          <Divider style={{ margin: '2px 0 18px' }} />
          <Row gutter={18}>
            <Col xs={24} md={12}>
              <Form.Item name="interval_min" label="检查间隔">
                <Input type="number" min={5} max={240} addonAfter="分钟" />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item name="mode" label="触发方式">
                <Select
                  options={[
                    { label: '静默处理（直接回复）', value: 'silent' },
                    { label: '仅提醒（不自动回复）', value: 'notify' },
                  ]}
                />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item
            name="notify_text"
            label="提醒文案"
            extra="选择「仅提醒」时，推送给你的提示内容"
          >
            <Input.TextArea rows={3} placeholder="例如：有 3 条未读消息需要跟进" />
          </Form.Item>
        </Card>
      </Form>
    </>
  )
}

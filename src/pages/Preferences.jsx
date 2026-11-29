import React, { useEffect, useState } from 'react'
import { Card, Form, Switch, Select, Button, App, Row, Col, Divider } from 'antd'
import { SaveOutlined } from '@ant-design/icons'
import { supabase } from '../lib/supabase'

export default function Preferences() {
  const { message } = App.useApp()
  const [form] = Form.useForm()
  const [saving, setSaving] = useState(false)

  const DEFAULTS = {
    theme: 'light',
    notify_success: true,
    notify_error: true,
    sound: false,
    auto_start: false,
    language: 'zh-CN',
  }

  useEffect(() => {
    ;(async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return
      const { data } = await supabase
        .from('ym_user_settings')
        .select('prefs')
        .eq('user_id', user.id)
        .maybeSingle()
      // prefs 默认是 {}，truthy，需判断键数量后再合并默认值
      const saved = data?.prefs
      form.setFieldsValue(
        saved && Object.keys(saved).length ? { ...DEFAULTS, ...saved } : DEFAULTS
      )
    })()
  }, [form])

  const save = async () => {
    const values = await form.validateFields()
    setSaving(true)
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      setSaving(false)
      message.warning('登录已过期，请重新登录')
      return
    }
    const prefs = Object.fromEntries(
      Object.entries(values).filter(([, x]) => x !== undefined)
    )
    const { error } = await supabase
      .from('ym_user_settings')
      .upsert({ user_id: user.id, prefs }, { onConflict: 'user_id' })
    setSaving(false)
    if (error) message.error(error.message)
    else message.success('偏好已保存')
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h2>偏好设置</h2>
          <p>界面主题、通知方式与启动行为</p>
        </div>
        <Button type="primary" icon={<SaveOutlined />} loading={saving} onClick={save}>
          保存
        </Button>
      </div>

      <Form form={form} layout="vertical">
        <Card title="外观" variant="borderless">
          <Row gutter={18}>
            <Col xs={24} md={12}>
              <Form.Item name="theme" label="主题">
                <Select
                  options={[
                    { label: '浅色', value: 'light' },
                    { label: '深色', value: 'dark' },
                    { label: '跟随系统', value: 'system' },
                  ]}
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item name="language" label="语言">
                <Select
                  options={[
                    { label: '简体中文', value: 'zh-CN' },
                    { label: 'English', value: 'en-US' },
                  ]}
                />
              </Form.Item>
            </Col>
          </Row>
        </Card>

        <Card title="通知" variant="borderless" style={{ marginTop: 18 }}>
          <Row gutter={18}>
            <Col xs={24} md={8}>
              <Form.Item name="notify_success" label="任务成功通知" valuePropName="checked">
                <Switch />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item name="notify_error" label="任务异常通知" valuePropName="checked">
                <Switch />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item name="sound" label="提示音" valuePropName="checked">
                <Switch />
              </Form.Item>
            </Col>
          </Row>
          <Divider style={{ margin: '2px 0 16px' }} />
          <Form.Item name="auto_start" label="开机自动启动客户端" valuePropName="checked">
            <Switch />
          </Form.Item>
        </Card>
      </Form>
    </>
  )
}

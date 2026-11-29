import React, { useEffect, useState } from 'react'
import { Card, Form, Input, Switch, Button, App, Row, Col, Divider, Alert, Select } from 'antd'
import { SaveOutlined, ApiOutlined } from '@ant-design/icons'
import { supabase } from '../lib/supabase'

export default function Settings() {
  const { message } = App.useApp()
  const [form] = Form.useForm()
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    ;(async () => {
      const { data: { user } } = await supabase.auth.getUser()
      const { data } = await supabase
        .from('ym_user_settings')
        .select('*')
        .eq('user_id', user.id)
        .maybeSingle()
      if (data) form.setFieldsValue(data)
      else
        form.setFieldsValue({
          api_base: '',
          response_timeout: 30,
          screenshot_retention: 7,
          debug_log: false,
          remote_trace: true,
        })
    })()
  }, [form])

  const save = async () => {
    let values
    try {
      values = await form.validateFields()
    } catch (e) {
      return
    }
    setSaving(true)
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) {
        message.warning('登录已过期，请重新登录')
        return
      }
      const { error } = await supabase
        .from('ym_user_settings')
        .upsert({ ...values, user_id: user.id }, { onConflict: 'user_id' })
      if (error) message.error(error.message)
      else message.success('已保存')
    } catch (e) {
      message.error('保存失败：' + (e?.message || e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h2>系统设置</h2>
          <p>接口地址、超时时间、日志与截图保留策略</p>
        </div>
        <Button type="primary" icon={<SaveOutlined />} loading={saving} onClick={save}>
          保存
        </Button>
      </div>

      <Alert
        style={{ marginBottom: 18 }}
        type="info"
        showIcon
        icon={<ApiOutlined />}
        message="安全提示"
        description="API Key 等敏感信息建议保存在你自己的服务端，前端只保存非敏感配置项。"
      />

      <Form form={form} layout="vertical">
        <Card title="接口与网络" variant="borderless">
          <Row gutter={18}>
            <Col xs={24} md={14}>
              <Form.Item
                name="api_base"
                label="后端接口地址"
                extra="你的 AI 代理服务地址，留空则使用内置演示"
              >
                <Input placeholder="https://your-server.com/api" />
              </Form.Item>
            </Col>
            <Col xs={24} md={10}>
              <Form.Item name="response_timeout" label="响应超时（秒）">
                <Input type="number" min={5} max={300} />
              </Form.Item>
            </Col>
          </Row>
        </Card>

        <Card title="运行与数据" variant="borderless" style={{ marginTop: 18 }}>
          <Row gutter={18}>
            <Col xs={24} md={12}>
              <Form.Item name="screenshot_retention" label="截图保留天数">
                <Input type="number" min={0} max={90} addonAfter="天" />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item name="log_level" label="日志级别" initialValue="info">
                <Select
                  options={[
                    { label: '错误', value: 'error' },
                    { label: '警告', value: 'warn' },
                    { label: '信息', value: 'info' },
                    { label: '调试', value: 'debug' },
                  ]}
                />
              </Form.Item>
            </Col>
          </Row>
          <Divider style={{ margin: '2px 0 16px' }} />
          <Row gutter={18}>
            <Col xs={24} md={12}>
              <Form.Item
                name="debug_log"
                label="记录详细调试日志"
                valuePropName="checked"
              >
                <Switch />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item
                name="remote_trace"
                label="上传运行轨迹到云端"
                valuePropName="checked"
              >
                <Switch />
              </Form.Item>
            </Col>
          </Row>
        </Card>
      </Form>
    </>
  )
}

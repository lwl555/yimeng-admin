import React, { useEffect, useState } from 'react'
import { Card, Form, Select, Input, Slider, Switch, Button, App, Row, Col, Divider, Alert } from 'antd'
import { RobotOutlined, SaveOutlined } from '@ant-design/icons'
import { supabase } from '../lib/supabase'

const VISION_MODELS = [
  { label: '豆包 Seed 2.0 Lite（原版同款）', value: 'doubao-seed-2-0-lite-260428' },
  { label: '豆包 Seed 2.0 Pro', value: 'doubao-seed-2-0-pro' },
  { label: '通义千问 Qwen-VL-Plus', value: 'qwen-vl-plus' },
  { label: 'GLM-4V', value: 'glm-4v' },
]

const TEXT_MODELS = [
  { label: '豆包 Seed 1.6（原版同款）', value: 'doubao-seed-1-6-251015' },
  { label: 'DeepSeek Chat', value: 'deepseek-chat' },
  { label: '通义千问 Qwen-Max', value: 'qwen-max' },
  { label: 'Kimi', value: 'moonshot-v1-8k' },
]

export default function AgenticSettings() {
  const { message } = App.useApp()
  const [form] = Form.useForm()
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    ;(async () => {
      const { data: { user } } = await supabase.auth.getUser()
      const { data } = await supabase
        .from('ym_agent_settings')
        .select('*')
        .eq('user_id', user.id)
        .maybeSingle()
      if (data) form.setFieldsValue(data)
      else
        form.setFieldsValue({
          vision_model: 'doubao-seed-2-0-lite-260428',
          text_model: 'doubao-seed-1-6-251015',
          temperature: 7,
          max_tokens: 800,
          auto_send: false,
          typing_speed: 60,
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
        .from('ym_agent_settings')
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
          <h2>智能体设置</h2>
          <p>配置视觉识别模型、回复模型与生成策略</p>
        </div>
        <Button type="primary" icon={<SaveOutlined />} loading={saving} onClick={save}>
          保存设置
        </Button>
      </div>

      <Alert
        style={{ marginBottom: 18 }}
        type="info"
        showIcon
        icon={<RobotOutlined />}
        message="模型说明"
        description="原版使用豆包 Seed 2.0 Lite（看屏幕）+ 豆包 Seed 1.6（生成回复）。这里你可以替换为任意兼容 OpenAI 协议的模型服务。"
      />

      <Form form={form} layout="vertical">
        <Row gutter={18}>
          <Col xs={24} lg={12}>
            <Card title="视觉模型（识别屏幕）" variant="borderless">
              <Form.Item name="vision_model" label="视觉模型">
                <Select options={VISION_MODELS} />
              </Form.Item>
              <Form.Item
                name="vision_api_base"
                label="视觉模型接口地址（可选）"
                extra="留空则使用默认服务；填写后走你自己的代理"
              >
                <Input placeholder="https://your-proxy.com/v1" />
              </Form.Item>
            </Card>
          </Col>
          <Col xs={24} lg={12}>
            <Card title="回复模型（生成内容）" variant="borderless">
              <Form.Item name="text_model" label="文本模型">
                <Select options={TEXT_MODELS} />
              </Form.Item>
              <Form.Item name="text_api_key" label="API Key">
                <Input.Password placeholder="sk-..." />
              </Form.Item>
            </Card>
          </Col>
        </Row>

        <Card title="生成策略" variant="borderless" style={{ marginTop: 18 }}>
          <Row gutter={24}>
            <Col xs={24} md={12}>
              <Form.Item
                name="temperature"
                label={(v) => `回复随机性：${((v ?? 7) / 10).toFixed(1)}`}
              >
                <Slider min={0} max={10} marks={{ 0: '严谨', 5: '均衡', 10: '发散' }} />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item
                name="typing_speed"
                label={(v) => `打字速度：${v ?? 60} 字/分钟`}
              >
                <Slider min={20} max={200} step={10} />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={24}>
            <Col xs={24} md={12}>
              <Form.Item name="max_tokens" label="单条回复最大长度">
                <Input type="number" addonAfter="tokens" />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item
                name="auto_send"
                label="自动发送（关闭则只生成草稿）"
                valuePropName="checked"
              >
                <Switch />
              </Form.Item>
            </Col>
          </Row>
          <Divider style={{ margin: '4px 0 16px' }} />
          <Form.Item
            name="system_prompt"
            label="系统提示词"
            extra="定义 AI 的人设、语气、回答边界"
          >
            <Input.TextArea
              rows={6}
              placeholder="例如：你是一名专业的客服，语气亲切简洁，回答不超过 3 句话，遇到无法处理的问题引导用户联系人工。"
            />
          </Form.Item>
        </Card>
      </Form>
    </>
  )
}

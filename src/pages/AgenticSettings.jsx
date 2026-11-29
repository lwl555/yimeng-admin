import React, { useEffect, useState } from 'react'
import {
  Card,
  Form,
  Select,
  Input,
  Slider,
  Switch,
  Button,
  App,
  Row,
  Col,
  Divider,
  Alert,
  Modal,
  Descriptions,
  Tag,
} from 'antd'
import { SaveOutlined, ApiOutlined, ThunderboltOutlined } from '@ant-design/icons'
import { supabase } from '../lib/supabase'

// 火山方舟 OpenAI 兼容端点。原版客户端自己不跑模型，全部经服务端 SSE 转发到豆包。
const ARK_BASE = 'https://ark.cn-beijing.volces.com/api/v3'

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
  // 模型名只给管理员/作者看，普通用户一律不展示
  const [isStaff, setIsStaff] = useState(false)

  useEffect(() => {
    ;(async () => {
      const { data: { user } } = await supabase.auth.getUser()
      try {
        const { data: r } = await supabase.rpc('ym_role')
        if (typeof r === 'string') setIsStaff(r === 'author' || r === 'admin')
      } catch {
        /* 读不到就按普通用户处理 */
      }
      const { data } = await supabase
        .from('ym_agent_settings')
        .select('*')
        .eq('user_id', user.id)
        .maybeSingle()
      if (data) form.setFieldsValue(data)
      else
        form.setFieldsValue({
          vision_model: 'doubao-seed-2-0-lite-260428',
          vision_api_base: ARK_BASE,
          text_model: 'doubao-seed-1-6-251015',
          text_api_base: ARK_BASE,
          temperature: 7,
          max_tokens: 800,
          auto_send: false,
          typing_speed: 60,
        })
    })()
  }, [form])

  const [testing, setTesting] = useState(false)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [preview, setPreview] = useState(null)

  // 只读取服务端脱敏配置：不签发租约、不吊销桌面端、不返回 Key
  const viewConfig = async () => {
    setTesting(true)
    try {
      const { data } = await supabase.auth.getSession()
      const token = data?.session?.access_token
      if (!token) {
        message.warning('登录已过期，请重新登录')
        return
      }
      const res = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL || 'https://wcnssyiqitugqfmcbdhe.supabase.co'}/functions/v1/model-token`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ action: 'preview' }),
        }
      )
      const json = await res.json().catch(() => ({}))
      if (!res.ok || !json?.ok) {
        throw new Error(json?.message || json?.error || `HTTP ${res.status}`)
      }
      setPreview(json.preview || {})
      setPreviewOpen(true)
    } catch (e) {
      message.error('读取配置失败：' + (e?.message || e))
    } finally {
      setTesting(false)
    }
  }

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
          <p>调整回复风格与生成策略（模型由平台统一提供）</p>
        </div>
        {isStaff && (
          <Button icon={<ApiOutlined />} loading={testing} onClick={viewConfig} style={{ marginRight: 10 }}>
            查看当前模型配置
          </Button>
        )}
        <Button type="primary" icon={<SaveOutlined />} loading={saving} onClick={save}>
          保存设置
        </Button>
      </div>

      <Alert
        style={{ marginBottom: 18 }}
        type="success"
        showIcon
        icon={<ThunderboltOutlined />}
        message="模型已由平台统一配置，无需填写密钥"
        description="视觉模型与密钥由管理员在服务端统一维护，登录后自动下发，本地程序直接连接。你在本页只需调整回复风格、提示词和生成策略，保存后同步到本地客户端。"
      />

      {!isStaff && (
        <Alert
          style={{ marginBottom: 18 }}
          type="info"
          showIcon
          message="模型名称与接口由平台统一维护"
          description="这里不需要选择模型。你只需要调整下面的回复风格、提示词和生成策略，保存后同步到本地客户端。"
        />
      )}

      <Form form={form} layout="vertical">
        {isStaff && (
        <Row gutter={18}>
          <Col xs={24} lg={12}>
            <Card title="视觉模型（识别屏幕）" variant="borderless">
              <Form.Item
                name="vision_model"
                label="视觉模型"
                extra="仅作偏好记录，实际以下发的服务端配置为准"
              >
                <Select options={VISION_MODELS} />
              </Form.Item>
            </Card>
          </Col>
          <Col xs={24} lg={12}>
            <Card title="回复模型（生成内容）" variant="borderless">
              <Form.Item
                name="text_model"
                label="文本模型"
                extra="仅作偏好记录，实际以下发的服务端配置为准"
              >
                <Select options={TEXT_MODELS} showSearch />
              </Form.Item>
            </Card>
          </Col>
        </Row>
        )}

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

      <Modal
        title="当前模型配置（脱敏）"
        open={previewOpen}
        onCancel={() => setPreviewOpen(false)}
        footer={[
          <Button key="close" type="primary" onClick={() => setPreviewOpen(false)}>
            关闭
          </Button>,
        ]}
        width={560}
      >
        <Descriptions column={1} size="small" bordered>
          <Descriptions.Item label="视觉模型">{preview?.vision_model || '-'}</Descriptions.Item>
          <Descriptions.Item label="文本模型">{preview?.text_model || '-'}</Descriptions.Item>
          <Descriptions.Item label="接口地址">{preview?.base_url || '-'}</Descriptions.Item>
          <Descriptions.Item label="租约时长">{preview?.lease_minutes ?? '-'} 分钟</Descriptions.Item>
          <Descriptions.Item label="心跳间隔">{preview?.heartbeat_seconds ?? '-'} 秒</Descriptions.Item>
          <Descriptions.Item label="断连作废">{preview?.offline_grace_seconds ?? '-'} 秒</Descriptions.Item>
          <Descriptions.Item label="配置版本">v{preview?.config_version ?? '-'}</Descriptions.Item>
          <Descriptions.Item label="服务状态">
            {preview?.enabled ? <Tag color="success">已启用</Tag> : <Tag color="error">已关闭</Tag>}
          </Descriptions.Item>
          <Descriptions.Item label="密钥">
            {preview?.has_key ? <Tag color="blue">已配置（不显示明文）</Tag> : <Tag color="warning">未配置</Tag>}
          </Descriptions.Item>
        </Descriptions>
        <div style={{ color: '#8a94a6', fontSize: 12, marginTop: 12 }}>
          此处仅展示服务端脱敏信息，不会申请或吊销任何密钥，也不会影响桌面客户端。
        </div>
      </Modal>
    </>
  )
}

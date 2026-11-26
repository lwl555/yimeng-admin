import React, { useState } from 'react'
import { Card, Form, Input, Button, Alert, App, Steps, Typography } from 'antd'
import { ApiOutlined, CheckCircleOutlined } from '@ant-design/icons'
import { configError } from '../lib/supabase'

const { Paragraph, Text } = Typography
const { Step } = Steps

// 未配置 Supabase 时的引导页：教用户填 .env 并重新构建
export default function Setup() {
  const { message } = App.useApp()
  const [form] = Form.useForm()
  const [tested, setTested] = useState(false)

  const test = async () => {
    const { url, key } = await form.validateFields()
    try {
      const res = await fetch(`${url.replace(/\/$/, '')}/auth/v1/health`, {
        headers: { apikey: key },
      })
      if (res.ok) {
        setTested(true)
        message.success('连接成功')
      } else {
        message.error(`连接失败：HTTP ${res.status}`)
      }
    } catch (e) {
      message.error('无法连接，请检查 URL 是否正确')
    }
  }

  return (
    <div style={{ minHeight: '100vh', background: '#f3f6f9', padding: '48px 16px' }}>
      <Card style={{ maxWidth: 680, margin: '0 auto' }} variant="borderless">
        <h2 style={{ marginTop: 0 }}>首次配置</h2>
        <Paragraph type="secondary">
          管理后台需要连接你的 Supabase 项目。请按下面三步完成配置。
        </Paragraph>

        {configError && (
          <Alert
            type="warning"
            showIcon
            style={{ marginBottom: 16 }}
            message="检测到配置问题"
            description={configError}
          />
        )}

        <Steps direction="vertical" size="small" style={{ margin: '22px 0' }}>
          <Step
            status="process"
            title="获取项目地址与 anon key"
            description={
              <Text type="secondary">
                打开 Supabase Dashboard → 你的项目 → Project Settings → API，
                复制 <Text code>Project URL</Text> 和 <Text code>anon public</Text> key。
              </Text>
            }
          />
          <Step
            status="process"
            title="写入 .env 文件"
            description={
              <pre
                style={{
                  background: '#0f1b2b',
                  color: '#c8d6e5',
                  padding: 12,
                  borderRadius: 8,
                  fontSize: 12,
                  overflowX: 'auto',
                }}
              >
{`VITE_SUPABASE_URL=https://xxxx.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGciOi...`}
              </pre>
            }
          />
          <Step
            status="process"
            title="执行数据库脚本并重新构建"
            description={
              <Text type="secondary">
                在 Supabase SQL Editor 里执行项目里的{' '}
                <Text code>supabase/schema.sql</Text>，然后运行{' '}
                <Text code>npm run build</Text>。
              </Text>
            }
          />
        </Steps>

        <Alert
          type="info"
          showIcon
          icon={<ApiOutlined />}
          message="先测试连接"
          description="填在下面只用于即时校验，不会保存。真正生效仍需写入 .env 并重新构建。"
          style={{ marginBottom: 18 }}
        />

        <Form form={form} layout="vertical">
          <Form.Item name="url" label="Project URL" rules={[{ required: true }]}>
            <Input placeholder="https://xxxx.supabase.co" />
          </Form.Item>
          <Form.Item name="key" label="anon public key" rules={[{ required: true }]}>
            <Input.Password placeholder="eyJhbGciOi..." />
          </Form.Item>
          <Button type="primary" onClick={test} icon={<CheckCircleOutlined />}>
            测试连接
          </Button>
          {tested && (
            <Alert
              style={{ marginTop: 16 }}
              type="success"
              showIcon
              message="连接正常"
              description="现在把这两个值写进 .env，执行 supabase/schema.sql，然后重新构建即可。"
            />
          )}
        </Form>
      </Card>
    </div>
  )
}

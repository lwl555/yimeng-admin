// 模型密钥获取教程 —— 仅作者与管理员后台可见（普通用户看不到这个标签页）
import React, { useMemo, useState } from 'react'
import { Alert, Button, Card, Collapse, Space, Steps, Tag, Typography } from 'antd'
import { ExportOutlined, KeyOutlined, SafetyCertificateOutlined } from '@ant-design/icons'

const { Title, Paragraph, Text, Link } = Typography

const PDF_URL = `${import.meta.env.BASE_URL}tutorial/doubao-api-key.pdf`

const FAQ = [
  {
    q: '为什么必须用作者/管理员的账号去开通，不能让每个用户自己填？',
    a: '密钥是全平台共用的一个。如果下发给每个用户，任何一个人拿到 Key 就能无限调用，账单会失控。现在的做法是：密钥只存在服务端，客户端登录后领一个短期租约，租约到期自动续，后台随时能一键吊销。'
  },
  {
    q: '提示 ModelNotOpen / 模型未开通怎么办？',
    a: '火山方舟的控制台里，「开通管理」只完成了账号级授权，还需要在「在线推理」里为具体模型创建推理接入点，或者确认该模型已在本账号下开通。两个模型都要开：视觉模型 doubao-seed-2-0-lite、文本模型 doubao-seed-1-6。'
  },
  {
    q: '一个 Key 能同时给多少人用？',
    a: '技术上不限，但受火山方舟账号的并发与配额限制。实际用量取决于同时在线的客户端数量与每轮截图频率。建议先用小规模验证，再按后台「在线设备」页的实际并发逐步放开。'
  },
  {
    q: '换 Key 之后用户需要重新登录吗？',
    a: '不需要。保存新 Key 会自动把配置版本号 +1，所有已下发的旧密钥立即失效，客户端在下一次续期（最多 2 小时）时自动换到新 Key。想让它立刻生效，可以在「在线设备」里对具体用户点「吊销密钥」。'
  },
  {
    q: 'Key 泄露了怎么处理？',
    a: '两件事同时做：1）去火山方舟控制台把旧 Key 删除或禁用；2）在后台填一个新 Key 并保存。保存动作会自动吊销全网旧租约，旧 Key 即使被人拿到也已经无法再通过平台下发。'
  }
]

export default function TutorialPanel() {
  const [showPdf, setShowPdf] = useState(true)
  const base = useMemo(() => PDF_URL, [])

  return (
    <Space direction="vertical" size={16} style={{ width: '100%' }}>
      <Alert
        type="info"
        showIcon
        icon={<SafetyCertificateOutlined />}
        message="这个页面只有作者和管理员能看到，普通用户没有配置密钥的入口"
        description={
          <Text type="secondary" style={{ fontSize: 12 }}>
            密钥保存在服务端，客户端永远拿不到完整 Key，只拿短期租约。所以配置一次，所有用户自动生效。
          </Text>
        }
      />

      <Card size="small" title="三步拿到可用的 API Key">
        <Steps
          direction="vertical"
          size="small"
          current={-1}
          items={[
            {
              title: '注册火山引擎账号并实名',
              description: (
                <Text type="secondary">
                  打开 <Link href="https://www.volcengine.com/" target="_blank">volcengine.com</Link>{' '}
                  注册，手机号即可。首次调用一般需要完成实名认证。
                </Text>
              )
            },
            {
              title: '在火山方舟开通两个模型',
              description: (
                <Space direction="vertical" size={2}>
                  <Text type="secondary">
                    进入 <Link href="https://console.volcengine.com/ark" target="_blank">火山方舟控制台</Link>
                    →「开通管理」，把下面两个模型都开通：
                  </Text>
                  <Space size={4} wrap>
                    <Tag color="blue">doubao-seed-2-0-lite（视觉）</Tag>
                    <Tag color="purple">doubao-seed-1-6（文本）</Tag>
                  </Space>
                  <Text type="danger" style={{ fontSize: 12 }}>
                    只开一个会导致「定位能用、回复报错」或反过来。两个都要开。
                  </Text>
                </Space>
              )
            },
            {
              title: '创建 API Key 并填到本后台',
              description: (
                <Text type="secondary">
                  控制台右上角「API Key 管理」→ 新建 → 复制。
                  然后回到「模型服务」页，粘贴到「新的 API Key」里，点保存配置。
                  保存后可以点「测试新密钥」当场验证是否可用。
                </Text>
              )
            }
          ]}
        />
      </Card>

      <Card
        size="small"
        title={
          <Space>
            <KeyOutlined />
            图文教程（原版 PDF）
          </Space>
        }
        extra={
          <Space>
            <Button size="small" onClick={() => setShowPdf((v) => !v)}>
              {showPdf ? '收起' : '展开'}
            </Button>
            <Button
              size="small"
              type="link"
              icon={<ExportOutlined />}
              href={base}
              target="_blank"
              rel="noreferrer"
            >
              新窗口打开
            </Button>
          </Space>
        }
      >
        {showPdf ? (
          <iframe
            src={base}
            title="豆包大模型 API Key 获取图文教程"
            style={{
              width: '100%',
              height: 720,
              border: '1px solid #e5e9f0',
              borderRadius: 8,
              background: '#fff'
            }}
          />
        ) : (
          <Text type="secondary">
            已收起。点「展开」重新查看，或点右上角「新窗口打开」在浏览器里阅读。
          </Text>
        )}
      </Card>

      <Card size="small" title="常见问题">
        <Collapse
          size="small"
          items={FAQ.map((item, i) => ({
            key: String(i),
            label: item.q,
            children: <Paragraph style={{ marginBottom: 0 }}>{item.a}</Paragraph>
          }))}
        />
      </Card>

      <Alert
        type="warning"
        showIcon
        message="安全提醒"
        description={
          <Text style={{ fontSize: 12.5 }}>
            不要把 Key 发到微信群、QQ 群或任何公开场合。平台侧只保存 Key 的后 4 位用于回显，
            完整 Key 只在保存那一刻经过一次网络传输。怀疑泄露就立刻在火山方舟删除旧 Key，
            再到本页保存新的。
          </Text>
        }
      />
    </Space>
  )
}

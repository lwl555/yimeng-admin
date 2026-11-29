// 使用说明 —— 按当前登录角色展示对应的操作流程
//
// 为什么要分角色写：
//   普通用户只碰客户端；管理员多一个后台；作者再多模型、定价、公告、风控。
//   混在一起写，用户会照着别人的步骤操作然后发现按钮不存在。
import React, { useEffect, useMemo, useState } from 'react'
import { Alert, Card, Collapse, Space, Steps, Tag, Typography } from 'antd'
import {
  BookOutlined,
  CloudServerOutlined,
  DesktopOutlined,
  GlobalOutlined,
  SafetyCertificateOutlined,
  TeamOutlined,
  UserOutlined,
} from '@ant-design/icons'
import { supabase } from '../lib/supabase'

const { Title, Paragraph, Text } = Typography

const ROLE_META = {
  user: { label: '普通用户', color: 'default', icon: <UserOutlined /> },
  admin: { label: '管理员', color: 'blue', icon: <TeamOutlined /> },
  author: { label: '作者', color: 'gold', icon: <SafetyCertificateOutlined /> },
}

/** 客户端操作流程：三种角色都一致 */
const CLIENT_STEPS = [
  {
    title: '安装',
    desc: '双击安装包，欢迎页 → 同意协议 → 选择安装盘（建议非系统盘）→ 安装。装完桌面会出现「集梦Ai」图标。',
  },
  {
    title: '登录',
    desc: '打开程序后会自动跳转浏览器登录页。输入管理员给你的账号和密码，登录成功后自动回到程序。',
  },
  {
    title: '选目标平台',
    desc: '主界面「目标应用」里点你要接管的软件（微信 / 企业微信 / 抖音 / 小红书等）。如果列表里没有，点「更多」。',
  },
  {
    title: '框选窗口',
    desc: '按提示把聊天窗口拖到指定位置。视觉识别模式下程序会自动找窗口，不需要精确框选；其他模式需要按提示框出区域。',
  },
  {
    title: '启动引擎',
    desc: '点底部「启动引擎」。程序开始定时截屏识别，检测到对方新消息时自动生成回复。',
  },
  {
    title: '看状态',
    desc: '运行日志里能看到每一轮的分析结果。要停就再点一次按钮。关掉程序即停止，不会在后台偷跑。',
  },
]

/** 后台操作：管理员 */
const ADMIN_STEPS = [
  {
    title: '登录后台',
    desc: '用账号密码登录。地址由你的服务商提供。登录后看到「团队管理」「在线设备」「公告」等标签页。',
  },
  {
    title: '给员工开号',
    desc: '团队管理 → 新建账号。填手机号（或自定义账号名）和初始密码，设置每日在线配额，创建后把账号密码发给对方。不需要邮箱。',
  },
  {
    title: '调整配额',
    desc: '每个人的「每日配额」可以单独改。0 表示不限。到量后客户端会在下一次心跳时停引擎，次日自动清零。',
  },
  {
    title: '看谁在线',
    desc: '在线设备页，15 分钟内有心跳的算在线。能看到设备号、最后心跳时间、心跳次数。',
  },
  {
    title: '停用与吊销',
    desc: '「吊销密钥」让对方 5 分钟内停引擎但还能重新登录；「封号」则账号无法再登录。',
  },
  {
    title: '续费',
    desc: '后台会显示剩余天数，到期前 7 天登录会弹窗提醒。付款后由服务商在后台点「续费」，名下所有员工自动一并延期。',
  },
]

/** 后台操作：作者 */
const AUTHOR_STEPS = [
  {
    title: '配模型密钥',
    desc: '「模型服务」页粘贴火山方舟的 API Key，保存后点「测试新密钥」验证。密钥只存服务端，客户端登录后领短期租约。',
  },
  {
    title: '创建管理员',
    desc: '团队管理里可以把账号设为管理员。管理员名额只有 1 个，授予新管理员时原管理员自动降级。',
  },
  {
    title: '定价',
    desc: '「定价管理」页改价格与周期。数据库层限定只有作者能写，管理员绕过界面调接口也会被拒。',
  },
  {
    title: '定向公告',
    desc: '公告可以发给全体、仅管理员、仅普通用户，也可以指定某个账号或某台机器。客户端 5 分钟内会拉到。',
  },
  {
    title: '风控',
    desc: '在线设备页可以单独吊销某台机器的密钥，或直接封号。「一键吊销全部密钥」是核按钮，只有作者能点。',
  },
  {
    title: '版本更新',
    desc: '发新版后改 version.json 的版本号，客户端启动 6 秒后会自动比对并提示更新。',
  },
]

function StepList({ items }) {
  return (
    <Steps
      direction="vertical"
      size="small"
      current={-1}
      items={items.map((s) => ({
        title: s.title,
        description: <Text type="secondary">{s.desc}</Text>,
      }))}
    />
  )
}

export default function HelpPanel() {
  const [role, setRole] = useState('user')

  useEffect(() => {
    supabase
      .rpc('ym_my_status')
      .then(({ data, error }) => {
        if (error) return
        const row = Array.isArray(data) ? data[0] : data
        if (row?.role) setRole(row.role)
      })
      .catch(() => {})
  }, [])

  const meta = ROLE_META[role] || ROLE_META.user

  // 只展开当前角色相关的部分，其它角色折叠起来当参考
  const defaultOpen = useMemo(() => {
    if (role === 'author') return ['client', 'admin', 'author', 'map']
    if (role === 'admin') return ['client', 'admin', 'map']
    return ['client', 'map']
  }, [role])

  const items = [
    {
      key: 'client',
      label: (
        <Space>
          <DesktopOutlined />
          <span>桌面程序怎么用</span>
          <Tag>所有角色通用</Tag>
        </Space>
      ),
      children: <StepList items={CLIENT_STEPS} />,
    },
    {
      key: 'admin',
      label: (
        <Space>
          <TeamOutlined />
          <span>管理员后台怎么用</span>
          {role === 'admin' && <Tag color="blue">你当前是管理员</Tag>}
        </Space>
      ),
      children:
        role === 'user' ? (
          <Alert
            type="info"
            showIcon
            message="这一节是给管理员看的"
            description="你是普通用户，没有后台权限，只需要看上一节「桌面程序怎么用」。"
          />
        ) : (
          <StepList items={ADMIN_STEPS} />
        ),
    },
    {
      key: 'author',
      label: (
        <Space>
          <SafetyCertificateOutlined />
          <span>作者后台怎么用</span>
          {role === 'author' && <Tag color="gold">你当前是作者</Tag>}
        </Space>
      ),
      children:
        role !== 'author' ? (
          <Alert
            type="warning"
            showIcon
            message="这一节只有作者能操作"
            description="涉及模型密钥、定价、全网吊销，普通账号没有这些入口。"
          />
        ) : (
          <StepList items={AUTHOR_STEPS} />
        ),
    },
    {
      key: 'map',
      label: (
        <Space>
          <GlobalOutlined />
          <span>哪个界面显示哪些信息</span>
        </Space>
      ),
      children: (
        <Space direction="vertical" size={12} style={{ width: '100%' }}>
          <Card size="small" title={<Space><DesktopOutlined />桌面程序（客户端）</Space>}>
            <Paragraph type="secondary" style={{ marginBottom: 6 }}>
              只显示「怎么把活干完」的信息，不显示经营数据：
            </Paragraph>
            <Text type="secondary" style={{ fontSize: 12.5, lineHeight: 1.9 }}>
              · 引擎状态（待命 / 运行中）、目标应用、运行日志<br />
              · 基础配置里的模型状态、密钥剩余时间、今日已用时长<br />
              · 设置里的平台选择、窗口框选、提示词<br />
              · 顶部公告横幅（管理员或作者发布的）
            </Text>
          </Card>

          <Card size="small" title={<Space><CloudServerOutlined />管理员后台</Space>}>
            <Paragraph type="secondary" style={{ marginBottom: 6 }}>
              只显示「自己名下」的数据，看不到别人的：
            </Paragraph>
            <Text type="secondary" style={{ fontSize: 12.5, lineHeight: 1.9 }}>
              · 自己名下员工的账号、配额、在线状态<br />
              · 自己的服务到期日与续费入口<br />
              · 公告（可以发，但发不了给别人的员工）<br />
              · 看不到：模型密钥、定价、全网设备、别人的账单
            </Text>
          </Card>

          <Card size="small" title={<Space><SafetyCertificateOutlined />作者后台</Space>}>
            <Paragraph type="secondary" style={{ marginBottom: 6 }}>
              看全部：
            </Paragraph>
            <Text type="secondary" style={{ fontSize: 12.5, lineHeight: 1.9 }}>
              · 所有账号、所有在线设备、所有人的到期日<br />
              · 模型密钥、心跳参数、一键全网吊销<br />
              · 定价与套餐<br />
              · 公告（可定向到具体账号或具体机器）<br />
              · 审计日志
            </Text>
          </Card>

          <Alert
            type="info"
            showIcon
            message="一个原则"
            description={
              <Text style={{ fontSize: 12.5 }}>
                凡是「会影响别人」的操作（改价、改模型密钥、全网吊销、跨账号公告），都只在作者后台；
                凡是「只管自己人」的操作，管理员就能做。这样即使管理员账号泄露，影响范围也只在他自己的名下。
              </Text>
            }
          />
        </Space>
      ),
    },
  ]

  return (
    <Space direction="vertical" size={16} style={{ width: '100%' }}>
      <Alert
        type="info"
        showIcon
        icon={<BookOutlined />}
        message={`当前登录身份：${meta.label}`}
        description={
          <Text type="secondary" style={{ fontSize: 12.5 }}>
            下面的说明按你的权限展开。灰色标签的内容说明你的账号没有这部分权限，
            照着操作会找不到按钮。
          </Text>
        }
      />

      <Card size="small">
        <Collapse items={items} defaultActiveKey={defaultOpen} />
      </Card>

      <Alert
        type="warning"
        showIcon
        message="遇到问题先看这几条"
        description={
          <Text style={{ fontSize: 12.5, lineHeight: 1.9 }}>
            · 打不开引擎：先看「基础配置」里的密钥状态，显示「未登录」或「已过期」就是账号问题<br />
            · 程序自动关掉了：可能是账号在网页端退出，或服务到期<br />
            · 提示「服务已到期」：联系服务商续费，续费后几分钟内自动恢复<br />
            · 提示「密钥已绑定其它设备」：换电脑了，需要管理员重新确认
          </Text>
        }
      />
    </Space>
  )
}

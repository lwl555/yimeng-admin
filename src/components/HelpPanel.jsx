// 使用说明 —— 按当前登录角色展示对应的操作流程
//
// 为什么要分角色写：
//   普通用户只碰客户端；管理员能进后台（团队、设备、模型、定价、算力、公告）；
//   作者再多客户管理 / 任务总览 / 订单总览 / 审计日志，以及改角色、删号、一键吊销全部密钥、售后在保。
//   混在一起写，用户会照着别人的步骤操作然后发现按钮不存在。
//
// 2026-12-15 更新：模型配置历史/上下线/回滚、团队账号超级详情、商业数据管理员可自由调。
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

const { Paragraph, Text } = Typography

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

/** 后台操作：管理员（author 与 admin 都能看，管理员只操作自己名下的普通用户） */
const ADMIN_STEPS = [
  {
    title: '登录后台',
    desc: '用管理员或作者账号登录（普通用户不能进后台）。顶部标题：管理员显示「管理后台」，作者显示「作者后台」。',
  },
  {
    title: '团队管理（默认页）',
    desc: '顶部统计：全部账号 / 普通用户 / 管理员 / 已停用；可按账号、角色、状态筛选。列表有角色、套餐、算力余额、当日已用/配额、累计赠送/消耗、创建时间。管理员只能看到并管理自己名下的普通用户。',
  },
  {
    title: '账号超级详情（「详情」按钮）',
    desc: '点任意账号行的「详情」，右侧抽屉一屏看全：关键指标、基础资料、套餐·配额·算力·在保、客户端/智能体设置、设备与租约、模型用量与算力流水、订单、回复记录+客户端日志、渠道绑定+审计。',
  },
  {
    title: '在详情抽屉里直接管理',
    desc: '编辑资料、调整算力、续费、重置密码、重置当日用量、设置代理模型、吊销/恢复该账号全部设备。其中「售后在保时间」「升降角色」「删除账号」只有作者能点。',
  },
  {
    title: '列表快捷操作',
    desc: '不用开抽屉也能直接点：详情、密码（重置登录密码）、额度（调算力）、停用/恢复。作者额外有：续费 30 天、改角色、删除。',
  },
  {
    title: '在线设备',
    desc: '15 分钟内有心跳算在线，30 秒自动刷新。显示账号、角色、应用、阶段、最后动作/错误、窗口标题、心跳次数、最近心跳；可吊销该账号设备，或直接停用账号（管理员仅名下）。',
  },
  {
    title: '定价 / 算力 / 模型服务（管理员都能改）',
    desc: '「定价管理」可新增套餐、改价、周期、赠送点数、内容、排序、推荐、上下架、删除；「算力与额度」可管善力包（增删改、上下架）、每模型消耗费率、计费设置；「模型服务」可看当前配置、立即上线/下线、回滚历史版本、测试并保存新密钥；顶部「模型管理」可并存多套配置并上下线。改动全站生效，操作前确认。',
  },
]

/** 后台操作：作者专属 */
const AUTHOR_STEPS = [
  {
    title: '模型服务与模型管理',
    desc: '「模型服务」页：当前状态卡一键「立即上线 / 立即下线」；当前配置表单（模型接口、密钥与租约）可测试新密钥、保存；「历史配置」列出版本、时间、变更、接口模型、密钥掩码、参数、操作者，可「恢复上线」或「回滚并下线」；下面是最近签发记录。顶部「模型管理」页：多套配置并存，Tabs「当前配置 / 历史配置」，支持新增、编辑、上线、下线、删除；历史行可「恢复并上线」或「恢复（不上线）」。',
  },
  {
    title: '一键吊销全部密钥（仅作者）',
    desc: '「模型服务」页底部的「一键吊销全部密钥」是核按钮，只有你能点；管理员看不到这个按钮。',
  },
  {
    title: '团队与角色',
    desc: '团队管理能看到全部账号（管理员只看自己名下）。可创建管理员或普通用户，可改角色（作者 / 管理员 / 普通用户）、封号、删除、给任意非作者账号续费 30 天。管理员只能给自己名下创建和管理普通用户。',
  },
  {
    title: '定价 / 商业数据',
    desc: '「定价管理」管套餐；「算力与额度」管善力包、每模型消耗费率、计费设置；顶部「善力与订单」管善力产品、费率、支付设置（单价、弹窗文案、下单微信号、收款二维码）、订单与使用明细。作者与管理员都能改。',
  },
  {
    title: '客户管理 / 任务总览 / 订单总览 / 审计日志',
    desc: '这四个标签页只有作者能看（管理员看不到）。客户管理可看全部客户并新增客户账号；任务总览 / 订单总览按全平台汇总；审计日志记录所有后台敏感操作。',
  },
  {
    title: '售后在保与公告',
    desc: '「算力与额度 → 管理员与在保」只有作者能改（售后在保、服务器在保）。公告可以发给全体、仅管理员、仅普通用户，也可以定向到某个账号或某台机器。',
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

function InfoCard({ icon, title, intro, lines }) {
  return (
    <Card size="small" title={<Space>{icon}{title}</Space>}>
      <Paragraph type="secondary" style={{ marginBottom: 6 }}>
        {intro}
      </Paragraph>
      <Text type="secondary" style={{ fontSize: 12.5, lineHeight: 1.9 }}>
        {lines.map((l, i) => (
          <React.Fragment key={i}>
            · {l}
            <br />
          </React.Fragment>
        ))}
      </Text>
    </Card>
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
          <span>管理后台怎么用（管理员 / 作者）</span>
          {role === 'admin' && <Tag color="blue">你当前是管理员</Tag>}
        </Space>
      ),
      children:
        role === 'user' ? (
          <Alert
            type="info"
            showIcon
            message="这一节是给管理员 / 作者看的"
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
          <span>作者专属操作</span>
          {role === 'author' && <Tag color="gold">你当前是作者</Tag>}
        </Space>
      ),
      children:
        role !== 'author' ? (
          <Alert
            type="warning"
            showIcon
            message="这一节只有作者能操作"
            description="涉及改角色、删号、一键吊销全部密钥、售后在保、客户管理与审计日志，管理员账号没有这些入口。"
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
          <span>哪个界面显示哪些信息 / 谁有什么权限</span>
        </Space>
      ),
      children: (
        <Space direction="vertical" size={12} style={{ width: '100%' }}>
          <InfoCard
            icon={<DesktopOutlined />}
            title="桌面程序（客户端）"
            intro="只显示「怎么把活干完」的信息，不显示经营数据："
            lines={[
              '引擎状态（待命 / 运行中）、目标应用、运行日志',
              '基础配置里的模型状态、密钥剩余时间、今日已用时长',
              '设置里的平台选择、窗口框选、提示词',
              '顶部公告横幅（管理员或作者发布的）',
            ]}
          />

          <InfoCard
            icon={<TeamOutlined />}
            title="管理员后台"
            intro="能进后台，但只看自己名下的员工与设备："
            lines={[
              '可见标签：团队管理（自己名下普通用户）、在线设备（自己名下）、定价管理、算力与额度、平台动态、公告、模型服务、密钥教程、使用说明；顶部：用户管理 / 模型管理 / 善力与订单 / 运行状态',
              '能改：自己名下普通用户的资料/密码/额度/状态、模型配置与上下线/回滚、套餐与善力包/费率/支付设置、公告',
              '看不到：客户管理、任务总览、订单总览、审计日志（仅作者）',
              '不能做：修改角色、删除账号、一键吊销全部密钥、售后在保时间（仅作者）',
            ]}
          />

          <InfoCard
            icon={<SafetyCertificateOutlined />}
            title="作者后台"
            intro="全能："
            lines={[
              '所有账号、所有在线设备、全平台任务 / 订单 / 审计日志 / 客户管理',
              '模型配置当前与历史版本、上线/下线/回滚、一键吊销全部密钥',
              '套餐定价、善力包与费率、支付与联系方式、公告（可定向账号或机器）',
              '创建管理员 / 普通用户、改角色、封号、删号、续费、售后在保时间',
            ]}
          />

          <Alert
            type="info"
            showIcon
            message="操作前看一眼"
            description={
              <Text style={{ fontSize: 12.5, lineHeight: 1.9 }}>
                · 模型服务「立即上线 / 立即下线」、改价、上下架善力包、改费率 = 全站所有客户立即受影响，改完先自己测一下客户端。<br />
                · 不可逆动作（改角色、删号、回滚模型历史版本、一键吊销全部密钥）只有作者能做，或需要二次确认。<br />
                · 吊销某台设备 / 停用账号只影响目标账号，恢复后下一次心跳（≤30 秒）自动恢复。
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
            下面的说明按你的权限展开。折叠起来的内容说明你的账号没有这部分权限，照着操作会找不到按钮。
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
            · 提示「密钥已绑定其它设备」：换电脑了，需要管理员重新确认<br />
            · 提示「本机授权已被管理员吊销」：到「在线设备」或「团队管理 → 详情」里恢复设备，或联系管理员处理
          </Text>
        }
      />
    </Space>
  )
}

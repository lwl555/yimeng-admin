import React, { useState } from 'react'
import { Layout, Menu, Avatar, Dropdown, Tag, Space } from 'antd'
import {
  MessageOutlined,
  HistoryOutlined,
  AppstoreOutlined,
  BookOutlined,
  RobotOutlined,
  ApiOutlined,
  PlayCircleOutlined,
  FileTextOutlined,
  ThunderboltOutlined,
  UserOutlined,
  WalletOutlined,
  CrownOutlined,
  SettingOutlined,
  TeamOutlined,
  CloudServerOutlined,
  LogoutOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  SafetyCertificateOutlined,
} from '@ant-design/icons'
import { Outlet, useNavigate, useLocation } from 'react-router-dom'
import { supabase } from '../lib/supabase'

const { Header, Sider, Content } = Layout

// 菜单结构依据反编译出的原版路由还原
const MENU = [
  {
    key: 'work',
    label: '工作台',
    type: 'group',
    children: [
      { key: '/chat', icon: <MessageOutlined />, label: '智能对话' },
      { key: '/chat-history', icon: <HistoryOutlined />, label: '对话历史' },
    ],
  },
  {
    key: 'automation',
    label: '自动化',
    type: 'group',
    children: [
      { key: '/tasks', icon: <AppstoreOutlined />, label: '任务管理' },
      { key: '/agentic-settings', icon: <RobotOutlined />, label: '智能体设置' },
      { key: '/knowledge', icon: <BookOutlined />, label: '知识库' },
      { key: '/coze-workflow', icon: <ApiOutlined />, label: '工作流' },
      { key: '/proactive', icon: <ThunderboltOutlined />, label: '主动智能' },
    ],
  },
  {
    key: 'insight',
    label: '洞察',
    type: 'group',
    children: [
      { key: '/replay', icon: <PlayCircleOutlined />, label: '工作流回放' },
      { key: '/reports', icon: <FileTextOutlined />, label: '运行报告' },
      { key: '/user-profiles', icon: <TeamOutlined />, label: '用户画像' },
    ],
  },
  {
    key: 'account',
    label: '账户',
    type: 'group',
    children: [
      { key: '/profile', icon: <UserOutlined />, label: '个人中心' },
      { key: '/profile/points', icon: <WalletOutlined />, label: '积分明细' },
      { key: '/pricing', icon: <CrownOutlined />, label: '套餐与充值' },
      { key: '/account', icon: <SafetyCertificateOutlined />, label: '账号绑定' },
      { key: '/open-platform', icon: <CloudServerOutlined />, label: '开放平台' },
      { key: '/settings', icon: <SettingOutlined />, label: '系统设置' },
      { key: '/preferences', icon: <SettingOutlined />, label: '偏好设置' },
    ],
  },
]

const TITLES = {
  '/chat': '智能对话',
  '/chat-history': '对话历史',
  '/tasks': '任务管理',
  '/tasks/create': '新建任务',
  '/agentic-settings': '智能体设置',
  '/knowledge': '知识库',
  '/coze-workflow': '工作流',
  '/proactive': '主动智能',
  '/replay': '工作流回放',
  '/reports': '运行报告',
  '/user-profiles': '用户画像',
  '/profile': '个人中心',
  '/profile/points': '积分明细',
  '/pricing': '套餐与充值',
  '/account': '账号绑定',
  '/open-platform': '开放平台',
  '/settings': '系统设置',
  '/preferences': '偏好设置',
}

export default function AppLayout() {
  const [collapsed, setCollapsed] = useState(false)
  const navigate = useNavigate()
  const location = useLocation()

  // 菜单高亮：只在真实存在的菜单项里匹配，避免 /tasks/create 这类子路由没有高亮
  const menuKeys = MENU.flatMap((g) => g.children.map((c) => c.key))
  const selectedKey =
    menuKeys
      .filter(
        (k) => location.pathname === k || location.pathname.startsWith(k + '/')
      )
      .sort((a, b) => b.length - a.length)[0] || '/chat'

  const title = TITLES[selectedKey] || '管理后台'

  const userMenu = {
    items: [
      { key: 'profile', icon: <UserOutlined />, label: '个人中心' },
      { key: 'points', icon: <WalletOutlined />, label: '积分明细' },
      { type: 'divider' },
      { key: 'logout', icon: <LogoutOutlined />, label: '退出登录', danger: true },
    ],
    onClick: async ({ key }) => {
      if (key === 'profile') navigate('/profile')
      else if (key === 'points') navigate('/profile/points')
      else if (key === 'logout') {
        await supabase.auth.signOut()
        navigate('/login', { replace: true })
      }
    },
  }

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Sider
        collapsible
        collapsed={collapsed}
        onCollapse={setCollapsed}
        trigger={null}
        width={232}
        style={{ position: 'sticky', top: 0, height: '100vh', overflow: 'auto' }}
      >
        <div className="app-logo">
          <div className="app-logo-mark">伊</div>
          <span className="logo-text">伊梦分身</span>
        </div>
        <Menu
          theme="dark"
          mode="inline"
          selectedKeys={[selectedKey]}
          defaultOpenKeys={['work', 'automation', 'insight', 'account']}
          items={MENU}
          onClick={({ key }) => navigate(key)}
          style={{ borderInlineEnd: 'none' }}
        />
      </Sider>
      <Layout>
        <Header className="app-header">
          <Space size={14}>
            <span
              onClick={() => setCollapsed((v) => !v)}
              style={{ cursor: 'pointer', fontSize: 18, color: '#527199' }}
            >
              {collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
            </span>
            <span className="app-header-title">{title}</span>
            <Tag color="blue" style={{ marginLeft: 4 }}>
              管理后台
            </Tag>
          </Space>

          <div className="app-header-right">
            <Tag color="gold">标准版</Tag>
            <Dropdown menu={userMenu} placement="bottomRight">
              <Space style={{ cursor: 'pointer' }}>
                <Avatar
                  size={32}
                  style={{ background: 'linear-gradient(135deg,#527199,#0c8ce9)' }}
                  icon={<UserOutlined />}
                />
              </Space>
            </Dropdown>
          </div>
        </Header>
        <Content className="app-content">
          <Outlet />
        </Content>
      </Layout>
    </Layout>
  )
}

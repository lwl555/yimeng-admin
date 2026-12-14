import React from 'react'
import { Button, Space } from 'antd'
import {
  TeamOutlined,
  ApiOutlined,
  ThunderboltOutlined,
  DesktopOutlined,
  LogoutOutlined,
  ArrowLeftOutlined,
} from '@ant-design/icons'
import { useNavigate, useLocation } from 'react-router-dom'
import { signOutEverywhere } from '../lib/signOut'

/**
 * 后台统一头部（用户管理 / 模型管理 / 善力与订单 / 运行状态）。
 * 作者是最高权限：模型与定价只给作者看。
 */
export default function StaffHeader({ isAuthor = false, title = '', subtitle = '' }) {
  const navigate = useNavigate()
  const { pathname } = useLocation()

  const nav = [
    { key: '/author', label: '用户管理', icon: <TeamOutlined />, show: true },
    { key: '/author/models', label: '模型管理', icon: <ApiOutlined />, show: isAuthor },
    { key: '/author/credits', label: '善力与订单', icon: <ThunderboltOutlined />, show: true },
    { key: '/author/program-status', label: '运行状态', icon: <DesktopOutlined />, show: true },
  ]

  return (
    <div
      style={{
        background: '#1f2430',
        color: '#fff',
        padding: '14px 24px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: 12,
      }}
    >
      <Space size={12}>
        <Button
          type="text"
          icon={<ArrowLeftOutlined />}
          onClick={() => navigate('/author')}
          style={{ color: 'rgba(255,255,255,.75)' }}
        />
        <div>
          <div style={{ fontSize: 18, fontWeight: 600, lineHeight: 1.3 }}>{title}</div>
          {subtitle && (
            <div style={{ fontSize: 12, color: 'rgba(255,255,255,.6)' }}>{subtitle}</div>
          )}
        </div>
      </Space>

      <Space wrap>
        {nav
          .filter((n) => n.show)
          .map((n) => (
            <Button
              key={n.key}
              icon={n.icon}
              type={pathname === n.key ? 'primary' : 'text'}
              onClick={() => navigate(n.key)}
              style={pathname === n.key ? undefined : { color: 'rgba(255,255,255,.8)' }}
            >
              {n.label}
            </Button>
          ))}
        <Button
          danger
          icon={<LogoutOutlined />}
          onClick={async () => {
            await signOutEverywhere('web')
            navigate('/login', { replace: true })
          }}
        >
          退出后台
        </Button>
      </Space>
    </div>
  )
}

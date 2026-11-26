import React from 'react'
import { Result, Button } from 'antd'

// 全局错误边界：任一页面渲染抛错时给出可读提示，而不是整站白屏
export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props)
    this.state = { error: null }
  }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidCatch(error, info) {
    console.error('[ErrorBoundary]', error, info)
  }

  render() {
    if (this.state.error) {
      return (
        <div style={{ padding: '80px 20px' }}>
          <Result
            status="error"
            title="页面出错了"
            subTitle={String(this.state.error?.message || this.state.error)}
            extra={[
              <Button
                type="primary"
                key="reload"
                onClick={() => window.location.reload()}
              >
                重新加载
              </Button>,
              <Button key="home" onClick={() => (window.location.hash = '#/chat')}>
                返回首页
              </Button>,
            ]}
          />
        </div>
      )
    }
    return this.props.children
  }
}

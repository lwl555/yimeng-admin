import React, { useState, useRef, useEffect } from 'react'
import { Card, Input, Button, Space, Avatar, Empty, Tag, App, Tooltip } from 'antd'
import { SendOutlined, PlusOutlined, RobotOutlined, UserOutlined, DeleteOutlined } from '@ant-design/icons'
import { supabase } from '../lib/supabase'

const { TextArea } = Input

export default function Chat() {
  const { message } = App.useApp()
  const [sessions, setSessions] = useState([])
  const [activeId, setActiveId] = useState(null)
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const listRef = useRef(null)
  // 用 ref 记录当前会话，供异步回调判断用户是否已切换
  const activeIdRef = useRef(null)
  useEffect(() => {
    activeIdRef.current = activeId
  }, [activeId])

  // 加载会话列表
  const loadSessions = async () => {
    try {
      const { data } = await supabase
        .from('ym_chat_sessions')
        .select('*')
        .order('created_at', { ascending: false })
      setSessions(data || [])
    } catch {
      setSessions([])
    }
  }

  useEffect(() => {
    loadSessions()
  }, [])

  useEffect(() => {
    if (!activeId) return
    setMessages([]) // 切换会话先清空，避免闪现上一个会话内容
    ;(async () => {
      const { data } = await supabase
        .from('ym_chat_messages')
        .select('*')
        .eq('session_id', activeId)
        .order('created_at', { ascending: true })
      setMessages(data || [])
    })()
  }, [activeId])

  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight
  }, [messages])

  const createSession = async () => {
    const { data: { user } } = await supabase.auth.getUser()
    const { data, error } = await supabase
      .from('ym_chat_sessions')
      .insert({ user_id: user.id, title: '新对话' })
      .select()
      .single()
    if (error) {
      message.error('创建会话失败：' + error.message)
      return
    }
    setSessions((s) => [data, ...s])
    setActiveId(data.id)
    setMessages([])
  }

  const deleteSession = async (id, e) => {
    e.stopPropagation()
    await supabase.from('ym_chat_sessions').delete().eq('id', id)
    setSessions((s) => s.filter((x) => x.id !== id))
    if (activeId === id) {
      setActiveId(null)
      setMessages([])
    }
  }

  const send = async () => {
    const text = input.trim()
    if (!text || sending) return

    // 先把当前会话的历史上下文收好（要在 setMessages 之前取，
    // 否则会把刚发的这条重复带进去）
    const history = messages
      .filter((m) => m.role === 'user' || m.role === 'assistant')
      .map((m) => ({ role: m.role, content: String(m.content || '') }))
      .filter((m) => m.content)

    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      message.error('登录已过期，请重新登录')
      return
    }

    let sid = activeId
    if (!sid) {
      const { data, error } = await supabase
        .from('ym_chat_sessions')
        .insert({ user_id: user.id, title: text.slice(0, 20) })
        .select()
        .single()
      if (error) {
        message.error('创建会话失败：' + error.message)
        return
      }
      sid = data.id
      setSessions((s) => [data, ...s])
      setActiveId(sid)
    }

    setInput('')
    setSending(true)
    // user_id 必须带上，否则 RLS 会拒绝写入
    const userMsg = { role: 'user', content: text, session_id: sid, user_id: user.id }

    // 乐观更新
    setMessages((m) => [...m, { ...userMsg, id: 'tmp-' + Date.now() }])
    const { error: insErr } = await supabase.from('ym_chat_messages').insert(userMsg)
    if (insErr) {
      message.error('发送失败：' + insErr.message)
      // 回滚临时消息并恢复输入内容
      setMessages((m) => m.filter((x) => !String(x.id).startsWith('tmp-')))
      setInput(text)
      setSending(false)
      return
    }

    // 真正调模型：走服务端 ai-chat 云函数，用平台自己的密钥。
    // 用户（普通用户也一样）不需要配任何 Key —— 密钥只在服务端环境变量里。
    let replyText = ''
    try {
      const {
        data: { session }
      } = await supabase.auth.getSession()
      const token = session?.access_token
      if (!token) throw new Error('登录已过期，请重新登录')

      const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
      const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY
      const res = await fetch(`${supabaseUrl}/functions/v1/ai-chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          apikey: anonKey
        },
        body: JSON.stringify({ messages: [...history, { role: 'user', content: text }] })
      })

      let payload = null
      try {
        payload = await res.json()
      } catch {
        /* 非 JSON 响应 */
      }
      if (!res.ok || !payload?.ok) {
        const reason =
          payload?.error ||
          (res.status === 401
            ? '登录已过期，请重新登录'
            : `服务返回 ${res.status}，请稍后重试`)
        throw new Error(reason)
      }
      replyText = String(payload.reply || '').trim()
      if (!replyText) throw new Error('模型返回空内容，请重试')
    } catch (e) {
      message.error('AI 回复失败：' + (e?.message || e))
      // 用户消息已经存进库了，这里不倒回，只是没有回复
      setSending(false)
      return
    }

    {
      const reply = {
        role: 'assistant',
        content: replyText,
        session_id: sid,
        user_id: user.id,
      }
      const { error: rErr } = await supabase.from('ym_chat_messages').insert(reply)
      if (rErr) {
        message.error('AI 回复保存失败：' + rErr.message)
        setSending(false)
        return
      }
      // 只有用户仍停留在该会话时才刷新，避免消息串到别的会话
      if (activeIdRef.current === sid) {
        const { data } = await supabase
          .from('ym_chat_messages')
          .select('*')
          .eq('session_id', sid)
          .order('created_at', { ascending: true })
        setMessages(data || [])
      }
      setSending(false)
    }
  }

  return (
    <div className="chat-shell">
      <div className="chat-list">
        <Button
          type="primary"
          block
          icon={<PlusOutlined />}
          onClick={createSession}
          style={{ marginBottom: 10 }}
        >
          新建对话
        </Button>
        {sessions.length === 0 && (
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description="还没有对话"
            style={{ marginTop: 40 }}
          />
        )}
        {sessions.map((s) => (
          <div
            key={s.id}
            onClick={() => setActiveId(s.id)}
            style={{
              padding: '10px 12px',
              borderRadius: 8,
              cursor: 'pointer',
              marginBottom: 4,
              background: activeId === s.id ? '#eef3fa' : 'transparent',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <span
              style={{
                fontSize: 13,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {s.title || '未命名对话'}
            </span>
            <DeleteOutlined
              onClick={(e) => deleteSession(s.id, e)}
              style={{ color: '#b8c0cc', fontSize: 12 }}
            />
          </div>
        ))}
      </div>

      <div className="chat-main">
        <div className="chat-messages" ref={listRef}>
          {messages.length === 0 ? (
            <div style={{ textAlign: 'center', paddingTop: 80, color: '#8a94a6' }}>
              <RobotOutlined style={{ fontSize: 44, color: '#c9d3e0' }} />
              <div style={{ marginTop: 14, fontSize: 15 }}>开始一段新对话</div>
              <div style={{ fontSize: 13, marginTop: 6 }}>
                这里用于配置和调试 AI 回复策略
              </div>
            </div>
          ) : (
            messages.map((m) => (
              <div key={m.id} className={`msg ${m.role === 'user' ? 'user' : 'assistant'}`}>
                <div className="msg-bubble">{m.content}</div>
              </div>
            ))
          )}
        </div>

        <div className="chat-input">
          <Space.Compact style={{ width: '100%' }} direction="vertical">
            <TextArea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="输入消息，Enter 发送，Shift+Enter 换行"
              autoSize={{ minRows: 2, maxRows: 5 }}
              onPressEnter={(e) => {
                if (!e.shiftKey) {
                  e.preventDefault()
                  send()
                }
              }}
            />
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 8 }}>
              <Space>
                <Tag color="blue">平台模型（视觉）</Tag>
                <Tag color="purple">平台模型（回复）</Tag>
              </Space>
              <Button type="primary" icon={<SendOutlined />} loading={sending} onClick={send}>
                发送
              </Button>
            </div>
          </Space.Compact>
        </div>
      </div>
    </div>
  )
}

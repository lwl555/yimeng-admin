import React, { useEffect, useState } from 'react'
import { Card, Upload, Button, List, Tag, App, Space, Empty, Popconfirm } from 'antd'
import { InboxOutlined, FileTextOutlined, DeleteOutlined, ReloadOutlined } from '@ant-design/icons'
import { supabase } from '../lib/supabase'

export default function Knowledge() {
  const { message } = App.useApp()
  const [files, setFiles] = useState([])
  const [loading, setLoading] = useState(false)

  const load = async () => {
    setLoading(true)
    try {
      const { data } = await supabase
        .from('ym_knowledge_files')
        .select('*')
        .order('created_at', { ascending: false })
      setFiles(data || [])
    } catch (e) {
      message.error('加载失败：' + (e?.message || e))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  const upload = async (file) => {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      message.warning('登录已过期，请重新登录')
      return Upload.LIST_IGNORE
    }
    const path = `${user.id}/${Date.now()}-${file.name}`
    const { error: upErr } = await supabase.storage
      .from('knowledge')
      .upload(path, file, { upsert: false })
    if (upErr) {
      message.error('上传失败：' + upErr.message)
      return Upload.LIST_IGNORE
    }
    const { error } = await supabase.from('ym_knowledge_files').insert({
      user_id: user.id,
      name: file.name,
      path,
      size: file.size,
      mime: file.type,
    })
    if (error) message.error('记录失败：' + error.message)
    else message.success('上传成功')
    load()
    return false
  }

  const remove = async (row) => {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      message.warning('登录已过期，请重新登录')
      return
    }
    const { error: storageErr } = await supabase.storage
      .from('knowledge')
      .remove([row.path])
    if (storageErr) {
      message.error('删除失败：' + storageErr.message)
      return
    }
    const { error } = await supabase.from('ym_knowledge_files').delete().eq('id', row.id)
    if (error) {
      message.error('删除失败：' + error.message)
      return
    }
    message.success('已删除')
    load()
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h2>知识库</h2>
          <p>上传企业资料、话术、FAQ，供 AI 回复时检索引用</p>
        </div>
        <Button icon={<ReloadOutlined />} onClick={load}>刷新</Button>
      </div>

      <Card variant="borderless" style={{ marginBottom: 18 }}>
        <Upload.Dragger
          multiple
          beforeUpload={upload}
          showUploadList={false}
          accept=".txt,.md,.pdf,.doc,.docx,.csv,.json"
        >
          <p className="ant-upload-drag-icon"><InboxOutlined /></p>
          <p className="ant-upload-text">点击或拖拽文件到此处上传</p>
          <p className="ant-upload-hint">
            支持 TXT / Markdown / PDF / Word / CSV / JSON，单文件建议不超过 20MB
          </p>
        </Upload.Dragger>
      </Card>

      <Card variant="borderless" styles={{ body: { padding: 0 } }} loading={loading}>
        <List
          dataSource={files}
          locale={{ emptyText: <Empty description="还没有上传知识文件" /> }}
          renderItem={(f) => (
            <List.Item
              actions={[
                <Popconfirm key="del" title="确认删除该文件？" onConfirm={() => remove(f)}>
                  <Button size="small" danger type="text" icon={<DeleteOutlined />} />
                </Popconfirm>,
              ]}
            >
              <List.Item.Meta
                avatar={<FileTextOutlined style={{ fontSize: 22, color: '#527199' }} />}
                title={f.name}
                description={
                  <Space size={10}>
                    <Tag>{f.mime || '未知类型'}</Tag>
                    <span style={{ fontSize: 12, color: '#8a94a6' }}>
                      {f.size ? (f.size / 1024).toFixed(1) + ' KB' : '—'}
                    </span>
                  </Space>
                }
              />
            </List.Item>
          )}
        />
      </Card>
    </>
  )
}

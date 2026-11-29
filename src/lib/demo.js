/**
 * 演示数据层：没有配置 Supabase 时使用。
 * 明确标注为演示模式——数据保存在浏览器本地，账号是内置门禁账号。
 * 配置 Supabase 后自动切换到真实后端，本文件不再启用。
 */

const DATA_PREFIX = 'yimeng_demo_data_'
const SESSION_KEY = 'yimeng_demo_session'

// 默认门禁账号。
// P2-11：原来内置 admin@yimeng.local / 123456，一旦有人在生产环境误开演示模式，
// 就是个公开的弱口令后门。现在默认留空，必须由使用方显式填一个强口令才能登录。
export const DEMO_ACCOUNT = {
  email: '',
  password: '',
  label: '演示管理员',
}

const uid = () =>
  'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16)
  })

function readTable(table) {
  try {
    return JSON.parse(localStorage.getItem(DATA_PREFIX + table) || '[]')
  } catch {
    return []
  }
}

function writeTable(table, rows) {
  localStorage.setItem(DATA_PREFIX + table, JSON.stringify(rows))
}

function getSession() {
  try {
    return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null')
  } catch {
    return null
  }
}

function setSession(session) {
  localStorage.setItem(SESSION_KEY, JSON.stringify(session))
}

function clearSession() {
  localStorage.removeItem(SESSION_KEY)
}

/** 模拟 Supabase 链式查询构造器，让页面代码无需改动 */
class QueryBuilder {
  constructor(table, op, payload) {
    this.table = table
    this.op = op
    this.payload = payload
    this.filters = []
    this.orderField = null
    this.ascending = false
    this.limitN = null
    this.isSingle = false
  }

  eq(col, val) {
    this.filters.push([col, val, 'eq'])
    return this
  }
  neq(col, val) {
    this.filters.push([col, val, 'neq'])
    return this
  }
  order(col, opts = {}) {
    this.orderField = col
    this.ascending = opts.ascending !== false
    return this
  }
  limit(n) {
    this.limitN = n
    return this
  }
  select() {
    return this
  }
  single() {
    this.isSingle = true
    return this
  }
  maybeSingle() {
    this.isSingle = true
    return this
  }

  // thenable：await 时执行
  then(resolve, reject) {
    return this.execute().then(resolve, reject)
  }

  execute() {
    return Promise.resolve().then(() => {
      let rows = readTable(this.table)

      // 过滤
      for (const [col, val, mode] of this.filters) {
        rows = rows.filter((r) =>
          mode === 'neq' ? r[col] !== val : r[col] === val
        )
      }

      // 排序
      if (this.orderField) {
        const f = this.orderField
        rows = [...rows].sort((a, b) => {
          const av = a[f]
          const bv = b[f]
          if (av === bv) return 0
          if (av == null) return 1
          if (bv == null) return -1
          return (av > bv ? 1 : -1) * (this.ascending ? 1 : -1)
        })
      }

      if (this.limitN) rows = rows.slice(0, this.limitN)

      switch (this.op) {
        case 'select':
          return { data: this.isSingle ? rows[0] || null : rows, error: null }

        case 'insert': {
          const row = {
            id: uid(),
            created_at: new Date().toISOString(),
            ...this.payload,
          }
          const all = readTable(this.table)
          all.push(row)
          writeTable(this.table, all)
          return { data: this.isSingle ? row : [row], error: null }
        }

        case 'update': {
          let updated = null
          const all = readTable(this.table).map((r) => {
            if (this.filters.every(([c, v]) => r[c] === v)) {
              updated = { ...r, ...this.payload }
              return updated
            }
            return r
          })
          writeTable(this.table, all)
          return { data: this.isSingle ? updated : rows, error: null }
        }

        case 'delete': {
          const before = readTable(this.table)
          const after = before.filter(
            (r) => !this.filters.every(([c, v]) => r[c] === v)
          )
          writeTable(this.table, after)
          return { data: before.length - after.length, error: null }
        }

        case 'upsert': {
          const all = readTable(this.table)
          const key = this.payload.user_id ? 'user_id' : 'id'
          const idx = all.findIndex((r) => r[key] === this.payload[key])
          let row
          if (idx >= 0) {
            row = { ...all[idx], ...this.payload }
            all[idx] = row
          } else {
            row = {
              id: uid(),
              created_at: new Date().toISOString(),
              ...this.payload,
            }
            all.push(row)
          }
          writeTable(this.table, all)
          return { data: row, error: null }
        }

        default:
          return { data: null, error: null }
      }
    })
  }
}

const demoAuth = {
  async getUser() {
    const s = getSession()
    return { data: { user: s?.user || null }, error: null }
  },

  async getSession() {
    return { data: { session: getSession() }, error: null }
  },

  async signInWithPassword({ email, password }) {
    // 未配置演示账号时直接拒绝，避免「空邮箱 + 空密码」蒙对
    if (!DEMO_ACCOUNT.email || !DEMO_ACCOUNT.password) {
      return {
        data: { session: null },
        error: { message: '演示模式未配置账号，请先设置 DEMO_ACCOUNT 的邮箱与强密码' },
      }
    }
    const ok =
      email?.trim().toLowerCase() === DEMO_ACCOUNT.email.toLowerCase() &&
      password === DEMO_ACCOUNT.password
    if (!ok) {
      return {
        data: { session: null },
        error: { message: '账号或密码错误' },
      }
    }
    const session = {
      access_token: 'demo-' + Date.now(),
      user: {
        id: 'demo-user',
        email: DEMO_ACCOUNT.email,
        created_at: new Date().toISOString(),
      },
    }
    setSession(session)
    return { data: { session }, error: null }
  },

  async signUp({ email, password }) {
    // 演示模式：注册即视为预置账号校验，给出明确提示
    if (!email || !password || password.length < 6) {
      return { data: { user: null }, error: { message: '邮箱或密码格式不正确' } }
    }
    return {
      data: { user: null },
      error: {
        message:
          '演示模式使用内置账号，请用页面标注的账号登录；配置 Supabase 后可自行注册',
      },
    }
  },

  async signInWithOtp() {
    return {
      data: {},
      error: { message: '演示模式不支持短信验证码，请用下方账号登录' },
    }
  },

  async verifyOtp() {
    return { data: { session: null }, error: { message: '演示模式不支持短信验证码' } }
  },

  async signOut() {
    clearSession()
    return { error: null }
  },

  onAuthStateChange(callback) {
    // 演示模式用 storage 事件做跨标签页同步
    const handler = () => callback('SIGNED_IN', getSession())
    window.addEventListener('storage', handler)
    return {
      data: {
        subscription: {
          unsubscribe: () => window.removeEventListener('storage', handler),
        },
      },
    }
  },
}

const demoStorage = {
  from() {
    return {
      async upload(path) {
        return { data: { path }, error: null }
      },
      async remove() {
        return { data: [], error: null }
      },
    }
  },
}

export function createDemoClient() {
  return {
    auth: demoAuth,
    from(table) {
      return {
        select: () => new QueryBuilder(table, 'select'),
        insert: (row) => new QueryBuilder(table, 'insert', row),
        update: (row) => new QueryBuilder(table, 'update', row),
        delete: () => new QueryBuilder(table, 'delete'),
        upsert: (row) => new QueryBuilder(table, 'upsert', row),
      }
    },
    storage: demoStorage,
  }
}

/** 供本地程序校验网页登录态：网页登录后写入的 token */
export function getDemoToken() {
  return getSession()?.access_token || null
}

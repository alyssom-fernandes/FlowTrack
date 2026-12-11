import axios from 'axios'
import { createClient, type Session } from '@supabase/supabase-js'
import { demo, demoAdapter } from './demo'
import i18n from './i18n'
import type { Account, AccountCreate, Transaction, TransactionCreate, TransactionUpdate, TransactionFilters, PaginatedResponse, CategoryRuleResult, Goal, GoalCreate, Investment, InvestmentCreate, ParsedTransaction, Category, CategoryCreate, CategoryUpdate, Alert, Budget, BudgetCreate, InsightResponse, CashflowProjection, NetWorth, ProjectionData, AuditLogEntry } from './types'

// ── Supabase (opcional: sem as variáveis o app roda só em demonstração) ──
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY
// Falha de rede vira resposta 503: o supabase-js tratava a exceção com console.error,
// o que sujava errosRegistrados() quando o servidor está fora do ar
const safeFetch: typeof fetch = async (input, init) => {
  try {
    return await fetch(input, init)
  } catch {
    return new Response(JSON.stringify({ error: 'network_error', message: 'Network error' }), { status: 503, headers: { 'Content-Type': 'application/json' } })
  }
}
export const supabase = supabaseUrl && supabaseAnonKey ? createClient(supabaseUrl, supabaseAnonKey, { global: { fetch: safeFetch } }) : null
export const realAuthAvailable = !!supabase

// ── Axios client ──────────────────────────────────────────
const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000'

export const api = axios.create({
  baseURL: API_URL,
  headers: { 'Content-Type': 'application/json' },
})

api.interceptors.request.use(async (config) => {
  if (demo.isActive()) {
    config.adapter = demoAdapter
    return config
  }
  if (supabase) {
    const { data: { session } } = await supabase.auth.getSession()
    if (session?.access_token) config.headers.Authorization = `Bearer ${session.access_token}`
  }
  return config
})

api.interceptors.response.use(
  (r) => r,
  async (error) => {
    if (error.response?.status === 401 && !demo.isActive()) { await supabase?.auth.signOut(); window.location.href = '/login' }
    return Promise.reject(error)
  }
)

// ── Auth ──────────────────────────────────────────────────
type AuthListener = (session: unknown, event: string) => void
const demoListeners = new Set<AuthListener>()
const emitDemo = (session: unknown, event: string) => demoListeners.forEach(cb => cb(session, event))

function requireSupabase() {
  if (!supabase) throw Object.assign(new Error('auth-unavailable'), { code: 'auth-unavailable' })
  return supabase
}

export const authService = {
  async signIn(email: string, password: string) {
    const { data, error } = await requireSupabase().auth.signInWithPassword({ email, password })
    if (error) throw error
    return data
  },
  async signOut() {
    if (demo.isActive()) {
      demo.stop()
      emitDemo(null, 'SIGNED_OUT')
      return
    }
    // Lançamentos pendentes da fila offline não ficam no aparelho depois de sair da conta
    try {
      const { syncQueueService } = await import('./store')
      await syncQueueService.clear()
    } catch { /* IndexedDB indisponível: não impede a saída */ }
    const { error } = await requireSupabase().auth.signOut()
    if (error) throw error
  },
  async getSession() {
    if (demo.isActive()) return demo.session() as unknown as Session
    if (!supabase) return null
    const { data: { session } } = await supabase.auth.getSession()
    return session
  },
  // Demonstração local: sem servidor, sem cadastro, dados fictícios só nesta aba
  async signInDemo() {
    demo.start()
    const session = demo.session()
    emitDemo(session, 'SIGNED_IN')
    return { session }
  },
  isDemo() {
    return demo.isActive()
  },
  onAuthStateChange(callback: AuthListener) {
    demoListeners.add(callback)
    const sub = supabase?.auth.onAuthStateChange((event, session) => {
      if (demo.isActive()) return
      callback(session, event)
    })
    if (demo.isActive()) queueMicrotask(() => callback(demo.session(), 'INITIAL_SESSION'))
    else if (!supabase) queueMicrotask(() => callback(null, 'INITIAL_SESSION'))
    return {
      data: {
        subscription: {
          unsubscribe() {
            demoListeners.delete(callback)
            sub?.data.subscription.unsubscribe()
          },
        },
      },
    }
  },
  async updatePassword(newPassword: string) {
    const { error } = await requireSupabase().auth.updateUser({ password: newPassword })
    if (error) throw error
  },
  async sendPasswordReset(email: string) {
    const { error } = await requireSupabase().auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/reset-password` })
    if (error) throw error
  },
}

// ── Accounts ──────────────────────────────────────────────
export const accountsService = {
  async list(): Promise<{ accounts: Account[]; total: number }> {
    const { data } = await api.get('/api/v1/accounts')
    return data
  },
  async create(payload: AccountCreate): Promise<Account> {
    const { data } = await api.post('/api/v1/accounts', payload)
    return data
  },
  async update(id: string, payload: Partial<AccountCreate>): Promise<Account> {
    const { data } = await api.patch(`/api/v1/accounts/${id}`, payload)
    return data
  },
  async remove(id: string): Promise<void> {
    await api.delete(`/api/v1/accounts/${id}`)
  },
}

// ── Transactions ──────────────────────────────────────────
export const transactionsService = {
  async list(filters: TransactionFilters = {}): Promise<PaginatedResponse<Transaction>> {
    const params = new URLSearchParams()
    Object.entries(filters).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '') params.append(k, String(v)) })
    const { data } = await api.get(`/api/v1/transactions?${params}`)
    return data
  },
  // Envio direto, sem fila: é o que o reenvio da fila offline usa (utils.ts, useOnlineStatus)
  async createDirect(payload: TransactionCreate): Promise<Transaction> {
    const { data } = await api.post('/api/v1/transactions', payload)
    return data
  },
  async create(payload: TransactionCreate): Promise<Transaction> {
    try {
      return await transactionsService.createDirect(payload)
    } catch (error: unknown) {
      const err = error as { code?: string }
      if (err.code === 'ERR_NETWORK' || !navigator.onLine) {
        const { syncQueueService, useAuthStore } = await import('./store')
        const userId = useAuthStore.getState().user?.id
        // Sem usuário conhecido o item não teria dono na fila: devolve o erro de rede
        if (!userId) throw error
        await syncQueueService.add({ entity: 'transaction', action: 'create', user_id: userId, data: payload as unknown as Record<string, unknown> })
        throw Object.assign(new Error('offline'), { offline: true })
      }
      throw error
    }
  },
  async update(id: string, payload: TransactionUpdate): Promise<Transaction> {
    const { data } = await api.patch(`/api/v1/transactions/${id}`, payload)
    return data
  },
  async remove(id: string): Promise<void> {
    await api.delete(`/api/v1/transactions/${id}`)
  },
  async importPdf(accountId: string, file: File): Promise<{ bank: string; imported: number; skipped: number; total: number }> {
    const form = new FormData()
    form.append('account_id', accountId)
    form.append('file', file)
    const { data } = await api.post('/api/v1/import/pdf', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })
    return data
  },
  async parsePdf(file: File): Promise<{ bank: string; transactions: ParsedTransaction[] }> {
    const form = new FormData()
    form.append('file', file)
    const { data } = await api.post('/api/v1/import/pdf/parse', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })
    return data
  },
  async parseOfx(file: File): Promise<{ transactions: ParsedTransaction[]; total: number }> {
    const form = new FormData()
    form.append('file', file)
    const { data } = await api.post('/api/v1/import/ofx/parse', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })
    return data
  },
  // "Aplicar sempre": a descrição passa a ir para esta categoria (nas transações sem escolha manual e nas próximas)
  async createRule(description: string, categoryId: string): Promise<CategoryRuleResult> {
    const { data } = await api.post('/api/v1/category-rules', { description, category_id: categoryId })
    return data
  },
  async bulkCreate(accountId: string, transactions: ParsedTransaction[]): Promise<{ imported: number; skipped: number; total: number; batch_id?: string | null }> {
    const { data } = await api.post('/api/v1/transactions/bulk', { account_id: accountId, transactions })
    return data
  },
  async exportCsv(filters: { start_date?: string; end_date?: string; account_id?: string } = {}): Promise<void> {
    const params = new URLSearchParams()
    Object.entries(filters).forEach(([k, v]) => { if (v) params.append(k, v) })
    const response = await api.get(`/api/v1/export/transactions?${params}`, { responseType: 'blob' })
    const url = window.URL.createObjectURL(new Blob([response.data]))
    const link = document.createElement('a')
    link.href = url
    link.setAttribute('download', `flowtrack_${new Date().toISOString().split('T')[0]}.csv`)
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.URL.revokeObjectURL(url)
  },
}

// ── Investments ───────────────────────────────────────────
export const investmentsService = {
  async list(): Promise<{ investments: Investment[]; total: number; total_invested: number; total_current_value: number; total_profitability: number; total_profitability_percent: number }> {
    const { data } = await api.get('/api/v1/investments')
    return data
  },
  async create(payload: InvestmentCreate): Promise<Investment> {
    const { data } = await api.post('/api/v1/investments', payload)
    return data
  },
  async update(id: string, payload: Partial<InvestmentCreate>): Promise<Investment> {
    const { data } = await api.patch(`/api/v1/investments/${id}`, payload)
    return data
  },
  async remove(id: string): Promise<void> {
    await api.delete(`/api/v1/investments/${id}`)
  },
}

// ── Categories ────────────────────────────────────────────
export const categoriesService = {
  async list(): Promise<{ categories: Category[]; total: number }> {
    const { data } = await api.get('/api/v1/categories')
    return data
  },
  async create(payload: CategoryCreate): Promise<Category> {
    const { data } = await api.post('/api/v1/categories', payload)
    return data
  },
  async update(id: string, payload: CategoryUpdate): Promise<Category> {
    const { data } = await api.patch(`/api/v1/categories/${id}`, payload)
    return data
  },
  async remove(id: string): Promise<void> {
    await api.delete(`/api/v1/categories/${id}`)
  },
}

// ── Transfers ─────────────────────────────────────────────
export const transfersService = {
  async create(payload: { from_account_id: string; to_account_id: string; amount: number; description?: string; transaction_date: string; notes?: string }): Promise<{ transactions: unknown[]; batch_id: string }> {
    const { data } = await api.post('/api/v1/transfers', payload)
    return data
  },
}

// ── Summary ───────────────────────────────────────────────
export const summaryService = {
  async monthly(months = 6): Promise<{ month: string; income: number; expense: number }[]> {
    const { data } = await api.get(`/api/v1/summary/monthly?months=${months}`)
    return data
  },
}

// ── Alerts ───────────────────────────────────────────────
export const alertsService = {
  async list(): Promise<{ alerts: Alert[]; total: number }> {
    const { data } = await api.get('/api/v1/alerts')
    return data
  },
}

// ── Cashflow ──────────────────────────────────────────────
export const cashflowService = {
  async projection(): Promise<CashflowProjection> {
    const { data } = await api.get('/api/v1/cashflow/projection')
    return data
  },
}

// ── Insights ──────────────────────────────────────────────
export const insightsService = {
  async generate(startDate: string, endDate: string, refresh = false): Promise<InsightResponse> {
    // O resumo vem no idioma da interface (a demonstração já segue o idioma por conta própria)
    const language = i18n.language?.startsWith('en') ? 'en' : 'pt'
    const { data } = await api.post('/api/v1/insights', { start_date: startDate, end_date: endDate, refresh, language })
    return data
  },
}

// ── Budgets ───────────────────────────────────────────────
export const budgetsService = {
  async list(month: string): Promise<{ budgets: Budget[]; total: number }> {
    const { data } = await api.get(`/api/v1/budgets?month=${month}`)
    return data
  },
  async create(payload: BudgetCreate): Promise<Budget> {
    const { data } = await api.post('/api/v1/budgets', payload)
    return data
  },
  async update(id: string, limitAmount: number): Promise<Budget> {
    const { data } = await api.patch(`/api/v1/budgets/${id}`, { limit_amount: limitAmount })
    return data
  },
  async remove(id: string): Promise<void> {
    await api.delete(`/api/v1/budgets/${id}`)
  },
}

// ── Tags ──────────────────────────────────────────────────
export const tagsService = {
  async list(): Promise<string[]> {
    const { data } = await api.get('/api/v1/tags')
    return data.tags || []
  },
}

// ── Net Worth ─────────────────────────────────────────────
export const netWorthService = {
  async get(): Promise<NetWorth> {
    const { data } = await api.get('/api/v1/net-worth')
    return data
  },
}

// ── Projections ───────────────────────────────────────────
export const projectionsService = {
  async get(): Promise<ProjectionData> {
    const { data } = await api.get('/api/v1/projections')
    return data
  },
}

// ── Audit Log ─────────────────────────────────────────────
export const auditLogService = {
  async list(limit = 50): Promise<{ entries: AuditLogEntry[]; total: number }> {
    const { data } = await api.get(`/api/v1/audit-log?limit=${limit}`)
    return data
  },
  async undo(logId: string): Promise<{ undone: boolean }> {
    const { data } = await api.post(`/api/v1/audit-log/${logId}/undo`)
    return data
  },
}

// ── Goals ─────────────────────────────────────────────────
export const goalsService = {
  async list(): Promise<{ goals: Goal[]; total: number }> {
    const { data } = await api.get('/api/v1/goals')
    return data
  },
  async create(payload: GoalCreate): Promise<Goal> {
    const { data } = await api.post('/api/v1/goals', payload)
    return data
  },
  async update(id: string, payload: Partial<GoalCreate>): Promise<Goal> {
    const { data } = await api.patch(`/api/v1/goals/${id}`, payload)
    return data
  },
  async remove(id: string): Promise<void> {
    await api.delete(`/api/v1/goals/${id}`)
  },
}

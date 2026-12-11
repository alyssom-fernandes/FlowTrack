// ── Auth ──────────────────────────────────────────────────
export interface User {
  id: string
  email: string
  created_at: string
}

// ── Account ───────────────────────────────────────────────
export interface Account {
  id: string
  user_id: string
  name: string
  bank_name: string
  bank_color: string
  account_type: 'checking' | 'savings' | 'credit' | 'investment'
  currency: string
  balance: number
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface AccountCreate {
  name: string
  bank_name: string
  bank_color?: string
  account_type?: string
  currency?: string
  balance?: number
}

// ── Transaction ───────────────────────────────────────────
export type CategorizedBy = 'rule' | 'cache' | 'ai' | 'manual'
export type SyncStatus = 'synced' | 'pending' | 'failed'

export interface Transaction {
  id: string
  user_id: string
  account_id: string
  category_id?: string
  description: string
  description_normalized?: string
  amount: number
  currency: string
  transaction_date: string
  type: 'debit' | 'credit' | 'transfer'
  is_recurring: boolean
  installment_current?: number
  installment_total?: number
  categorized_by?: CategorizedBy
  confidence_score?: number
  import_batch_id?: string
  parser_version?: string
  sync_status: SyncStatus
  notes?: string
  tags?: string[]
  created_at: string
  updated_at: string
}

export interface TransactionCreate {
  account_id: string
  category_id?: string
  description: string
  amount: number
  currency?: string
  transaction_date: string
  type?: string
  is_recurring?: boolean
  installment_current?: number
  installment_total?: number
  notes?: string
  tags?: string[]
}

export interface TransactionUpdate {
  account_id?: string
  category_id?: string
  description?: string
  amount?: number
  transaction_date?: string
  type?: string
  is_recurring?: boolean
  notes?: string
  categorized_by?: CategorizedBy
  tags?: string[]
}

export interface TransactionFilters {
  account_id?: string
  category_id?: string
  start_date?: string
  end_date?: string
  type?: string
  search?: string
  tag?: string
  needs_review?: boolean
  import_batch_id?: string
  page?: number
  page_size?: number
}

export interface PaginatedResponse<T> {
  transactions?: T[]
  total: number
  page: number
  page_size: number
  total_pages: number
}

// ── Category ──────────────────────────────────────────────
export interface Category {
  id: string
  user_id?: string
  name: string
  icon?: string
  color: string
  is_default: boolean
  created_at: string
}

export interface CategoryCreate {
  name: string
  color?: string
  icon?: string
}

export interface CategoryUpdate {
  name?: string
  color?: string
  icon?: string
}

// ── Goal ──────────────────────────────────────────────────
export type GoalType = 'spending_limit' | 'savings_target'

export interface Goal {
  id: string
  user_id: string
  category_id?: string
  name: string
  type: GoalType
  target_amount: number
  current_amount: number
  currency: string
  period: 'monthly' | 'yearly' | 'custom'
  start_date: string
  end_date?: string
  is_active: boolean
  progress_percent: number
  color?: GoalColor | null
  icon?: string | null
  created_at: string
  updated_at: string
}

// Cor da meta de economia: token da paleta validada (sem verde, âmbar e vermelho, que são estado)
export type GoalColor = 'accent' | 'cat-1' | 'cat-2' | 'cat-3' | 'cat-5' | 'cat-6' | 'cat-7'

export interface GoalCreate {
  category_id?: string
  name: string
  type: GoalType
  target_amount: number
  currency?: string
  period?: string
  start_date: string
  end_date?: string
  color?: GoalColor
  icon?: string
}

// ── Investment ────────────────────────────────────────────
export type InvestmentType =
  | 'renda_fixa' | 'renda_variavel' | 'fundo_imobiliario'
  | 'tesouro_direto' | 'cdb' | 'lci_lca' | 'acoes'
  | 'criptomoeda' | 'outro'

export interface Investment {
  id: string
  user_id: string
  account_id?: string
  name: string
  type: InvestmentType
  institution?: string
  total_invested: number
  current_value: number
  currency: string
  profitability: number
  profitability_percent: number
  notes?: string
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface InvestmentCreate {
  account_id?: string
  name: string
  type?: InvestmentType
  institution?: string
  total_invested?: number
  current_value?: number
  currency?: string
  notes?: string
}

export interface ParsedTransaction {
  description: string
  amount: number
  transaction_date: string
  type: 'credit' | 'debit'
  // Prévia: categoria sugerida pelas regras fixas (sem IA) e a confiança
  suggested_category_id?: string
  suggested_confidence?: number
  // Gravação: a categoria conferida na revisão
  category_id?: string
  categorized_by?: 'rule' | 'manual'
  confidence_score?: number
}

// Regra "Aplicar sempre": quantas transações já existentes mudaram de categoria
export interface CategoryRuleResult {
  normalized_description: string
  category_id: string
  updated: number
}

// ── Alert ─────────────────────────────────────────────────
export interface Alert {
  type: 'danger' | 'warning' | 'info'
  message: string
  category: 'budget' | 'goal' | 'account' | 'uncategorized' | 'recurring'
  subject?: string   // nome da categoria, meta ou recorrente (para agrupar)
  amount?: number
}

// ── Budget ────────────────────────────────────────────────
export interface Budget {
  id: string
  user_id: string
  category_id: string
  month: string
  limit_amount: number
  spent: number
  percent: number
  category_name?: string
  category_color?: string
  created_at: string
}

export interface BudgetCreate {
  category_id: string
  month: string
  limit_amount: number
}

// ── Insight ───────────────────────────────────────────────
export interface InsightResponse {
  text: string
  generated_at: string
  cached: boolean
  income?: number | null   // receitas e gastos que o resumo usou
  expense?: number | null
  // ai: escrito pelo Claude · template: texto pronto da API sem chave da Anthropic · sample: exemplo da demonstração
  source?: 'ai' | 'template' | 'sample'
}

// ── Cashflow ──────────────────────────────────────────────
export interface CashflowEvent {
  description: string
  amount: number
  source: 'recurring' | 'installment'
}

export interface CashflowDay {
  date: string
  events: CashflowEvent[]
  cumulative_change: number
  projected_balance: number
}

export interface CashflowProjection {
  days: CashflowDay[]
  starting_balance: number
  projected_balance: number
  has_negative_days: boolean
}

// ── Net Worth ─────────────────────────────────────────────
export interface NetWorthSnapshot {
  date: string
  total_accounts: number
  total_investments: number
  net_worth: number
}

export interface NetWorth {
  total_accounts: number
  total_investments: number
  net_worth: number
  snapshots: NetWorthSnapshot[]
}

// ── Projections ───────────────────────────────────────────
export interface MonthData {
  month: string
  income: number
  expense: number
  is_projection: boolean
}

export interface ProjectionData {
  history: MonthData[]
  projections: MonthData[]
  months_available: number
  avg_income: number
  avg_expense: number
}

// ── Audit Log ─────────────────────────────────────────────
export interface AuditLogEntry {
  id: string
  user_id: string
  entity_type: string
  entity_id: string
  action: 'create' | 'update' | 'delete'
  old_values?: Record<string, unknown>
  new_values?: Record<string, unknown>
  undone: boolean
  created_at: string
}

// ── Sync Queue ────────────────────────────────────────────
export type SyncAction = 'create' | 'update' | 'delete'
export type SyncItemStatus = 'pending' | 'retrying' | 'failed'

export interface SyncQueueItem {
  id: string
  action: SyncAction
  entity: 'transaction' | 'account' | 'goal' | 'investment'
  data: Record<string, unknown>
  user_id: string   // quem criou o item: só essa pessoa o reenvia
  retry_count: number
  max_retries: number
  next_retry_at: Date
  status: SyncItemStatus
  created_at: Date
}

// ── Dashboard ─────────────────────────────────────────────
export interface DashboardMetrics {
  total_balance: number
  total_income: number
  total_expenses: number
  period: string
}

// ── Banks ─────────────────────────────────────────────────
export interface BankOption { name: string; color: string }

export const BANK_LIST: BankOption[] = [
  { name: 'Nubank',          color: '#820ad1' },
  { name: 'Sicredi',         color: '#008000' },
  { name: 'Itaú',            color: '#EC7000' },
  { name: 'Bradesco',        color: '#CC092F' },
  { name: 'Santander',       color: '#EC0000' },
  { name: 'Caixa',           color: '#0070AF' },
  { name: 'Banco do Brasil', color: '#FFDD00' },
  { name: 'Inter',           color: '#FF7A00' },
  { name: 'Sicoob',          color: '#007A3D' },
  { name: 'C6 Bank',         color: '#242424' },
  { name: 'Mercado Pago',    color: '#009EE3' },
  { name: 'Will Bank',       color: '#FFDD00' },
  { name: 'XP',              color: '#000000' },
  { name: 'BTG',             color: '#0A0A0A' },
  { name: 'Neon',            color: '#00D4AA' },
  { name: 'PagBank',         color: '#00A859' },
  { name: 'Outro',           color: '#9D2449' },
]

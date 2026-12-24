import axios, { AxiosInstance } from 'axios'
import { MockApiService } from './mockAdapter'
import { GROUP_ENTITIES } from './operationsData'
import {
  mapBackendAuditLog,
  mapBackendCategory,
  mapBackendGroupEntity,
  mapBackendMeDashboard,
  mapBackendMessage,
  mapBackendMessageDetail,
  mapBackendMessageStats,
  mapBackendMonitoringOverview,
  mapBackendNotification,
  mapBackendOperationalWorkItem,
  mapBackendResponse,
  mapBackendStaffPerformance,
  mapBackendTerminationRequest,
  mapBackendUser,
  mapBackendWebsite,
  BackendAuditLog,
  BackendAuditLogDetail,
  BackendCategory,
  BackendGroupEntity,
  BackendMeDashboard,
  BackendMessage,
  BackendMessageResponse,
  BackendMessageStats,
  BackendMonitoringOverview,
  BackendNotification,
  BackendOperationalWorkItem,
  BackendStaffPerformance,
  BackendTerminationRequest,
  BackendUser,
  BackendWebsite,
} from './backendAdapter'
import {
  Message,
  MessageResponse,
  Website,
  Category,
  User,
  AuditLog,
  NotificationItem,
  MessageStatus,
  StaffPerformanceSummary,
  DashboardOverviewStats,
  MessageStats,
} from '@/types'
import {
  GroupEntity,
  LiveOperationStatus,
  LiveOperationWorkItem,
  LivePayrollPeriod,
  OperationalWorkItem,
  OperationalWorkStatus,
  StaffMeeting,
  StaffTerminationRequest,
} from '@/types/operations'
import { PayrollPeriod } from '@/types/operations'
import {
  CandidateApplication,
  CreateCandidateApplicationPayload,
  RecruitmentData,
  LiveRecruitmentOpening,
} from '@/types/recruitment'
import {
  PosDashboardData,
  PosSale,
  PosSaleCreatePayload,
} from '@/types/pos'
import { LogisticsDashboardData } from '@/types/logistics'
import { WebOrder, WebOrdersDashboardData } from '@/types/webOrders'
import {
  ApiResponse,
  MessageFilters,
  StaffFilters,
  OrganizationDirectory,
  StaffContactDetails,
  MonitoringFilters,
  MeMessageFilters,
  MeResponseFilters,
  UserFilters,
  AuditLogFilters,
  NotificationFilters,
  TerminationRequestFilters,
  CreateUserPayload,
  UpdateUserPayload,
  CreateWebsitePayload,
  UpdateWebsitePayload,
  CreateCategoryPayload,
  UpdateCategoryPayload,
  PublicContactPayload,
  InternalRequestPayload,
  RequestRouting,
  ExternalRequestPayload,
  CreateMeetingPayload,
  MeetingCreateResult,
  MeetingResponse,
  StaffTerminationDecision,
  StaffTransferPayload,
  StaffTransferResult,
  CreateStaffPayload,
  UpdateStaffPayload,
  WorkLocation,
  SendResponsePayload,
  CreateOperationalWorkItemPayload,
  UpdateOperationalWorkItemPayload,
} from '@/types/api'

// Mock mode remains available for local development and the demo-only modules that
// are not part of the HR Contact Hub backend contract.
export const USE_MOCK_API =
  import.meta.env.MODE === 'test' || import.meta.env.VITE_USE_MOCK_API !== 'false'
export const OPERATIONS_BACKEND_ENABLED =
  !USE_MOCK_API && import.meta.env.VITE_OPERATIONS_BACKEND_ENABLED !== 'false'
const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api/v1'

const ACCESS_TOKEN_KEY = 'gue_hr_access_token'
const REFRESH_TOKEN_KEY = 'gue_hr_refresh_token'
const AUTH_USER_KEY = 'gue_hr_auth_user'

export const apiClient: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
})

export function getStoredAccessToken() {
  return localStorage.getItem(ACCESS_TOKEN_KEY)
}

export function getStoredRefreshToken() {
  return localStorage.getItem(REFRESH_TOKEN_KEY)
}

export function storeAuthSession(session: {
  access_token: string
  refresh_token: string
  user: BackendUser
}) {
  localStorage.setItem(ACCESS_TOKEN_KEY, session.access_token)
  localStorage.setItem(REFRESH_TOKEN_KEY, session.refresh_token)
  localStorage.setItem(AUTH_USER_KEY, JSON.stringify(session.user))
}

export function clearAuthSession() {
  localStorage.removeItem(ACCESS_TOKEN_KEY)
  localStorage.removeItem(REFRESH_TOKEN_KEY)
  localStorage.removeItem(AUTH_USER_KEY)
}

export function getStoredAuthUser(): BackendUser | null {
  try {
    const raw = localStorage.getItem(AUTH_USER_KEY)
    return raw ? (JSON.parse(raw) as BackendUser) : null
  } catch {
    return null
  }
}

function shouldSkipRefresh(url = '') {
  return ['/auth/login', '/auth/refresh', '/auth/logout', '/public/contact'].some((path) =>
    url.includes(path)
  )
}

let refreshPromise: Promise<string | null> | null = null

async function refreshAccessToken(): Promise<string | null> {
  const refreshToken = getStoredRefreshToken()
  if (!refreshToken) return null
  if (!refreshPromise) {
    refreshPromise = axios
      .post(`${API_BASE_URL}/auth/refresh`, { refresh_token: refreshToken })
      .then((response) => {
        const data = response.data?.data
        if (!data?.access_token) return null
        localStorage.setItem(ACCESS_TOKEN_KEY, data.access_token)
        if (data.refresh_token) localStorage.setItem(REFRESH_TOKEN_KEY, data.refresh_token)
        if (data.user) localStorage.setItem(AUTH_USER_KEY, JSON.stringify(data.user))
        return data.access_token as string
      })
      .catch(() => {
        clearAuthSession()
        return null
      })
      .finally(() => {
        refreshPromise = null
      })
  }
  return refreshPromise
}

function normalizeApiError(error: unknown): Error & { code?: string; fields?: Record<string, string>; status?: number } {
  const axiosError = error as {
    message?: string
    response?: {
      status?: number
      data?: { error?: { code?: string; message?: string; fields?: Record<string, string> } }
    }
  }
  const apiError = axiosError.response?.data?.error
  const normalized = new Error(apiError?.message || axiosError.message || 'Request failed') as Error & {
    code?: string
    fields?: Record<string, string>
    status?: number
  }
  normalized.code = apiError?.code
  normalized.fields = apiError?.fields
  normalized.status = axiosError.response?.status
  return normalized
}

// Request interceptor for Bearer JWT token
apiClient.interceptors.request.use((config) => {
  const token = getStoredAccessToken()
  if (token && config.headers) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const status = error.response?.status
    const config = error.config
    if (status === 401 && config && !config._retry && !shouldSkipRefresh(config.url)) {
      config._retry = true
      const token = await refreshAccessToken()
      if (token) {
        config.headers = config.headers || {}
        config.headers.Authorization = `Bearer ${token}`
        return apiClient(config)
      }
    }
    throw normalizeApiError(error)
  }
)

async function safeBackendCall<T>(promise: Promise<T>): Promise<T | undefined> {
  try {
    return await promise
  } catch {
    return undefined
  }
}

async function getBackendReferences(viewer?: User) {
  const [categories, staff, users, websites] = await Promise.all([
    safeBackendCall(api.categories.list()),
    safeBackendCall(api.staff.list({ all_pages: true })),
    safeBackendCall(api.users.list({ all_pages: true })),
    safeBackendCall(api.websites.list()),
  ])

  const staffWithViewer = viewer?.role === 'staff' && !(staff ?? []).some((item) => item.id === viewer.id)
    ? [...(staff ?? []), viewer]
    : staff ?? []
  const usersWithViewer = viewer && viewer.role !== 'staff' && !(users ?? []).some((item) => item.id === viewer.id)
    ? [...(users ?? []), viewer]
    : users ?? []

  return {
    categories: categories ?? [],
    staff: staffWithViewer,
    users: usersWithViewer,
    websites: websites ?? [],
  }
}

function cleanBackendParams<T extends Record<string, unknown>>(params: T) {
  return Object.fromEntries(
    Object.entries(params).filter(([, value]) => value !== undefined && value !== null && value !== '' && value !== 'all')
  )
}

function toBackendAccessScopes(scopes: User['access_scopes']): Array<Record<string, unknown>> | undefined {
  return scopes?.map((scope) => ({
    company_id: scope.companyId,
    unit_id: scope.unitId,
    work_locations: scope.workLocations,
    permissions: scope.permissions,
  }))
}

function toBackendCategoryAudience(audience?: Category['audience']) {
  if (audience === 'internal') return 'internal'
  if (audience === 'external') return 'external'
  if (audience === 'public') return 'public'
  return 'all'
}

async function getBackendMessage(messageId: string) {
  const [detailRes, references] = await Promise.all([
    apiClient.get(`/messages/${messageId}`),
    getBackendReferences(),
  ])
  return mapBackendMessageDetail(detailRes.data.data as BackendMessage, references).message
}

async function getBackendUserById(id: string, role?: string): Promise<BackendUser> {
  const users: BackendUser[] = []
  let page = 1
  let total = Number.POSITIVE_INFINITY
  while (users.length < total) {
    const response = await apiClient.get('/users', {
      params: cleanBackendParams({ role, page, limit: 100 }),
    })
    const batch = response.data.data as BackendUser[]
    users.push(...batch)
    total = Number(response.data.meta?.total ?? users.length)
    if (!batch.length || (response.data.meta?.total === undefined && batch.length < 100)) break
    page += 1
  }
  const user = users.find((item) => item.id === id)
  if (!user) throw new Error('The updated account was not returned by the user directory')
  return user
}

// Unified API Service
export const api = {
  health: {
    check: async (): Promise<{ status?: string }> => {
      const origin = API_BASE_URL.replace(/\/api\/v1\/?$/, '')
      const res = await axios.get(`${origin}/health`)
      return res.data?.data ?? res.data
    },
  },
  organization: {
    list: async (): Promise<OrganizationDirectory> => {
      if (USE_MOCK_API) {
        return {
          companies: GROUP_ENTITIES.filter((entity) => entity.type !== 'operating_unit').map((entity) => ({
            id: entity.id, name: entity.name, is_active: entity.status === 'active',
          })),
          units: [
            { id: 'gue-group-head-office', name: 'Head Office', company_id: 'gue-group', is_active: true },
            { id: 'guemoni-gboko', name: 'Guemoni Gboko', company_id: 'guemoni', is_active: true },
            { id: 'guemoni-asukuna', name: 'Guemoni Asukuna', company_id: 'guemoni', is_active: true },
            { id: 'guemoni-federal-poly', name: 'Guemoni Federal Poly', company_id: 'guemoni', is_active: true },
            { id: 'gue-farming-yaikyo', name: 'Guefarms Yaikyo', company_id: 'gue-farming', is_active: true },
            { id: 'gue-farming-wannue', name: 'Guefarms Wannue', company_id: 'gue-farming', is_active: true },
            { id: 'gue-industrial-wannue', name: 'GUE Industries Wannue', company_id: 'gue-industrial', is_active: true },
            { id: 'gue-cyber-cybeface-makurdi', name: 'Cybeface Makurdi', company_id: 'gue-cyber', is_active: true },
            { id: 'gue-cyber-cafe-wannue', name: 'Cyber Cafe Wannue', company_id: 'gue-cyber', is_active: true },
            { id: 'gue-cyber-cafe-federal-poly', name: 'Cyber Cafe Federal Poly', company_id: 'gue-cyber', is_active: true },
            { id: 'gue-cyber-cafe-gboko', name: 'Cyber Cafe Gboko', company_id: 'gue-cyber', is_active: true },
            ...GROUP_ENTITIES.flatMap((entity) =>
            entity.type === 'operating_unit' && entity.parentId
              ? [{ id: entity.id, name: entity.name, company_id: entity.parentId, is_active: entity.status !== 'in_development' }]
              : []
            ),
          ],
          locations: MockApiService.getWorkLocations(),
        }
      }
      const staff = await api.staff.list({ all_pages: true })
      const companies = new Map<string, OrganizationDirectory['companies'][number]>()
      const units = new Map<string, OrganizationDirectory['units'][number]>()
      const locations = new Map<string, WorkLocation>()
      staff.forEach((person) => {
        if (person.company_id) {
          companies.set(person.company_id, {
            id: person.company_id,
            name: person.company_id,
            is_active: true,
          })
        }
        if (person.unit_id) {
          units.set(person.unit_id, {
            id: person.unit_id,
            name: person.unit_id,
            company_id: person.company_id ?? '',
            is_active: true,
          })
        }
        if (person.work_location) {
          locations.set(person.work_location, {
            id: person.work_location,
            name: person.work_location,
            is_active: true,
          })
        }
      })
      return {
        companies: [...companies.values()],
        units: [...units.values()],
        locations: [...locations.values()],
      }
    },
    createLocation: async (name: string): Promise<WorkLocation> => {
      if (USE_MOCK_API) return MockApiService.createWorkLocation(name)
      throw new Error('Work location creation is not available in the mounted backend API')
    },
  },
  auth: {
    login: async (email: string, password: string) => {
      const res = await apiClient.post('/auth/login', { email, password })
      const session = res.data.data
      storeAuthSession(session)
      return { ...session, user: mapBackendUser(session.user) }
    },
    me: async (): Promise<User> => {
      const res = await apiClient.get('/auth/me')
      return mapBackendUser(res.data.data as BackendUser)
    },
    updateProfile: async (user: User, payload: { name: string; phone: string | null }): Promise<User> => {
      if (USE_MOCK_API) return MockApiService.updateOwnProfile(user, payload)
      throw new Error('Profile updates are not available in the mounted backend API')
    },
    getPayrollBankDetails: async (): Promise<{
      bank_name: string
      account_holder: string
      account_last_four: string
    } | null> => {
      throw new Error('Payroll bank details are not available in the mounted backend API')
    },
    updatePayrollBankDetails: async (payload: {
      bank_name: string
      account_holder: string
      account_number: string
      password: string
    }): Promise<{ bank_name: string; account_holder: string; account_last_four: string }> => {
      throw new Error('Payroll bank details are not available in the mounted backend API')
    },
    logout: async () => {
      try {
        await apiClient.post('/auth/logout')
      } finally {
        clearAuthSession()
      }
    },
    forgotPassword: async (email: string) => {
      const res = await apiClient.post('/auth/forgot-password', { email })
      return res.data.data
    },
    resetPassword: async (token: string, newPassword: string) => {
      const res = await apiClient.post('/auth/reset-password', {
        token,
        new_password: newPassword,
      })
      return res.data.data
    },
  },

  // --- Messages ---
  messages: {
    requestRouting: async (): Promise<RequestRouting> => {
      if (USE_MOCK_API) {
        const [directory, staff] = await Promise.all([
          api.organization.list(),
          api.staff.list({ is_active: true }),
        ])
        return {
          companies: directory.companies.map(({ id, name }) => ({ id, name })),
          units: directory.units.map(({ id, name, company_id }) => ({ id, name, company_id })),
          staff: staff.map((person) => ({
            id: person.id,
            name: person.name,
            job_title: person.job_title ?? null,
            company_id: person.company_id ?? '',
            unit_id: person.unit_id ?? null,
          })),
        }
      }
      const staff = await api.staff.list({ is_active: true, all_pages: true })
      const companies = new Map<string, RequestRouting['companies'][number]>()
      const units = new Map<string, RequestRouting['units'][number]>()
      staff.forEach((person) => {
        if (person.company_id) {
          companies.set(person.company_id, { id: person.company_id, name: person.company_id })
        }
        if (person.unit_id) {
          units.set(person.unit_id, {
            id: person.unit_id,
            name: person.unit_id,
            company_id: person.company_id ?? '',
          })
        }
      })
      return {
        companies: [...companies.values()],
        units: [...units.values()],
        staff: staff.map((person) => ({
          id: person.id,
          name: person.name,
          job_title: person.job_title ?? null,
          company_id: person.company_id ?? '',
          unit_id: person.unit_id ?? null,
        })),
      }
    },
    requestCategories: async (): Promise<Category[]> => {
      const categories = await api.categories.list()
      return categories.filter((category) => category.is_active !== false)
    },
    list: async (filters?: MessageFilters, viewer?: User): Promise<ApiResponse<Message[]>> => {
      if (USE_MOCK_API) return MockApiService.getMessages(filters, viewer)
      const { source_type, assigned_to, ...rest } = filters ?? {}
      const params = cleanBackendParams({
        ...rest,
        assigned_to: assigned_to === 'all' || assigned_to === 'unassigned' ? undefined : assigned_to,
      }) as Record<string, unknown>
      delete params.viewer_id

      if (source_type || assigned_to === 'unassigned') {
        delete params.page
        delete params.limit
        const references = await getBackendReferences(viewer)
        const allMessages: Message[] = []
        let page = 1
        let total: number | undefined
        while (total === undefined || allMessages.length < total) {
          const res = await apiClient.get('/messages', {
            params: { ...params, page, limit: 100 },
          })
          const batch = res.data.data as BackendMessage[]
          const pageMessages = batch.map((message) =>
            mapBackendMessage(message, references)
          )
          allMessages.push(...pageMessages)
          const meta = res.data.meta as { total?: number } | undefined
          total = meta?.total
          if (!batch.length || (total === undefined && batch.length < 100)) break
          if (total !== undefined && allMessages.length >= total) break
          page += 1
        }

        let data = source_type
          ? allMessages.filter((message) => (message.source_type ?? 'public') === source_type)
          : allMessages
        if (assigned_to === 'unassigned') {
          data = data.filter((message) => !message.assigned_to)
        }
        const requestedPage = filters?.page ?? 1
        const requestedLimit = filters?.limit ?? 20
        const start = (requestedPage - 1) * requestedLimit
        return {
          data: data.slice(start, start + requestedLimit),
          meta: {
            page: requestedPage,
            limit: requestedLimit,
            total: data.length,
            totalPages: Math.max(1, Math.ceil(data.length / requestedLimit)),
          },
        }
      }

      const [res, references] = await Promise.all([
        apiClient.get('/messages', { params }),
        getBackendReferences(viewer),
      ])
      let data = (res.data.data as BackendMessage[]).map((message) =>
        mapBackendMessage(message, references)
      )
      if (assigned_to === 'unassigned') {
        data = data.filter((message) => !message.assigned_to)
        return {
          data,
          meta: { ...(res.data.meta || {}), total: data.length },
        }
      }
      const meta = res.data.meta
      return {
        data,
        meta: meta ? { ...meta, totalPages: Math.ceil(meta.total / meta.limit) } : undefined,
      }
    },
    get: async (id: string, viewer?: User) => {
      if (USE_MOCK_API) return MockApiService.getMessage(id, viewer)
      const [res, references] = await Promise.all([
        apiClient.get(`/messages/${id}`),
        getBackendReferences(viewer),
      ])
      return mapBackendMessageDetail(res.data.data as BackendMessage, references)
    },
    stats: async (viewer?: User): Promise<MessageStats> => {
      if (USE_MOCK_API) {
        const result = await MockApiService.getMessages({ limit: 1000 }, viewer)
        const messages = result.data
        const byStatus: Record<string, number> = {}
        const byCategory: Record<string, number> = {}
        const byWebsite: Record<string, number> = {}
        let overdue = 0
        let firstResponseTotal = 0
        let firstResponseCount = 0
        let resolutionTotal = 0
        let resolutionCount = 0
        messages.forEach((message) => {
          byStatus[message.status] = (byStatus[message.status] ?? 0) + 1
          const categoryId = message.category_id || message.category?.id || 'uncategorized'
          const websiteId = message.website_id || message.website?.id || 'unknown'
          byCategory[categoryId] = (byCategory[categoryId] ?? 0) + 1
          byWebsite[websiteId] = (byWebsite[websiteId] ?? 0) + 1
          if (message.is_overdue) overdue += 1
          if (message.first_response_at && message.created_at) {
            firstResponseTotal += Math.max(
              0,
              (new Date(message.first_response_at).getTime() - new Date(message.created_at).getTime()) / 36e5
            )
            firstResponseCount += 1
          }
          if (message.resolved_at && message.created_at) {
            resolutionTotal += Math.max(
              0,
              (new Date(message.resolved_at).getTime() - new Date(message.created_at).getTime()) / 36e5
            )
            resolutionCount += 1
          }
        })
        return {
          total: messages.length,
          by_status: byStatus,
          by_category: byCategory,
          by_website: byWebsite,
          overdue,
          average_first_response_hours: firstResponseCount
            ? Math.round((firstResponseTotal / firstResponseCount) * 10) / 10
            : null,
          average_resolution_hours: resolutionCount
            ? Math.round((resolutionTotal / resolutionCount) * 10) / 10
            : null,
        }
      }
      const res = await apiClient.get('/messages/stats')
      return mapBackendMessageStats(res.data.data as BackendMessageStats)
    },
    listResponses: async (id: string, viewer?: User) => {
      if (USE_MOCK_API) {
        const detail = await MockApiService.getMessage(id, viewer)
        return { data: detail.responses, meta: undefined }
      }
      const [res, references] = await Promise.all([
        apiClient.get(`/messages/${id}/responses`),
        getBackendReferences(viewer),
      ])
      return {
        data: (res.data.data as BackendMessageResponse[]).map((response) =>
          mapBackendResponse(response, references)
        ),
        meta: res.data.meta,
      }
    },
    assign: async (messageId: string, staffId: string | null, actor: { id: string; name: string }) => {
      if (USE_MOCK_API) return MockApiService.assignMessage(messageId, staffId, actor)
      await apiClient.patch(`/messages/${messageId}/assign`, { assigned_to: staffId })
      return getBackendMessage(messageId)
    },
    bulkAssign: async (messageIds: string[], staffId: string, actor: { id: string; name: string }) => {
      if (USE_MOCK_API) return MockApiService.bulkAssign(messageIds, staffId, actor)
      const res = await apiClient.post('/messages/bulk-assign', { message_ids: messageIds, assigned_to: staffId })
      return res.data.data?.count ?? messageIds.length
    },
    updateStatus: async (messageId: string, status: MessageStatus, actor: { id: string; name: string }) => {
      if (USE_MOCK_API) return MockApiService.updateStatus(messageId, status, actor)
      await apiClient.patch(`/messages/${messageId}/status`, { status })
      return getBackendMessage(messageId)
    },
    updateCategory: async (messageId: string, categoryId: string, actor: { id: string; name: string }) => {
      if (USE_MOCK_API) return MockApiService.updateMessageCategory(messageId, categoryId, actor)
      await apiClient.patch(`/messages/${messageId}/category`, { category_id: categoryId })
      return getBackendMessage(messageId)
    },
    addNote: async (messageId: string, note: string, author: { id: string; name: string; avatar?: string }) => {
      if (USE_MOCK_API) return MockApiService.addNote(messageId, note, author)
      const res = await apiClient.post(`/messages/${messageId}/notes`, { note })
      return res.data.data
    },
    sendResponse: async (
      messageId: string,
      payload: SendResponsePayload,
      staff: { id: string; name: string; avatar?: string }
    ) => {
      if (USE_MOCK_API) return MockApiService.sendResponse(messageId, payload.body, payload.send_to_sender, staff)
      const res = await apiClient.post(`/messages/${messageId}/responses`, payload)
      return res.data.data
    },
    createInternalRequest: async (
      payload: InternalRequestPayload,
      requester: User
    ): Promise<{ message_id: string; status: string }> => {
      if (USE_MOCK_API) return MockApiService.createInternalRequest(payload, requester)
      const response = await apiClient.post('/messages/internal-requests', payload)
      return response.data.data
    },
    createExternalRequest: async (
      payload: ExternalRequestPayload,
      requester: User
    ): Promise<{ message_id: string; status: string }> => {
      if (USE_MOCK_API) return MockApiService.createExternalRequest(payload, requester)
      const response = await apiClient.post('/messages/external-requests', payload)
      return response.data.data
    },
  },

  me: {
    dashboard: async (viewer: User) => {
      if (USE_MOCK_API) {
        const dashboard = await MockApiService.getStaffDashboard(viewer.id)
        return { summary: dashboard.summary, messages: dashboard.messages, responses: dashboard.responses }
      }
      const response = await apiClient.get('/me/dashboard')
      return mapBackendMeDashboard(response.data.data as BackendMeDashboard)
    },
    messages: async (viewer: User, filters?: MeMessageFilters): Promise<ApiResponse<Message[]>> => {
      if (USE_MOCK_API) {
        const dashboard = await MockApiService.getStaffDashboard(viewer.id)
        const filtered = filters?.status && filters.status !== 'all'
          ? dashboard.messages.filter((message) => message.status === filters.status)
          : dashboard.messages
        const page = filters?.page ?? 1
        const limit = filters?.limit ?? 20
        return {
          data: filtered.slice((page - 1) * limit, page * limit),
          meta: { page, limit, total: filtered.length, totalPages: Math.ceil(filtered.length / limit) },
        }
      }
      const response = await apiClient.get('/me/messages', { params: cleanBackendParams({ ...(filters ?? {}) }) })
      const references = await getBackendReferences(viewer)
      return {
        data: (response.data.data as BackendMessage[]).map((message) => mapBackendMessage(message, references)),
        meta: response.data.meta,
      }
    },
    responses: async (viewer: User, filters?: MeResponseFilters): Promise<ApiResponse<MessageResponse[]>> => {
      if (USE_MOCK_API) {
        const dashboard = await MockApiService.getStaffDashboard(viewer.id)
        const page = filters?.page ?? 1
        const limit = filters?.limit ?? 20
        return {
          data: dashboard.responses.slice((page - 1) * limit, page * limit),
          meta: { page, limit, total: dashboard.responses.length, totalPages: Math.ceil(dashboard.responses.length / limit) },
        }
      }
      const response = await apiClient.get('/me/responses', { params: cleanBackendParams({ ...(filters ?? {}) }) })
      const references = await getBackendReferences(viewer)
      return {
        data: (response.data.data as BackendMessageResponse[]).map((item) => mapBackendResponse(item, references)),
        meta: response.data.meta,
      }
    },
    performance: async (viewer: User): Promise<StaffPerformanceSummary | undefined> => {
      if (USE_MOCK_API) {
        const staff = await MockApiService.getMonitoringStaff()
        return staff.find((item) => item.staff_id === viewer.id)
      }
      const response = await apiClient.get('/me/performance')
      const payload = response.data.data as BackendStaffPerformance | BackendStaffPerformance[]
      const item = Array.isArray(payload) ? payload[0] : payload
      if (!item) return undefined
      const references = await getBackendReferences(viewer)
      return mapBackendStaffPerformance(item, references.staff)
    },
  },

  meetings: {
    list: async (viewer: User): Promise<StaffMeeting[]> => {
      if (USE_MOCK_API) return MockApiService.getMeetings(viewer)
      throw new Error('Meetings are not available in the mounted backend API')
    },
    create: async (payload: CreateMeetingPayload, organizer: User): Promise<MeetingCreateResult> => {
      if (USE_MOCK_API) return MockApiService.createMeeting(payload, organizer)
      throw new Error('Meetings are not available in the mounted backend API')
    },
    respond: async (
      meetingId: string,
      response: MeetingResponse,
      actor: User
    ): Promise<StaffMeeting> => {
      if (USE_MOCK_API) return MockApiService.respondToMeeting(meetingId, response, actor)
      throw new Error('Meetings are not available in the mounted backend API')
    },
  },

  payroll: {
    listPeriods: async (): Promise<LivePayrollPeriod[]> => {
      throw new Error('Payroll periods are not available in the mounted backend API')
    },
    createPeriod: async (period: string): Promise<LivePayrollPeriod> => {
      throw new Error('Payroll periods are not available in the mounted backend API')
    },
    updateLine: async (
      periodId: string,
      lineId: string,
      values: { basic_salary?: number; deduction?: number; backlog?: number; allowance?: number }
    ): Promise<LivePayrollPeriod> => {
      throw new Error('Payroll updates are not available in the mounted backend API')
    },
    approvePeriod: async (periodId: string): Promise<LivePayrollPeriod> => {
      throw new Error('Payroll approval is not available in the mounted backend API')
    },
    approveGroup: async (period: PayrollPeriod, actor: User): Promise<PayrollPeriod> => {
      if (USE_MOCK_API) return MockApiService.approveGroupPayroll(period, actor)
      throw new Error('Payroll approval is not part of the HR Contact Hub API')
    },
  },

  operations: {
    list: async (): Promise<LiveOperationWorkItem[]> => {
      const items: LiveOperationWorkItem[] = []
      const seen = new Set<string>()
      for (let page = 1; ; page += 1) {
        const response = await apiClient.get('/operations/work-items', { params: { page, limit: 100 } })
        const { data, meta } = response.data
        if (!Array.isArray(data) || !Number.isInteger(meta?.total) || meta.total < 0) {
          throw new Error('The server returned an invalid operations list')
        }
        for (const item of data as LiveOperationWorkItem[]) {
          if (typeof item.id !== 'string' || seen.has(item.id)) {
            throw new Error('Operations changed while loading; try again')
          }
          seen.add(item.id)
          items.push(item)
        }
        if (items.length >= meta.total) return items
        if (!data.length) throw new Error('Operations pagination returned an incomplete result')
      }
    },
    create: async (payload: {
      entity_id: string
      title: string
      description?: string | null
      assigned_to?: string | null
      status?: LiveOperationStatus
      priority?: 'low' | 'medium' | 'high'
      due_at?: string | null
    }): Promise<LiveOperationWorkItem> => {
      const response = await apiClient.post('/operations/work-items', payload)
      return response.data.data as LiveOperationWorkItem
    },
    updateStatus: async (
      id: string,
      status: LiveOperationStatus
    ): Promise<LiveOperationWorkItem> => {
      const response = await apiClient.patch(`/operations/work-items/${id}`, { status })
      return response.data.data as LiveOperationWorkItem
    },
    listEntities: async (): Promise<GroupEntity[]> => {
      if (USE_MOCK_API || !OPERATIONS_BACKEND_ENABLED) return MockApiService.getOperationEntities()
      const res = await apiClient.get('/operations/entities')
      return (res.data.data as BackendGroupEntity[]).map(mapBackendGroupEntity)
    },
    listWorkItems: async (filters?: {
      entity_id?: string
      status?: OperationalWorkItem['status']
      assigned_to?: string
    }): Promise<OperationalWorkItem[]> => {
      if (USE_MOCK_API || !OPERATIONS_BACKEND_ENABLED) return MockApiService.getOperationWorkItems(filters)
      const items: OperationalWorkItem[] = []
      const backendStatus = filters?.status === 'planned'
        ? 'open'
        : filters?.status === 'complete'
          ? 'completed'
          : filters?.status === 'needs_review'
            ? 'in_progress'
            : filters?.status
      const params = cleanBackendParams({
        entity_id: filters?.entity_id,
        status: backendStatus,
        assigned_to: filters?.assigned_to,
      })
      for (let page = 1; ; page += 1) {
        const res = await apiClient.get('/operations/work-items', {
          params: { ...params, page, limit: 100 },
        })
        const batch = (res.data.data as BackendOperationalWorkItem[]).map(mapBackendOperationalWorkItem)
        items.push(...batch)
        const total = Number(res.data.meta?.total ?? items.length)
        if (items.length >= total) return items
        if (!batch.length) throw new Error('Operations pagination returned an incomplete result')
      }
    },
    createWorkItem: async (
      payload: CreateOperationalWorkItemPayload,
      actor?: User
    ): Promise<OperationalWorkItem> => {
      if (USE_MOCK_API || !OPERATIONS_BACKEND_ENABLED) return MockApiService.createOperationWorkItem(payload, actor)
      const status = payload.status === 'planned'
        ? 'open'
        : payload.status === 'complete'
          ? 'completed'
          : payload.status === 'needs_review'
            ? 'in_progress'
            : payload.status
      const res = await apiClient.post('/operations/work-items', {
        entity_id: payload.entity_id,
        title: payload.title,
        description: payload.summary || null,
        assigned_to: payload.assignee_id ?? payload.owner_id ?? null,
        status,
        priority: payload.priority === 'urgent' ? 'high' : payload.priority,
        due_at: payload.due_date || null,
      })
      return mapBackendOperationalWorkItem(res.data.data as BackendOperationalWorkItem)
    },
    updateWorkItem: async (
      id: string,
      payload: UpdateOperationalWorkItemPayload,
      actor?: User
    ): Promise<OperationalWorkItem> => {
      if (USE_MOCK_API || !OPERATIONS_BACKEND_ENABLED) return MockApiService.updateOperationWorkItem(id, payload, actor)
      const body: Record<string, unknown> = {}
      if (payload.entity_id !== undefined) body.entity_id = payload.entity_id
      if (payload.title !== undefined) body.title = payload.title
      if (payload.summary !== undefined) body.description = payload.summary || null
      if (payload.owner_id !== undefined || payload.assignee_id !== undefined) {
        body.assigned_to = payload.assignee_id ?? payload.owner_id ?? null
      }
      if (payload.status !== undefined) {
        body.status = payload.status === 'planned'
          ? 'open'
          : payload.status === 'complete'
            ? 'completed'
            : payload.status === 'needs_review'
              ? 'in_progress'
              : payload.status
      }
      if (payload.priority !== undefined) body.priority = payload.priority === 'urgent' ? 'high' : payload.priority
      if (payload.due_date !== undefined) body.due_at = payload.due_date || null
      const res = await apiClient.patch(`/operations/work-items/${id}`, body)
      return mapBackendOperationalWorkItem(res.data.data as BackendOperationalWorkItem)
    },
  },

  recruitment: {
    listOpenings: async (): Promise<LiveRecruitmentOpening[]> => {
      throw new Error('Recruitment is not available in the mounted backend API')
    },
    createOpening: async (payload: {
      title: string; department: string; company_id: string
    }): Promise<LiveRecruitmentOpening> => {
      throw new Error('Recruitment is not available in the mounted backend API')
    },
    updateOpeningStatus: async (
      id: string, status: LiveRecruitmentOpening['status'], expectedStatus: LiveRecruitmentOpening['status']
    ): Promise<LiveRecruitmentOpening> => {
      throw new Error('Recruitment is not available in the mounted backend API')
    },
    list: async (actor: User): Promise<RecruitmentData> => {
      if (USE_MOCK_API) return MockApiService.getRecruitmentData(actor)
      throw new Error('Recruitment is not available in the mounted backend API')
    },
    createApplication: async (
      payload: CreateCandidateApplicationPayload,
      actor: User
    ): Promise<CandidateApplication> => {
      if (USE_MOCK_API) return MockApiService.createCandidateApplication(payload, actor)
      throw new Error('Recruitment is not available in the mounted backend API')
    },
    moveToScreening: async (id: string, actor: User): Promise<CandidateApplication> => {
      if (USE_MOCK_API) return MockApiService.moveCandidateToScreening(id, actor)
      throw new Error('Recruitment is not available in the mounted backend API')
    },
    scheduleInterview: async (
      id: string,
      payload: { scheduledAt: string; interviewer: string },
      actor: User
    ): Promise<CandidateApplication> => {
      if (USE_MOCK_API) return MockApiService.scheduleCandidateInterview(id, payload, actor)
      throw new Error('Recruitment is not available in the mounted backend API')
    },
    recordInterview: async (
      id: string,
      payload: { rating: number; feedback: string },
      actor: User
    ): Promise<CandidateApplication> => {
      if (USE_MOCK_API) return MockApiService.recordCandidateInterview(id, payload, actor)
      throw new Error('Recruitment is not available in the mounted backend API')
    },
    issueOffer: async (id: string, actor: User): Promise<CandidateApplication> => {
      if (USE_MOCK_API) return MockApiService.issueCandidateOffer(id, actor)
      throw new Error('Recruitment is not available in the mounted backend API')
    },
    rejectApplication: async (
      id: string,
      reason: string,
      actor: User
    ): Promise<CandidateApplication> => {
      if (USE_MOCK_API) return MockApiService.rejectCandidateApplication(id, reason, actor)
      throw new Error('Recruitment is not available in the mounted backend API')
    },
    respondToOffer: async (
      id: string,
      response: 'accepted' | 'declined',
      actor: User
    ): Promise<CandidateApplication> => {
      if (USE_MOCK_API) return MockApiService.respondToCandidateOffer(id, response, actor)
      throw new Error('Recruitment is not available in the mounted backend API')
    },
    updateOnboardingTask: async (
      id: string,
      taskId: string,
      isComplete: boolean,
      actor: User
    ): Promise<CandidateApplication> => {
      if (USE_MOCK_API) return MockApiService.updateCandidateOnboardingTask(id, taskId, isComplete, actor)
      throw new Error('Recruitment is not available in the mounted backend API')
    },
  },

  pos: {
    dashboard: async (actor: User): Promise<PosDashboardData> => {
      if (USE_MOCK_API) return MockApiService.getPosDashboard(actor)
      throw new Error('Point of sale is not available in the mounted backend API')
    },
    createSale: async (
      payload: PosSaleCreatePayload,
      actor: User
    ): Promise<PosSale> => {
      if (USE_MOCK_API) return MockApiService.createPosSale(actor, payload)
      throw new Error('Point of sale is not available in the mounted backend API')
    },
  },

  webOrders: {
    dashboard: async (actor: User): Promise<WebOrdersDashboardData> => {
      if (USE_MOCK_API) return MockApiService.getWebOrdersDashboard(actor)
      throw new Error('Web orders are not available in the mounted backend API')
    },
  },

  logistics: {
    dashboard: async (actor: User): Promise<LogisticsDashboardData> => {
      if (USE_MOCK_API) return MockApiService.getLogisticsDashboard(actor)
      throw new Error('Logistics is not available in the mounted backend API')
    },
    fulfillTask: async (
      taskId: string,
      actor: User
    ): Promise<WebOrder> => {
      if (USE_MOCK_API) return MockApiService.fulfillLogisticsTask(taskId, actor)
      throw new Error('Logistics is not available in the mounted backend API')
    },
    issueTaskReceipt: async (
      taskId: string,
      actor: User
    ): Promise<{ order: WebOrder; sale: PosSale }> => {
      if (USE_MOCK_API) return MockApiService.issueLogisticsTaskReceipt(taskId, actor)
      throw new Error('Logistics is not available in the mounted backend API')
    },
  },

  // --- Staff Management & Responder Dashboard ---
  staff: {
    getContactDetails: async (id: string): Promise<StaffContactDetails | null> => {
      throw new Error('Staff contact details are not available in the mounted backend API')
    },
    updateContactDetails: async (id: string, details: StaffContactDetails): Promise<void> => {
      throw new Error('Staff contact details are not available in the mounted backend API')
    },
    list: async (filters?: StaffFilters): Promise<User[]> => {
      if (USE_MOCK_API) return MockApiService.getStaff(filters)
      const { all_pages, include_hr, include_admins, ...params } = filters ?? {}
      if (all_pages || include_hr || include_admins) {
        const users: BackendUser[] = []
        let page = 1
        let total: number
        do {
          const res = await apiClient.get('/staff', { params: cleanBackendParams({ ...params, page, limit: 100 }) })
          const batch = res.data.data as BackendUser[]
          if (!batch.length && users.length < res.data.meta.total) {
            throw new Error('Staff directory pagination returned an incomplete result')
          }
          users.push(...batch)
          total = res.data.meta.total
          page += 1
        } while (users.length < total)
        const includedRoles = [
          ...(include_hr ? ['hr'] : []),
          ...(include_admins ? ['super_admin'] : []),
        ]
        for (const role of includedRoles) {
          let rolePage = 1
          let roleTotal = 0
          const roleUsers: BackendUser[] = []
          do {
            const response = await apiClient.get('/users', {
              params: { role, page: rolePage, limit: 100 },
            })
            const batch = response.data.data as BackendUser[]
            roleUsers.push(...batch)
            roleTotal = Number(response.data.meta?.total ?? batch.length)
            rolePage += 1
            if (!batch.length && roleUsers.length < roleTotal) {
              throw new Error('User directory pagination returned an incomplete result')
            }
          } while ((rolePage - 1) * 100 < roleTotal)
          users.push(...roleUsers)
        }
        const uniqueUsers = [...new Map(users.map((user) => [user.id, user])).values()]
        return uniqueUsers.map(mapBackendUser)
      }
      const res = await apiClient.get('/staff', { params: cleanBackendParams(params) })
      return (res.data.data as BackendUser[]).map(mapBackendUser)
    },
    get: async (id: string): Promise<User> => {
      if (USE_MOCK_API) {
        const staff = await MockApiService.getStaff()
        const found = staff.find((item) => item.id === id)
        if (!found) throw new Error('Staff member not found')
        return found
      }
      const res = await apiClient.get(`/staff/${id}`)
      return mapBackendUser(res.data.data as BackendUser)
    },
    create: async (payload: CreateStaffPayload): Promise<User> => {
      if (USE_MOCK_API) return MockApiService.createStaff(payload)
      const body = cleanBackendParams({
        name: payload.name,
        email: payload.email,
        phone: payload.phone,
        department: payload.department,
        category_ids: payload.category_ids,
      })
      const extendedFields = [
        'job_title', 'company_id', 'unit_id', 'work_location',
        'date_of_birth', 'hire_date', 'employment_type', 'manager_id',
      ] as const
      extendedFields.forEach((key) => {
        if (payload[key] !== undefined) body[key] = payload[key] || null
      })
      if (payload.access_scopes !== undefined) body.access_scopes = toBackendAccessScopes(payload.access_scopes)
      if (payload.additional_roles !== undefined) body.additional_roles = payload.additional_roles
      const res = await apiClient.post('/staff', body)
      const created = res.data.data as Partial<BackendUser> & { id: string }
      return mapBackendUser({
        id: created.id,
        name: created.name || payload.name,
        email: created.email || payload.email,
        role: created.role || 'staff',
        department: created.department ?? payload.department,
        phone: created.phone ?? payload.phone,
        job_title: created.job_title ?? payload.job_title,
        company_id: created.company_id ?? payload.company_id,
        unit_id: created.unit_id ?? payload.unit_id,
        work_location: created.work_location ?? payload.work_location,
        date_of_birth: created.date_of_birth ?? payload.date_of_birth,
        hire_date: created.hire_date ?? payload.hire_date,
        is_active: created.is_active ?? true,
        category_ids: created.category_ids ?? payload.category_ids,
        employment_type: created.employment_type ?? payload.employment_type,
        manager_id: created.manager_id ?? payload.manager_id,
        access_scopes: created.access_scopes ?? toBackendAccessScopes(payload.access_scopes),
        additional_roles: created.additional_roles ?? payload.additional_roles ?? [],
        created_at: created.created_at,
      })
    },
    update: async (id: string, payload: UpdateStaffPayload, actor?: User): Promise<User> => {
      if (USE_MOCK_API) return MockApiService.updateStaff(id, payload, actor)
      const body: Record<string, unknown> = {}
      ;(['name', 'email', 'phone', 'department', 'category_ids', 'employment_type', 'manager_id'] as const).forEach((key) => {
        if (payload[key] !== undefined) body[key] = payload[key]
      })
      if (payload.additional_roles !== undefined) body.additional_roles = payload.additional_roles
      if (payload.access_scopes !== undefined) body.access_scopes = toBackendAccessScopes(payload.access_scopes)
      ;(['job_title', 'company_id', 'unit_id', 'work_location', 'date_of_birth', 'hire_date'] as const).forEach((key) => {
        if (payload[key] !== undefined) body[key] = payload[key] || null
      })
      if (payload.role !== undefined) throw new Error('Access role changes are not supported in the staff directory')
      if (Object.keys(body).length > 0) {
        await apiClient.patch(`/staff/${id}`, body)
      }
      if (payload.is_active !== undefined) {
        await apiClient.patch(`/staff/${id}/status`, { is_active: payload.is_active })
      }
      const detail = await apiClient.get(`/staff/${id}`)
      return mapBackendUser(detail.data.data as BackendUser)
    },
    transfer: async (
      id: string,
      payload: StaffTransferPayload,
      actor: User
    ): Promise<StaffTransferResult> => {
      if (USE_MOCK_API) return MockApiService.transferStaff(id, payload, actor)
      const { expected_assignment: _expectedAssignment, ...body } = payload
      const response = await apiClient.post(`/staff/${id}/transfer`, body)
      const staff = await apiClient.get(`/staff/${id}`)
      return { ...response.data.data, staff: mapBackendUser(staff.data.data as BackendUser) }
    },
    requestTermination: async (id: string, reason: string, actor: User) => {
      if (USE_MOCK_API) return MockApiService.requestStaffTermination(id, reason, actor)
      const response = await apiClient.post(`/staff/${id}/termination-requests`, { reason })
      return response.data.data
    },
    listTerminationRequests: async (viewer: User, filters?: TerminationRequestFilters): Promise<StaffTerminationRequest[]> => {
      if (USE_MOCK_API) return MockApiService.getTerminationRequests(viewer)
      const params = cleanBackendParams({ ...(filters ?? {}) })
      const requests: BackendTerminationRequest[] = []
      let page = 1
      let total: number | undefined
      do {
        const response = await apiClient.get('/staff/termination-requests', {
          params: { ...params, page, limit: 100 },
        })
        const batch = response.data.data as BackendTerminationRequest[]
        requests.push(...batch)
        total = Number(response.data.meta?.total ?? requests.length)
        page += 1
        if (!batch.length && requests.length < total) {
          throw new Error('Termination request pagination returned an incomplete result')
        }
      } while (requests.length < total)
      const staff = await api.staff.list({ all_pages: true })
      return requests.map((item) => mapBackendTerminationRequest(item, staff))
    },
    decideTermination: async (
      id: string,
      decision: StaffTerminationDecision,
      actor: User
    ): Promise<StaffTerminationRequest> => {
      if (USE_MOCK_API) return MockApiService.decideStaffTermination(id, decision, actor)
      const response = await apiClient.post(`/staff/termination-requests/${id}/decision`, decision)
      const staff = await api.staff.list({ all_pages: true })
      return mapBackendTerminationRequest(response.data.data as BackendTerminationRequest, staff)
    },
    promote: async (
      id: string,
      payload: { new_job_title: string; effective_date: string; reason: string },
      actor: User
    ): Promise<User> => {
      if (USE_MOCK_API) return MockApiService.promoteStaff(id, payload, actor)
      const response = await apiClient.post(`/staff/${id}/promote`, payload)
      const staff = await apiClient.get(`/staff/${id}`)
      return mapBackendUser(staff.data.data as BackendUser)
    },
    getDashboard: async (staffId: string) => {
      if (USE_MOCK_API) return MockApiService.getStaffDashboard(staffId)
      const [dashboardRes, messagesRes, responsesRes, references] = await Promise.all([
        apiClient.get('/me/dashboard'),
        apiClient.get('/me/messages', { params: { limit: 50 } }),
        apiClient.get('/me/responses', { params: { limit: 20 } }),
        getBackendReferences(),
      ])
      const dashboard = mapBackendMeDashboard(dashboardRes.data.data as BackendMeDashboard)
      return {
        ...dashboard,
        messages: (messagesRes.data.data as BackendMessage[]).map((message) =>
          mapBackendMessage(message, references)
        ),
        responses: (responsesRes.data.data as BackendMessageResponse[]).map((response) =>
          mapBackendResponse(response, references)
        ),
      }
    },
    getPerformance: async (viewer?: User): Promise<StaffPerformanceSummary | undefined> => {
      if (USE_MOCK_API) {
        if (!viewer?.id) return undefined
        const staff = await MockApiService.getMonitoringStaff()
        return staff.find((item) => item.staff_id === viewer.id)
      }
      const res = await apiClient.get('/me/performance')
      const payload = res.data.data as BackendStaffPerformance | BackendStaffPerformance[]
      const item = Array.isArray(payload) ? payload[0] : payload
      if (!item) return undefined
      const references = await getBackendReferences(viewer)
      return mapBackendStaffPerformance(item, references.staff)
    },
  },

  // --- Response Monitoring (HR / Super Admin) ---
  monitoring: {
    getOverview: async (): Promise<DashboardOverviewStats> => {
      if (USE_MOCK_API) return MockApiService.getMonitoringOverview()
      const year = new Date().getFullYear()
      const [res, websites, categories] = await Promise.all([
        apiClient.get('/monitoring/overview', {
          params: { from: `${year}-01-01`, to: `${year}-12-31` },
        }),
        safeBackendCall(api.websites.list()),
        safeBackendCall(api.categories.list()),
      ])
      return mapBackendMonitoringOverview(
        res.data.data as BackendMonitoringOverview,
        websites ?? [],
        categories ?? []
      )
    },
    getStaffList: async (): Promise<StaffPerformanceSummary[]> => {
      if (USE_MOCK_API) return MockApiService.getMonitoringStaff()
      const [res, staff] = await Promise.all([
        apiClient.get('/monitoring/staff'),
        safeBackendCall(api.staff.list({ all_pages: true })),
      ])
      return (res.data.data as BackendStaffPerformance[]).map((item) =>
        mapBackendStaffPerformance(item, staff ?? [])
      )
    },
    getStaffDetail: async (staffId: string): Promise<StaffPerformanceSummary> => {
      if (USE_MOCK_API) {
        const staff = await MockApiService.getMonitoringStaff()
        const found = staff.find((item) => item.staff_id === staffId)
        if (!found) throw new Error('Staff performance not found')
        return found
      }
      const [res, staff] = await Promise.all([
        apiClient.get(`/monitoring/staff/${staffId}`),
        safeBackendCall(api.staff.list({ all_pages: true })),
      ])
      const payload = res.data.data as BackendStaffPerformance & {
        performance?: BackendStaffPerformance
      }
      return mapBackendStaffPerformance(payload.performance ?? payload, staff ?? [])
    },
    getResponsesFeed: async (filters?: MonitoringFilters) => {
      if (USE_MOCK_API) return MockApiService.getMonitoringResponses(filters)
      const [res, staff] = await Promise.all([
        apiClient.get('/monitoring/responses', { params: cleanBackendParams({ ...(filters ?? {}) }) }),
        safeBackendCall(api.staff.list({ all_pages: true })),
      ])
      const references = { staff: staff ?? [], users: staff ?? [] }
      return {
        data: (res.data.data as BackendMessageResponse[]).map((response) =>
          mapBackendResponse(response, references)
        ),
        meta: res.data.meta,
      }
    },
    getOverdue: async (): Promise<Message[]> => {
      if (USE_MOCK_API) return MockApiService.getMonitoringOverdue()
      const [res, references] = await Promise.all([
        apiClient.get('/monitoring/overdue'),
        getBackendReferences(),
      ])
      return (res.data.data as BackendMessage[]).map((message) =>
        mapBackendMessage(message, references)
      )
    },
    sendReminder: async (staffId: string, messageId?: string, note?: string) => {
      if (USE_MOCK_API) return MockApiService.sendStaffReminder(staffId, messageId, note)
      const res = await apiClient.post(`/monitoring/staff/${staffId}/remind`, { message_id: messageId, note })
      return {
        success: true,
        message: 'Reminder queued for the staff member',
        data: res.data.data,
      }
    },
    exportCsv: async (filters?: MonitoringFilters): Promise<Blob> => {
      if (USE_MOCK_API) throw new Error('Monitoring export is only available in backend mode')
      const res = await apiClient.get('/monitoring/export', {
        params: cleanBackendParams({ ...(filters ?? {}) }),
        responseType: 'blob',
      })
      return res.data as Blob
    },
  },

  // --- Websites ---
  websites: {
    list: async (): Promise<Website[]> => {
      if (USE_MOCK_API) return MockApiService.getWebsites()
      const res = await apiClient.get('/websites')
      return (res.data.data as BackendWebsite[]).map(mapBackendWebsite)
    },
    create: async (payload: CreateWebsitePayload): Promise<Website> => {
      if (USE_MOCK_API) return MockApiService.createWebsite(payload.name, payload.domain)
      const res = await apiClient.post('/websites', payload)
      const created = res.data.data as BackendWebsite & { site_key?: string }
      return { ...mapBackendWebsite({ ...created, domain: created.domain ?? payload.domain }), site_key: created.site_key ?? '' }
    },
    rotateKey: async (id: string): Promise<Website> => {
      if (USE_MOCK_API) return MockApiService.rotateSiteKey(id)
      const res = await apiClient.patch(`/websites/${id}`, { rotate_key: true })
      const rotated = res.data.data as BackendWebsite & { site_key?: string }
      const websites = await api.websites.list()
      const current = websites.find((website) => website.id === id)
      return { ...(current ?? mapBackendWebsite(rotated)), site_key: rotated.site_key ?? '' }
    },
    update: async (id: string, payload: UpdateWebsitePayload): Promise<Website> => {
      if (USE_MOCK_API) return MockApiService.updateWebsite(id, payload)
      const res = await apiClient.patch(`/websites/${id}`, payload)
      const updated = res.data.data as BackendWebsite & { site_key?: string }
      const websites = await api.websites.list()
      const current = websites.find((website) => website.id === id)
      return {
        ...(current ?? mapBackendWebsite(updated)),
        site_key: updated.site_key ?? '',
      }
    },
  },

  // --- Categories ---
  categories: {
    list: async (): Promise<Category[]> => {
      if (USE_MOCK_API) return MockApiService.getCategories()
      const [res, staff] = await Promise.all([
        apiClient.get('/categories'),
        safeBackendCall(api.staff.list({ all_pages: true })),
      ])
      return (res.data.data as BackendCategory[]).map((category) => {
        const mapped = mapBackendCategory(category)
        const assignee = staff?.find((item) => item.id === category.default_assignee_id)
        return { ...mapped, default_assignee_name: assignee?.name }
      })
    },
    create: async (payload: CreateCategoryPayload): Promise<Category> => {
      if (USE_MOCK_API) {
        return MockApiService.createCategory({
          ...payload,
          default_assignee_id: payload.default_assignee_id ?? undefined,
        })
      }
      const body: Record<string, unknown> = {
        name: payload.name,
        default_assignee_id: payload.default_assignee_id || null,
        description: payload.description ?? null,
        audience: payload.audience === 'both' ? 'all' : payload.audience,
      }
      if (payload.keywords !== undefined) body.keywords = payload.keywords
      const res = await apiClient.post('/categories', body)
      const created = res.data.data as BackendCategory
      const [staff, categories] = await Promise.all([
        safeBackendCall(api.staff.list({ all_pages: true })),
        safeBackendCall(api.categories.list()),
      ])
      const category = categories?.find((item) => item.id === created.id) ?? mapBackendCategory({
        ...created,
        default_assignee_id: created.default_assignee_id ?? payload.default_assignee_id ?? null,
        description: created.description ?? payload.description ?? null,
        audience: created.audience ?? toBackendCategoryAudience(payload.audience),
        keywords: created.keywords ?? payload.keywords,
      })
      const assigneeId = category.default_assignee_id
      const assignee = staff?.find((item) => item.id === assigneeId)
      return { ...category, default_assignee_name: assignee?.name }
    },
    update: async (id: string, payload: UpdateCategoryPayload): Promise<Category> => {
      if (USE_MOCK_API) return MockApiService.updateCategory(id, payload)
      const body: Record<string, unknown> = {}
      if (payload.name !== undefined) body.name = payload.name
      if (payload.description !== undefined) body.description = payload.description
      if (payload.audience !== undefined) body.audience = toBackendCategoryAudience(payload.audience)
      if (payload.keywords !== undefined) body.keywords = payload.keywords
      if (payload.is_active !== undefined) body.is_active = payload.is_active
      if (payload.default_assignee_id !== undefined) body.default_assignee_id = payload.default_assignee_id
      const res = await apiClient.patch(`/categories/${id}`, body)
      const updated = res.data.data as BackendCategory
      const [staff, categories] = await Promise.all([
        safeBackendCall(api.staff.list({ all_pages: true })),
        safeBackendCall(api.categories.list()),
      ])
      const category = categories?.find((item) => item.id === updated.id) ?? mapBackendCategory(updated)
      const assignee = staff?.find((item) => item.id === category.default_assignee_id)
      return { ...category, default_assignee_name: assignee?.name }
    },
    delete: async (id: string): Promise<boolean> => {
      if (USE_MOCK_API) return MockApiService.deleteCategory(id)
      await apiClient.delete(`/categories/${id}`)
      return true
    },
  },

  // --- Super Admin Users ---
  users: {
    changeRole: async (id: string, role: 'staff' | 'hr' | 'super_admin', expectedRole: 'staff' | 'hr' | 'super_admin'): Promise<void> => {
      if (USE_MOCK_API) throw new Error('Backend access roles are only available in backend mode')
      await apiClient.patch(`/users/${id}`, { role })
    },
    list: async (filters?: UserFilters): Promise<User[]> => {
      if (USE_MOCK_API) return MockApiService.getUsers()
      const { all_pages, ...params } = filters ?? {}
      if (all_pages) {
        const users: BackendUser[] = []
        let page = 1
        let total: number
        do {
          const res = await apiClient.get('/users', { params: cleanBackendParams({ ...params, page, limit: 100 }) })
          const batch = res.data.data as BackendUser[]
          if (!batch.length && users.length < (res.data.meta?.total ?? 0)) {
            throw new Error('User directory pagination returned an incomplete result')
          }
          users.push(...batch)
          total = Number(res.data.meta?.total ?? users.length)
          page += 1
        } while (users.length < total)
        return users.map(mapBackendUser)
      }
      const res = await apiClient.get('/users', { params: cleanBackendParams(params) })
      return (res.data.data as BackendUser[]).map(mapBackendUser)
    },
    create: async (payload: CreateUserPayload): Promise<User> => {
      if (USE_MOCK_API) throw new Error('User creation is only available in backend mode')
      const res = await apiClient.post('/users', {
        name: payload.name,
        email: payload.email,
        role: payload.role,
      })
      const created = res.data.data as Partial<BackendUser> & { id: string }
      return mapBackendUser({
        id: created.id,
        name: created.name || payload.name,
        email: created.email || payload.email,
        role: created.role || payload.role,
        is_active: created.is_active ?? true,
        created_at: created.created_at,
      })
    },
    update: async (id: string, payload: UpdateUserPayload): Promise<User> => {
      if (USE_MOCK_API) throw new Error('User updates are only available in backend mode')
      const body: Record<string, unknown> = {}
      if (payload.name !== undefined) body.name = payload.name
      if (payload.email !== undefined) body.email = payload.email
      if (payload.phone !== undefined) body.phone = payload.phone
      if (payload.department !== undefined) body.department = payload.department
      if (payload.role !== undefined) body.role = payload.role
      let updated: BackendUser | undefined
      if (Object.keys(body).length > 0) {
        const response = await apiClient.patch(`/users/${id}`, body)
        updated = response.data.data as BackendUser
      }
      if (payload.is_active !== undefined) {
        const response = await apiClient.patch(`/users/${id}/status`, { is_active: payload.is_active })
        updated = response.data.data as BackendUser
      }
      if (updated) {
        if (updated.name && updated.email) return mapBackendUser(updated)
        const directoryUser = await getBackendUserById(id, updated.role)
        return mapBackendUser({ ...directoryUser, ...updated })
      }
      throw new Error('User update did not include any changes')
    },
    setStatus: async (id: string, isActive: boolean): Promise<User> => {
      if (USE_MOCK_API) throw new Error('User status changes are only available in backend mode')
      const response = await apiClient.patch(`/users/${id}/status`, { is_active: isActive })
      const updated = response.data.data as BackendUser
      if (updated.name && updated.email) return mapBackendUser(updated)
      const directoryUser = await getBackendUserById(id, updated.role)
      return mapBackendUser({ ...directoryUser, ...updated })
    },
  },

  // --- Audit Logs ---
  auditLogs: {
    list: async (filters?: AuditLogFilters): Promise<AuditLog[]> => {
      if (USE_MOCK_API) return MockApiService.getAuditLogs()
      const params = cleanBackendParams({ ...(filters ?? {}) })
      const first = await apiClient.get('/audit-logs', { params: { ...params, page: 1, limit: 100 } })
      const firstMeta = first.data.meta as { total?: number; limit?: number; totalPages?: number } | undefined
      const totalPages = firstMeta?.totalPages ?? Math.ceil((firstMeta?.total ?? 0) / (firstMeta?.limit ?? 100))
      const pages = await Promise.all(
        Array.from({ length: Math.max(0, totalPages - 1) }, (_, index) =>
          apiClient.get('/audit-logs', { params: { ...params, page: index + 2, limit: 100 } })
        )
      )
      return [first, ...pages]
        .flatMap((res) => res.data.data as BackendAuditLog[])
        .map(mapBackendAuditLog)
    },
    get: async (id: string): Promise<AuditLog & { reversal?: BackendAuditLogDetail['reversal'] }> => {
      if (USE_MOCK_API) {
        const logs = await MockApiService.getAuditLogs()
        const found = logs.find((log) => log.id === id)
        if (!found) throw new Error('Audit log not found')
        return found
      }
      const res = await apiClient.get(`/audit-logs/${id}`)
      const detail = res.data.data as BackendAuditLogDetail
      return { ...mapBackendAuditLog(detail), reversal: detail.reversal }
    },
  },

  // --- Notifications ---
  notifications: {
    list: async (viewer?: User, filters?: NotificationFilters): Promise<NotificationItem[]> => {
      if (USE_MOCK_API) return MockApiService.getNotifications(viewer)
      const params = cleanBackendParams({ unread: filters?.unread === undefined ? undefined : String(filters.unread) })
      const first = await apiClient.get('/notifications', { params: { ...params, page: 1, limit: 100 } })
      const firstMeta = first.data.meta as { total?: number; limit?: number; totalPages?: number } | undefined
      const totalPages = firstMeta?.totalPages ?? Math.ceil((firstMeta?.total ?? 0) / (firstMeta?.limit ?? 100))
      const pages = await Promise.all(
        Array.from({ length: Math.max(0, totalPages - 1) }, (_, index) =>
          apiClient.get('/notifications', { params: { ...params, page: index + 2, limit: 100 } })
        )
      )
      return [first, ...pages]
        .flatMap((res) => res.data.data as BackendNotification[])
        .map(mapBackendNotification)
    },
    markRead: async (id: string, viewer?: User): Promise<boolean> => {
      if (USE_MOCK_API) return MockApiService.markNotificationRead(id, viewer)
      await apiClient.patch(`/notifications/${id}/read`)
      return true
    },
    markAllRead: async (viewer?: User): Promise<boolean> => {
      if (USE_MOCK_API) return MockApiService.markAllNotificationsRead(viewer)
      try {
        await apiClient.post('/notifications/read-all')
        return true
      } catch (error) {
        const status = (error as { status?: number; response?: { status?: number } }).status ??
          (error as { response?: { status?: number } }).response?.status
        if (status !== 404) throw error
        const notifications = await api.notifications.list(viewer)
        await Promise.all(
          notifications
            .filter((item) => !item.is_read)
            .map((item) => api.notifications.markRead(item.id, viewer))
        )
        return true
      }
    },
  },

  // --- Public Intake Simulator ---
  publicIntake: {
    submit: async (payload: PublicContactPayload) => {
      if (USE_MOCK_API) return MockApiService.publicContactIntake(payload)
      const { website_key, ...contact } = payload
      const res = await apiClient.post(
        '/public/contact',
        { ...contact, website_url: contact.website_url ?? '' },
        {
          headers: {
            'X-Site-Key': website_key,
          },
        }
      )
      const data = res.data.data as { id?: string; message_id?: string; status?: string }
      return {
        message_id: data.message_id || data.id || '',
        status: data.status || 'created',
      }
    },
  },
}

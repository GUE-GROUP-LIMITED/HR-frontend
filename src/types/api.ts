import { MessageStatus, User, Category } from './index'
import { MeetingAudience, OperationalWorkPriority, OperationalWorkStatus, StaffMeeting } from './operations'

export interface ApiResponse<T> {
  data: T
  meta?: {
    page: number
    limit: number
    total: number
    totalPages?: number
  }
}

export interface ApiError {
  error: {
    code: string
    message: string
    fields?: Record<string, string>
  }
}

export interface MessageFilters {
  website_id?: string
  source_type?: 'public' | 'internal' | 'external'
  status?: MessageStatus | 'all'
  category_id?: string
  assigned_to?: string
  from?: string
  to?: string
  q?: string
  page?: number
  limit?: number
}

export interface MeMessageFilters {
  status?: MessageStatus | 'all'
  page?: number
  limit?: number
}

export interface MeResponseFilters {
  page?: number
  limit?: number
}

export interface StaffFilters {
  q?: string
  department?: string
  category_id?: string
  is_active?: boolean
  include_hr?: boolean
  include_admins?: boolean
  all_pages?: boolean
}

export interface OrganizationDirectory {
  companies: { id: string; name: string; is_active: boolean }[]
  units: { id: string; name: string; company_id: string; is_active: boolean }[]
  locations: WorkLocation[]
}

export interface WorkLocation {
  id: string
  name: string
  is_active: boolean
}

export interface StaffContactDetails {
  personal_email?: string | null
  response_email?: string | null
  contact_phone?: string | null
  address?: string | null
  next_of_kin_name?: string | null
  next_of_kin_address?: string | null
  next_of_kin_phone?: string | null
  qualification?: string | null
  employment_status?: string | null
  nature_of_employment?: string | null
}

export interface MonitoringFilters {
  from?: string
  to?: string
  website_id?: string
  staff_id?: string
  page?: number
  limit?: number
}

export interface PublicContactPayload {
  name: string
  email: string
  phone?: string
  subject: string
  message: string
  category?: string
  website_key?: string
  website_url?: string
}

export interface InternalRequestPayload {
  category_id: string
  target_unit_id: string
  assignee_id?: string
  subject: string
  message: string
}

export interface RequestRouting {
  companies: { id: string; name: string }[]
  units: { id: string; name: string; company_id: string }[]
  staff: { id: string; name: string; job_title: string | null; company_id: string; unit_id: string | null }[]
}

export interface ExternalRequestPayload {
  category_id: string
  organization_name: string
  contact_name?: string
  contact_email?: string
  subject: string
  message: string
}

export interface CreateStaffPayload {
  name: string
  email: string
  phone?: string
  department: string
  job_title?: string
  company_id?: string
  unit_id?: string
  work_location?: string
  date_of_birth?: string
  hire_date?: string
  employment_type?: string
  manager_id?: string
  access_scopes?: User['access_scopes']
  additional_roles?: string[]
  category_ids: string[]
}

export interface UpdateStaffPayload {
  name?: string
  email?: string
  phone?: string
  department?: string
  job_title?: string
  company_id?: string
  unit_id?: string
  work_location?: string
  date_of_birth?: string
  hire_date?: string
  employment_type?: string
  manager_id?: string
  access_scopes?: User['access_scopes']
  category_ids?: string[]
  additional_roles?: string[]
  role?: User['role']
  is_active?: boolean
}

export interface StaffTransferPayload {
  company_id: string
  unit_id: string
  work_location: string
  department: string
  job_title?: string
  effective_date: string
  reason: string
  expected_assignment?: {
    company_id: string | null
    unit_id: string | null
    work_location: string | null
  }
}

export interface StaffTerminationDecision {
  decision: 'approved' | 'rejected'
  note?: string
}

export interface CreateMeetingPayload {
  kind: 'meeting' | 'event'
  title: string
  description: string
  starts_at: string
  ends_at: string
  location?: string
  audience: MeetingAudience
  invitee_ids?: string[]
  include_branch_managers?: boolean
  higher_invite_reason?: string
}

export type MeetingResponse = 'accepted' | 'declined'

export interface MeetingCreateResult {
  meeting: StaffMeeting
  notified_user_ids: string[]
}

export interface StaffTransferResult {
  staff: User
  email_status: 'sent' | 'simulated' | 'queued'
  letter_text: string
}

export interface SendResponsePayload {
  body: string
  send_to_sender: boolean
}

export interface AddNotePayload {
  note: string
}

export interface BulkAssignPayload {
  message_ids: string[]
  assigned_to: string
}

export interface CreateOperationalWorkItemPayload {
  entity_id: string
  title: string
  workstream: string
  summary: string
  status?: OperationalWorkStatus
  priority?: OperationalWorkPriority
  owner_id?: string
  assignee_id?: string
  due_date?: string
}

export interface UpdateOperationalWorkItemPayload extends Partial<CreateOperationalWorkItemPayload> {}

export interface UserFilters {
  role?: string
  q?: string
  website_id?: string
  company_id?: string
  unit_id?: string
  is_active?: boolean
  page?: number
  limit?: number
  all_pages?: boolean
}

export interface NotificationFilters {
  unread?: boolean
}

export interface AuditLogFilters {
  minimum_importance?: 'low' | 'medium' | 'high' | 'critical'
  actor_id?: string
  action?: string
  entity?: string
  from?: string
  to?: string
  page?: number
  limit?: number
}

export interface TerminationRequestFilters {
  status?: string
  staff_id?: string
  page?: number
  limit?: number
}

export interface CreateUserPayload {
  name: string
  email: string
  password?: string
  role: User['role']
}

export interface UpdateUserPayload extends Partial<Omit<CreateUserPayload, 'password'>> {
  phone?: string | null
  department?: string | null
  is_active?: boolean
}

export interface CreateWebsitePayload {
  name: string
  domain: string
  company_id?: string
  unit_id?: string
}

export interface UpdateWebsitePayload extends Partial<CreateWebsitePayload> {
  is_active?: boolean
  rotate_key?: boolean
}

export interface CreateCategoryPayload {
  name: string
  default_assignee_id?: string | null
  description?: string
  audience?: Category['audience']
  keywords?: string[]
}

export interface UpdateCategoryPayload extends Partial<CreateCategoryPayload> {
  is_active?: boolean
}


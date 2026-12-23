import React, { useState } from 'react'
import axios from 'axios'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  UserPlus,
  Search,
  RefreshCw,
  ArrowRightLeft,
  Pencil,
  UserRoundX,
  Award,
} from 'lucide-react'
import { api } from '@/services/api'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Avatar } from '@/components/ui/avatar'
import { Dialog } from '@/components/ui/dialog'
import { User, UserRole } from '@/types'
import {
  CreateStaffPayload,
  OrganizationDirectory,
  StaffContactDetails,
  StaffTerminationDecision,
  StaffTransferPayload,
  UpdateStaffPayload,
} from '@/types/api'
import { GROUP_DEPARTMENTS, GROUP_ENTITIES, WORKBOOK_STAFF_DIRECTORY } from '@/services/operationsData'
import {
  ASSIGNABLE_SCOPED_ROLES,
  canAssignScopedRole,
  canManageStaffMember,
  canViewStaffMember,
  hasPermission,
  hasScopedPermission,
} from '@/lib/access'
import { useAuth } from '@/contexts/AuthContext'
import { StaffTerminationRequest } from '@/types/operations'

type StaffAction = 'edit' | 'role' | 'transfer' | 'promote' | 'terminate'
type BackendRole = 'staff' | 'hr' | 'super_admin'

function isBackendRole(role: string): role is BackendRole {
  return role === 'staff' || role === 'hr' || role === 'super_admin'
}

const DEPARTMENT_CANDIDATES = Array.from(new Set([
  ...GROUP_DEPARTMENTS,
  'Human Resources',
  ...WORKBOOK_STAFF_DIRECTORY.map((staff) => staff.department).filter(
    (department): department is string => Boolean(department)
  ),
])).sort()

const normalizeAssignmentLabel = (label: string) => label.trim().replace(/\s+/g, ' ').toLowerCase()

const NON_DEPARTMENT_ALIASES = [
  'Head Office',
  'Guemoni',
  'Training Center',
  'Training Centre',
  'Skills Training Center',
  'Skills Training Centre',
  'West Africa',
  'West Africa/Training Center',
  'West Africa/Training Centre',
]

const CONTACT_FIELDS: { key: keyof StaffContactDetails; label: string }[] = [
  { key: 'personal_email', label: 'Personal email' },
  { key: 'response_email', label: 'Form account email' },
  { key: 'contact_phone', label: 'Form phone' },
  { key: 'address', label: 'Address' },
  { key: 'next_of_kin_name', label: 'Next of kin' },
  { key: 'next_of_kin_address', label: 'Next of kin address' },
  { key: 'next_of_kin_phone', label: 'Next of kin phone' },
  { key: 'qualification', label: 'Qualification' },
  { key: 'employment_status', label: 'Employment status' },
  { key: 'nature_of_employment', label: 'Nature of employment' },
]

const DepartmentField: React.FC<{
  value: string
  onChange: (value: string) => void
  departments: string[]
}> = ({ value, onChange, departments }) => {
  const [custom, setCustom] = useState(false)
  const legacy = value && !departments.includes(value)
  return <div>
    <label className="block text-xs font-semibold text-slate-700">
      Department
      <select value={custom ? '__custom__' : value} onChange={(event) => {
        const isCustom = event.target.value === '__custom__'
        setCustom(isCustom)
        onChange(isCustom ? '' : event.target.value)
      }} className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs">
        <option value="">Not specified</option>
        {legacy && !custom && <option value={value}>Current: {value}</option>}
        {departments.map((item) => <option key={item} value={item}>{item}</option>)}
        <option value="__custom__">Other department...</option>
      </select>
    </label>
    {custom && <label className="mt-2 block text-xs font-semibold text-slate-700">
      Custom department
      <Input value={value} maxLength={120} onChange={(event) => onChange(event.target.value)} />
    </label>}
  </div>
}

function staffErrorMessage(error: unknown, fallback: string): string {
  if (axios.isAxiosError(error)) {
    const message: unknown = error.response?.data?.error?.message
    const fields: unknown = error.response?.data?.error?.fields
    if (typeof message === 'string') {
      if (fields && typeof fields === 'object') {
        const details = Object.entries(fields).filter((entry): entry is [string, string] =>
          typeof entry[1] === 'string'
        ).map(([field, detail]) => `${field}: ${detail}`)
        if (details.length) return `${message}: ${details.join('; ')}`
      }
      return message
    }
  }
  return error instanceof Error ? error.message : fallback
}

const StaffAssignmentFields: React.FC<{
  value: UpdateStaffPayload
  onChange: (value: UpdateStaffPayload) => void
  showAssignment: boolean
  organization?: OrganizationDirectory
  organizationError: boolean
}> = ({ value, onChange, showAssignment, organization, organizationError }) => {
  const company = organization?.companies.find((item) =>
    item.id === value.company_id || item.name.trim().toLowerCase() === value.company_id?.trim().toLowerCase()
  )
  const companies = organization?.companies.filter((item) => item.is_active) ?? []
  const groupedCompanies = company && companies.some((item) => item.id === company.id)
    ? [company, ...companies.filter((item) => item.id !== company.id)]
    : companies
  const units = organization?.units.filter((item) => item.is_active) ?? []
  const locations = organization?.locations.filter((item) => item.is_active) ?? []
  const legacyCompany = value.company_id && !companies.some((item) => item.id === value.company_id)
  const legacyUnit = value.unit_id && !units.some((item) => item.id === value.unit_id)
  const legacyLocation = value.work_location && !locations.some((item) => item.name === value.work_location)
  return (
  <div className="grid gap-3 sm:grid-cols-2">
    {showAssignment && (
      <>
        <label className="text-xs font-semibold text-slate-700">
          Company / subsidiary
          <select value={value.company_id || ''} disabled={!organization} onChange={(event) =>
            onChange({ ...value, company_id: event.target.value, unit_id: '' })
          } className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs">
            <option value="">Not specified</option>
            {legacyCompany && <option value={value.company_id}>Current: {value.company_id}</option>}
            {companies.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        <label className="text-xs font-semibold text-slate-700">
          Unit
          <select value={value.unit_id || ''} disabled={!organization} onChange={(event) =>
            onChange({ ...value, company_id: units.find((item) => item.id === event.target.value)?.company_id || company?.id || value.company_id, unit_id: event.target.value })
          } className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs">
            <option value="">Not specified</option>
            {legacyUnit && <option value={value.unit_id}>Current: {value.unit_id}</option>}
            {groupedCompanies.map((item) => {
              const companyUnits = units.filter((unit) => unit.company_id === item.id)
              return companyUnits.length > 0 && <optgroup key={item.id} label={item.id === company?.id ? `${item.name} (selected company)` : item.name}>
                {companyUnits.map((unit) => <option key={unit.id} value={unit.id}>{unit.name}</option>)}
              </optgroup>
            })}
          </select>
        </label>
        {organizationError && <p role="alert" className="text-xs text-red-700 sm:col-span-2">
          Unable to load companies, units and work locations. Existing assignments will be retained.
        </p>}
        <label className="text-xs font-semibold text-slate-700">
          Work location
          <select value={value.work_location || ''} disabled={!organization} onChange={(event) =>
            onChange({ ...value, work_location: event.target.value })
          } className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs">
            <option value="">Not specified</option>
            {legacyLocation && <option value={value.work_location}>Current: {value.work_location}</option>}
            {locations.map((item) => <option key={item.id} value={item.name}>{item.name}</option>)}
          </select>
        </label>
      </>
    )}
    <label className="text-xs font-semibold text-slate-700">
      Date of birth
      <Input type="date" value={value.date_of_birth || ''} onChange={(event) => onChange({ ...value, date_of_birth: event.target.value })} />
    </label>
    <label className="text-xs font-semibold text-slate-700">
      Hire date
      <Input type="date" value={value.hire_date || ''} onChange={(event) => onChange({ ...value, hire_date: event.target.value })} />
    </label>
  </div>
  )
}

export const StaffManagementPage: React.FC = () => {
  const { currentUser, isBackendMode } = useAuth()
  const canManageStaff = hasPermission(currentUser, 'manage_staff')
  const canManageLocations = currentUser.role === 'hr' || currentUser.role === 'super_admin'
  const canViewMonitoring = hasPermission(currentUser, 'view_monitoring')
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  const [departmentFilter, setDepartmentFilter] = useState('all')
  const [isAddModalOpen, setIsAddModalOpen] = useState(false)
  const [isLocationModalOpen, setIsLocationModalOpen] = useState(false)
  const [locationName, setLocationName] = useState('')
  const [detailStaffId, setDetailStaffId] = useState<string | null>(null)
  const [contactEdit, setContactEdit] = useState<StaffContactDetails | null>(null)
  const [staffAction, setStaffAction] = useState<{ staff: User; action: StaffAction } | null>(null)
  const [actionNotice, setActionNotice] = useState('')
  const [actionError, setActionError] = useState('')
  const [editValues, setEditValues] = useState<UpdateStaffPayload>({})
  const [selectedAccessRole, setSelectedAccessRole] = useState<BackendRole>('staff')
  const [additionalDuties, setAdditionalDuties] = useState('')
  const [transferValues, setTransferValues] = useState({
    company_id: '',
    unit_id: '',
    work_location: '',
    department: '',
    job_title: '',
    effective_date: '',
    reason: '',
  })
  const [promotionValues, setPromotionValues] = useState({
    new_job_title: '',
    effective_date: '',
    reason: '',
  })
  const [terminationReason, setTerminationReason] = useState('')

  // New staff form state
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [department, setDepartment] = useState('')
  const [jobTitle, setJobTitle] = useState('')
  const [newDetails, setNewDetails] = useState<UpdateStaffPayload>({})
  const [newDuties, setNewDuties] = useState('')
  const [selectedCategories, setSelectedCategories] = useState<string[]>([])
  const [categoriesChanged, setCategoriesChanged] = useState(false)

  const { data: staffList, isLoading, error: staffError } = useQuery({
    queryKey: ['staff', { search, departmentFilter, userId: currentUser.id, role: currentUser.role }],
    queryFn: () =>
      api.staff.list({
        q: search,
        department: departmentFilter === 'all' ? undefined : departmentFilter,
        include_admins: isBackendMode && currentUser.role === 'super_admin' ? true : undefined,
        all_pages: isBackendMode ? true : undefined,
      }),
  })

  const { data: categories, error: categoriesError } = useQuery({
    queryKey: ['categories'],
    queryFn: () => api.categories.list(),
  })
  const { data: organization, error: organizationError } = useQuery({
    queryKey: ['organization', currentUser.id],
    queryFn: () => api.organization.list(),
    enabled: canManageStaff,
  })
  const { data: departmentStaff, error: departmentStaffError } = useQuery({
    queryKey: ['staff-departments', currentUser.id, currentUser.role],
    queryFn: () => api.staff.list({
      all_pages: true,
      include_admins: currentUser.role === 'super_admin' ? true : undefined,
    }),
    enabled: isBackendMode && canManageStaff,
  })
  const createLocationMutation = useMutation({
    mutationFn: (name: string) => api.organization.createLocation(name),
    onSuccess: (location) => {
      queryClient.setQueryData<OrganizationDirectory>(['organization', currentUser.id], (previous) =>
        previous ? { ...previous, locations: [...previous.locations.filter((item) => item.id !== location.id), location].sort((a, b) => a.name.localeCompare(b.name)) } : previous
      )
      queryClient.invalidateQueries({ queryKey: ['organization', currentUser.id] })
      setLocationName('')
    },
  })
  const nonDepartmentLabels = new Set([
    ...NON_DEPARTMENT_ALIASES,
    ...GROUP_ENTITIES.flatMap((entity) => [entity.name, ...(entity.locations ?? [])]),
    ...(organization?.companies.map((company) => company.name) ?? []),
    ...(organization?.units.map((unit) => unit.name) ?? []),
    ...(organization?.locations.map((location) => location.name) ?? []),
  ].map(normalizeAssignmentLabel))
  const staffDepartments = Array.from(new Set([
    ...DEPARTMENT_CANDIDATES,
    ...(departmentStaff ?? []).map((staff) => staff.department).filter((value): value is string => Boolean(value?.trim())),
  ])).filter((name) => !nonDepartmentLabels.has(normalizeAssignmentLabel(name))).sort()

  const { data: monitoringStaff } = useQuery({
    queryKey: ['monitoring', 'staff'],
    queryFn: () => api.monitoring.getStaffList(),
    enabled: canViewMonitoring,
  })

  const { data: terminationRequests } = useQuery({
    queryKey: ['staff-termination-requests', currentUser.id],
    queryFn: () => api.staff.listTerminationRequests(currentUser),
    enabled: isBackendMode
      ? currentUser.role === 'hr' || currentUser.role === 'super_admin'
      : true,
  })

  const searchText = search.trim().toLowerCase()
  const directoryStaff = (staffList ?? []).filter((staff) => {
    if (!canViewStaffMember(currentUser, staff)) return false
    const matchesDepartment =
      departmentFilter === 'all' || staff.department === departmentFilter
    const matchesSearch =
      !searchText ||
      [staff.name, staff.job_title, staff.department, staff.work_location, staff.email]
        .some((value) => value?.toLowerCase().includes(searchText))

    return matchesDepartment && matchesSearch
  })
  const detailStaff = directoryStaff.find((staff) => staff.id === detailStaffId)
  const { data: contactDetails, error: contactDetailsError, isLoading: contactDetailsLoading } = useQuery({
    queryKey: ['staff-contact-details', currentUser.id, detailStaff?.id],
    queryFn: () => api.staff.getContactDetails(detailStaff!.id),
    enabled: isBackendMode && Boolean(detailStaff),
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
  })
  const canEditDirectoryStaff = (staff: User) =>
    (!isBackendMode || staff.role === 'staff' || (isBackendRole(staff.role) && currentUser.role === 'super_admin')) &&
    canManageStaffMember(currentUser, staff)
  const canManageAnyVisibleStaff = directoryStaff.some((staff) =>
    canEditDirectoryStaff(staff)
  )

  // Create staff mutation
  const createMutation = useMutation({
    mutationFn: (payload: CreateStaffPayload) => api.staff.create(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['staff'] })
      setIsAddModalOpen(false)
      setName('')
      setEmail('')
      setPhone('')
      setDepartment('')
      setSelectedCategories([])
      setJobTitle('')
      setNewDetails({})
      setNewDuties('')
      setActionNotice(isBackendMode
        ? 'Staff account created. The password-setup invitation is queued for delivery.'
        : 'Staff account created.')
    },
  })

  const refreshStaff = () => {
    queryClient.invalidateQueries({ queryKey: ['staff'] })
    queryClient.invalidateQueries({ queryKey: ['staff-departments'] })
    queryClient.invalidateQueries({ queryKey: ['monitoring'] })
    queryClient.invalidateQueries({ queryKey: ['staff-termination-requests'] })
  }

  const updateStaffMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateStaffPayload }) =>
      api.staff.update(id, payload, currentUser),
    onSuccess: () => {
      refreshStaff()
      setStaffAction(null)
      setActionNotice('Staff profile updated.')
      setActionError('')
    },
    onError: (error) => setActionError(staffErrorMessage(error, 'Unable to update staff profile.')),
  })
  const updateContactMutation = useMutation({
    mutationFn: ({ id, details }: { id: string; details: StaffContactDetails }) => api.staff.updateContactDetails(id, details),
    onSuccess: (_result, { id }) => {
      queryClient.invalidateQueries({ queryKey: ['staff-contact-details', currentUser.id, id] })
      setContactEdit(null)
    },
  })
  const changeRoleMutation = useMutation({
    mutationFn: ({ id, role, expectedRole }: { id: string; role: BackendRole; expectedRole: BackendRole }) =>
      api.users.changeRole(id, role, expectedRole),
    onSuccess: () => {
      refreshStaff()
      queryClient.invalidateQueries({ queryKey: ['users'] })
      setStaffAction(null)
      setActionError('')
      setActionNotice('Access role updated.')
    },
    onError: (error) => setActionError(staffErrorMessage(error, 'Unable to change access role.')),
  })

  const statusMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      api.staff.update(id, { is_active: isActive }, currentUser),
    onSuccess: (_staff, { isActive }) => {
      refreshStaff()
      setDetailStaffId(null)
      setActionError('')
      setActionNotice(isActive ? 'Staff access activated.' : 'Staff access deactivated.')
    },
    onError: (error) => {
      setDetailStaffId(null)
      setActionError(staffErrorMessage(error, 'Unable to change staff status.'))
    },
  })

  const setStaffStatusMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      api.staff.update(id, { is_active: isActive }, currentUser),
    onSuccess: (staff) => {
      refreshStaff()
      setActionNotice(`${staff.name} ${staff.is_active ? 'activated' : 'deactivated'}.`)
      setActionError('')
    },
    onError: (error) => setActionError(error instanceof Error ? error.message : 'Unable to update staff status.'),
  })

  const transferStaffMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: StaffTransferPayload }) =>
      api.staff.transfer(id, payload, currentUser),
    onSuccess: ({ staff, email_status }) => {
      refreshStaff()
      setStaffAction(null)
      setActionNotice(email_status === 'queued'
        ? `${staff.name} transferred. The transfer notice is queued for email delivery.`
        : `${staff.name} transferred. The transfer letter email is simulated in this demo.`)
      setActionError('')
    },
    onError: (error) => setActionError(error instanceof Error ? error.message : 'Unable to transfer staff.'),
  })

  const promoteStaffMutation = useMutation({
    mutationFn: ({ id, payload }: {
      id: string
      payload: { new_job_title: string; effective_date: string; reason: string }
    }) => api.staff.promote(id, payload, currentUser),
    onSuccess: (staff) => {
      refreshStaff()
      setStaffAction(null)
      setActionNotice(isBackendMode
        ? `${staff.name}'s promotion was recorded. The notice is queued for email delivery.`
        : `${staff.name}'s promotion was recorded.`)
      setActionError('')
    },
    onError: (error) => setActionError(error instanceof Error ? error.message : 'Unable to record promotion.'),
  })

  const requestTerminationMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      api.staff.requestTermination(id, reason, currentUser),
    onSuccess: () => {
      refreshStaff()
      setStaffAction(null)
      setActionNotice('Termination request submitted for HR review. Staff access remains active until final approval.')
      setActionError('')
    },
    onError: (error) => setActionError(error instanceof Error ? error.message : 'Unable to submit termination request.'),
  })

  const decideTerminationMutation = useMutation({
    mutationFn: ({ id, decision }: { id: string; decision: StaffTerminationDecision }) =>
      api.staff.decideTermination(id, decision, currentUser),
    onSuccess: (request) => {
      refreshStaff()
      setActionNotice(
        request.status === 'approved'
          ? (isBackendMode
            ? 'Termination approved. Staff access has been deactivated.'
            : 'Termination approved. Staff access has been deactivated; letter email is simulated in this demo.')
          : request.status === 'pending_executive'
            ? 'HR review completed. Executive approval is now required.'
            : 'Termination request was declined.'
      )
      setActionError('')
    },
    onError: (error) => setActionError(error instanceof Error ? error.message : 'Unable to review termination request.'),
  })

  const openStaffAction = async (action: StaffAction, staff: User) => {
    const today = new Date().toISOString().slice(0, 10)
    setActionNotice('')
    setActionError('')
    setStaffAction({ action, staff })
    if (isBackendRole(staff.role)) setSelectedAccessRole(staff.role)
    setDetailStaffId(null)
    setEditValues({
      name: staff.name,
      email: staff.email,
      phone: staff.phone,
      department: staff.department,
      job_title: staff.job_title,
      ...(isBackendMode ? {
        company_id: staff.company_id || '',
        unit_id: staff.unit_id || '',
        work_location: staff.work_location || '',
      } : {}),
      role: staff.role,
      category_ids: staff.categories ?? [],
      ...(currentUser.role === 'hr' || currentUser.role === 'super_admin'
        ? { date_of_birth: detail.date_of_birth, hire_date: detail.hire_date }
        : {}),
    })
    setAdditionalDuties((staff.additional_roles ?? []).join('\n'))
    setCategoriesChanged(false)
    setTransferValues({
      company_id: staff.company_id || '',
      unit_id: staff.unit_id || staff.company_id || '',
      work_location: staff.work_location || '',
      department: staff.department || '',
      job_title: staff.job_title || '',
      effective_date: today,
      reason: '',
    })
    setPromotionValues({
      new_job_title: '',
      effective_date: today,
      reason: '',
    })
    setTerminationReason('')
  }

  const reviewableTermination = (request: StaffTerminationRequest) => {
    if (
      request.requested_by === currentUser.id ||
      request.approvals.some((approval) => approval.user_id === currentUser.id)
    ) return false
    const hrReviewer = currentUser.role === 'hr' || currentUser.role === 'super_admin'
    const executiveReviewer =
      currentUser.role === 'super_admin' ||
      currentUser.role === 'group_head' ||
      currentUser.role === 'company_manager' ||
      currentUser.role === 'subsidiary_head'
    const scopeMatches = hasScopedPermission(
      currentUser,
      'view_staff',
      request.company_id,
      request.unit_id,
      request.work_location
    )
    return request.status === 'pending_hr'
      ? hrReviewer
      : request.status === 'pending_executive' && (executiveReviewer && scopeMatches)
  }

  const handleStaffActionSubmit = (event: React.FormEvent) => {
    event.preventDefault()
    if (!staffAction) return
    const { staff, action } = staffAction

    if (action === 'edit') {
      const { role, ...profile } = editValues
      if (isBackendMode && !categoriesChanged) delete profile.category_ids
      updateStaffMutation.mutate({
        id: staff.id,
        payload: {
          ...profile,
          additional_roles: additionalDuties.split('\n').map((item) => item.trim()).filter(Boolean),
          ...(role !== staff.role ? { role } : {}),
        },
      })
    } else if (action === 'role') {
      if (!isBackendRole(staff.role) || selectedAccessRole === staff.role) return
      if (window.confirm(`Change ${staff.name}'s access role from ${staff.role.replaceAll('_', ' ')} to ${selectedAccessRole.replaceAll('_', ' ')}?`)) {
        changeRoleMutation.mutate({ id: staff.id, role: selectedAccessRole, expectedRole: staff.role })
      }
    } else if (action === 'transfer') {
      if (isBackendMode) {
        const company = organization?.companies.find((item) => item.id === transferValues.company_id && item.is_active)
        const unit = organization?.units.find((item) => item.id === transferValues.unit_id
          && item.is_active && item.company_id === company?.id)
        const location = organization?.locations.find((item) => item.name === transferValues.work_location && item.is_active)
        if (!company || !unit || !location) {
          setActionError('Choose an active company, its unit, and a work location.')
          return
        }
        transferStaffMutation.mutate({
          id: staff.id,
          payload: {
            ...transferValues,
            expected_assignment: {
              company_id: staff.company_id ?? null,
              unit_id: staff.unit_id ?? null,
              work_location: staff.work_location ?? null,
            },
          },
        })
        return
      }
      const destination = GROUP_ENTITIES.find((entity) =>
        entity.id === transferValues.unit_id &&
        entity.status === 'active' &&
        entity.type !== 'holding'
      )
      if (!destination) {
        setActionError('Choose an active destination company or operating unit.')
        return
      }
      const companyId = destination.type === 'operating_unit'
        ? destination.parentId
        : destination.id
      if (!companyId) {
        setActionError('The selected operating unit has no parent company.')
        return
      }
      transferStaffMutation.mutate({
        id: staff.id,
        payload: { ...transferValues, company_id: companyId },
      })
    } else if (action === 'promote') {
      promoteStaffMutation.mutate({ id: staff.id, payload: promotionValues })
    } else {
      requestTerminationMutation.mutate({ id: staff.id, reason: terminationReason })
    }
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!name || !email) return
    createMutation.mutate({
      name,
      email,
      phone,
      department,
      category_ids: selectedCategories,
      job_title: jobTitle,
      company_id: newDetails.company_id,
      unit_id: newDetails.unit_id,
      work_location: newDetails.work_location,
      date_of_birth: newDetails.date_of_birth,
      hire_date: newDetails.hire_date,
      additional_roles: newDuties.split('\n').map((item) => item.trim()).filter(Boolean),
    })
  }

  const toggleCategoryCheck = (id: string) => {
    setSelectedCategories((prev) =>
      prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id]
    )
  }

  if (!hasPermission(currentUser, 'view_staff')) {
    return (
      <Card className="p-8 text-center">
        <h2 className="text-lg font-bold text-slate-900">Staff management access</h2>
        <p className="mt-2 text-sm text-slate-500">
          Staff records are limited to HR, group leadership, and assigned company or branch managers.
        </p>
      </Card>
    )
  }

  return (
    <div className="space-y-6">
      {/* Page Title */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold text-slate-900 tracking-tight">
            Staff & Responder Directory
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Manage responders, topic routing assignments, and track active team workload.
          </p>
        </div>

        {actionNotice && (
          <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800">
            {actionNotice}
          </div>
        )}
        {actionError && !staffAction && (
          <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
            {actionError}
          </div>
        )}

        {canManageStaff && <div className="flex flex-wrap gap-2">
          {canManageLocations && <Button variant="outline" onClick={() => {
            createLocationMutation.reset()
            setIsLocationModalOpen(true)
          }}>Manage work locations</Button>}
          <Button onClick={() => setIsAddModalOpen(true)} className="flex items-center gap-2 rounded-xl text-xs font-bold">
            <UserPlus className="h-4 w-4" /><span>Register New Staff</span>
          </Button>
        </div>}
      </div>

      {/* Filter and Search Bar */}
      <div className="p-4 rounded-3xl bg-white border border-slate-200/80 shadow-soft flex flex-col sm:flex-row items-center gap-3">
        <div className="relative flex-1 w-full">
          <Search className="absolute left-3.5 top-2.5 h-4 w-4 text-slate-400" />
          <Input
            placeholder="Search staff by name, job description, work location, or email..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-10 text-xs h-10 rounded-2xl bg-slate-50"
          />
        </div>

        <div className="w-full sm:w-60">
          <select
            value={departmentFilter}
            onChange={(e) => setDepartmentFilter(e.target.value)}
            className="w-full h-10 rounded-2xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 focus:outline-none focus:border-emerald-500"
          >
            <option value="all">All Departments</option>
            {staffDepartments.map((name) => (
              <option key={name} value={name}>{name}</option>
            ))}
          </select>
        </div>
      </div>

      {terminationRequests && terminationRequests.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Termination approvals</CardTitle>
            <CardDescription className="text-xs">
              {isBackendMode
                ? 'Approved terminations deactivate staff access immediately.'
                : 'Access is disabled only after the final executive approval.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {terminationRequests.map((request) => (
              <div key={request.id} className="flex flex-col gap-3 rounded-xl border border-slate-200 p-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-xs font-bold text-slate-900">{request.staff_name}</p>
                  <p className="mt-1 text-[11px] text-slate-600">{request.reason}</p>
                  <p className="mt-1 text-[10px] text-slate-400">
                    Requested by {request.requester_name} · {request.status.replace('_', ' ')}
                  </p>
                </div>
                {reviewableTermination(request) && (
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      onClick={() => decideTerminationMutation.mutate({
                        id: request.id,
                        decision: { decision: 'approved' },
                      })}
                      disabled={decideTerminationMutation.isPending}
                    >
                      Approve {request.status === 'pending_hr' ? 'HR review' : 'termination'}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => decideTerminationMutation.mutate({
                        id: request.id,
                        decision: { decision: 'rejected' },
                      })}
                      disabled={decideTerminationMutation.isPending}
                    >
                      Decline
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Staff Table */}
      <div className="rounded-3xl bg-white border border-slate-200/80 shadow-soft overflow-hidden">
        {isLoading ? (
          <div className="py-16 flex items-center justify-center">
            <RefreshCw className="h-6 w-6 text-emerald-600 animate-spin" />
          </div>
        ) : staffError ? (
          <p role="alert" className="p-6 text-sm text-red-700">Unable to load staff records.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/80 border-b border-slate-100 text-slate-400 uppercase tracking-wider font-bold text-[10px]">
                <tr>
                  <th className="py-3 px-5">Staff Member</th>
                  <th className="py-3 px-5">Job Description & Department</th>
                  <th className="py-3 px-5">Work Location</th>
                  <th className="py-3 px-5">Topics Handled</th>
                  {canViewMonitoring && <th className="py-3 px-5">Open Workload</th>}
                  <th className="py-3 px-5">Status</th>
                  {canManageAnyVisibleStaff && <th className="py-3 px-5 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {directoryStaff.map((staff) => {
                  const perf = monitoringStaff?.find((p) => p.staff_id === staff.id)
                  const openCount = perf?.open_count || 0
                  const canManageThisStaff = canEditDirectoryStaff(staff)

                  return (
                    <tr key={staff.id} className="hover:bg-slate-50/60 transition-colors">
                      {/* Name & Contact */}
                      <td className="py-4 px-5">
                        <div className="flex items-center gap-3">
                          <Avatar src={staff.avatar} fallback={staff.name} size="md" />
                          <div>
                            <button type="button" onClick={() => setDetailStaffId(staff.id)}
                              className="block text-left font-bold text-emerald-700 hover:underline">
                              {staff.name}
                            </button>
                            <span className="text-[11px] text-slate-400 block">{staff.email}</span>
                            {staff.phone && (
                              <span className="text-[10px] text-slate-400 block">{staff.phone}</span>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Department */}
                      <td className="py-4 px-5">
                        <span className="font-semibold text-slate-700 block">
                          {staff.job_title || 'Job description not provided'}
                        </span>
                        {staff.additional_roles?.map((additionalRole) => (
                          <span key={additionalRole} className="block text-[10px] font-medium text-emerald-700">
                            Additional duty: {additionalRole}
                          </span>
                        ))}
                        <span className="text-[10px] text-slate-500 block">
                          {staff.department || 'Operations'}
                        </span>
                        <span className="text-[9px] font-bold uppercase text-slate-400">
                          Access role: {staff.role.replace('_', ' ')}
                        </span>
                      </td>

                      <td className="py-4 px-5 whitespace-nowrap text-slate-600">
                        {staff.work_location || 'Location not provided'}
                      </td>

                      {/* Categories Handled */}
                      <td className="py-4 px-5">
                        <div className="flex flex-wrap gap-1 max-w-xs">
                          {staff.categories?.map((catId) => {
                            const c = categories?.find((cat) => cat.id === catId)
                            return (
                              <span
                                key={catId}
                                className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200"
                              >
                                {c?.name || catId}
                              </span>
                            )
                          })}
                        </div>
                      </td>

                      {/* Open Workload */}
                      {canViewMonitoring && <td className="py-4 px-5">
                        <div className="space-y-1 w-32">
                          <div className="flex justify-between text-[11px] font-bold">
                            <span className="text-slate-700">{openCount} active</span>
                            <span className="text-slate-400">
                              {perf?.resolved_count || 0} done
                            </span>
                          </div>
                          <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className="h-full bg-emerald-500 rounded-full transition-all"
                              style={{ width: `${Math.min(100, (openCount / 10) * 100)}%` }}
                            />
                          </div>
                        </div>
                      </td>}

                      {/* Status */}
                      <td className="py-4 px-5 whitespace-nowrap">
                        {staff.is_active ? (
                          <Badge variant="success" className="text-[10px] font-bold">
                            Active
                          </Badge>
                        ) : (
                          <Badge variant="secondary" className="text-[10px] font-bold text-slate-500">
                            Deactivated
                          </Badge>
                        )}
                      </td>

                      {/* Actions */}
                      {canManageAnyVisibleStaff && <td className="py-4 px-5 text-right whitespace-nowrap">
                        {canManageThisStaff && <div className="flex flex-wrap justify-end gap-1">
                          <Button variant="outline" size="sm" onClick={() => openStaffAction('edit', staff)} className="h-8 gap-1 text-[10px]">
                            <Pencil className="h-3 w-3" /> Edit
                          </Button>
                          {staff.is_active && (!isBackendMode || staff.role === 'staff' || currentUser.role === 'super_admin') && (
                            <>
                              <Button variant="outline" size="sm" onClick={() => openStaffAction('transfer', staff)} className="h-8 gap-1 text-[10px]">
                                <ArrowRightLeft className="h-3 w-3" /> Transfer
                              </Button>
                              {isBackendMode && (currentUser.role === 'hr' || currentUser.role === 'super_admin') && (
                                <>
                                  <Button variant="outline" size="sm" onClick={() => openStaffAction('promote', staff)} className="h-8 gap-1 text-[10px]">
                                    <Award className="h-3 w-3" /> Promote
                                  </Button>
                                  {staff.role !== 'super_admin' && (
                                    <Button variant="outline" size="sm" onClick={() => openStaffAction('terminate', staff)} className="h-8 gap-1 text-[10px]">
                                      <UserRoundX className="h-3 w-3" /> Terminate
                                    </Button>
                                  )}
                                </>
                              )}
                            </>
                          )}
                          {staff.is_active && !isBackendMode && (
                            <>
                              <Button variant="outline" size="sm" onClick={() => openStaffAction('promote', staff)} className="h-8 gap-1 text-[10px]">
                                <Award className="h-3 w-3" /> Promote
                              </Button>
                              {staff.role !== 'super_admin' && (
                                <Button variant="outline" size="sm" onClick={() => openStaffAction('terminate', staff)} className="h-8 gap-1 text-[10px]">
                                  <UserRoundX className="h-3 w-3" /> Terminate
                                </Button>
                              )}
                            </>
                          )}
                        </div>}
                      </td>}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Dialog open={isLocationModalOpen} onClose={() => setIsLocationModalOpen(false)} title="Manage work locations">
        <form className="space-y-4" onSubmit={(event) => {
          event.preventDefault()
          createLocationMutation.mutate(locationName)
        }}>
          <label className="block text-xs font-semibold text-slate-700">
            New work location
            <Input value={locationName} onChange={(event) => setLocationName(event.target.value)} maxLength={200} required />
          </label>
          {createLocationMutation.error && <p role="alert" className="text-xs text-red-700">
            {staffErrorMessage(createLocationMutation.error, 'Unable to create the work location.')}
          </p>}
          {organizationError && <p role="alert" className="text-xs text-red-700">Unable to load work locations.</p>}
          <Button type="submit" disabled={createLocationMutation.isPending || !locationName.trim()}>
            {createLocationMutation.isPending ? 'Adding...' : 'Add work location'}
          </Button>
          {organization && <ul className="space-y-1 text-sm text-slate-700">
            {organization.locations.filter((location) => location.is_active).map((location) =>
              <li key={location.id}>{location.name}</li>
            )}
          </ul>}
        </form>
      </Dialog>

      <Dialog
        open={Boolean(detailStaff)}
        onClose={() => { setDetailStaffId(null); setContactEdit(null) }}
        title="Staff details"
        description={detailStaff?.name}
        maxWidth="lg"
      >
        {detailStaff && (
          <div className="space-y-4 text-sm">
            <dl className="grid gap-3 sm:grid-cols-2">
              {[
                ['Email', detailStaff.email],
                ['Phone', detailStaff.phone || 'Not provided'],
                ['Job title', detailStaff.job_title || 'Not provided'],
                ['Department', detailStaff.department || 'Not provided'],
                ['Company', organization?.companies.find((entity) => entity.id === detailStaff.company_id)?.name || GROUP_ENTITIES.find((entity) => entity.id === detailStaff.company_id)?.name || detailStaff.company_id || 'Not provided'],
                ['Unit', organization?.units.find((entity) => entity.id === detailStaff.unit_id)?.name || GROUP_ENTITIES.find((entity) => entity.id === detailStaff.unit_id)?.name || detailStaff.unit_id || 'Not provided'],
                ['Location', detailStaff.work_location || 'Not provided'],
                ['Access role', detailStaff.role.replaceAll('_', ' ')],
                ['Status', detailStaff.is_active ? 'Active' : 'Deactivated'],
                ['Additional duties', detailStaff.additional_roles?.join(', ') || 'None'],
                ['Topics handled', detailStaff.categories?.map((id) => categories?.find((category) => category.id === id)?.name || id).join(', ') || 'None'],
                ...((currentUser.role === 'hr' || currentUser.role === 'super_admin') ? [
                  ['Date of birth', detailStaff.date_of_birth || 'Not provided'],
                  ['Hire date', detailStaff.hire_date || 'Not provided'],
                ] : []),
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-xs font-semibold text-slate-500">{label}</dt>
                  <dd className="mt-1 text-slate-900">{value}</dd>
                </div>
              ))}
            </dl>
            {isBackendMode && (
              <div className="border-t border-slate-100 pt-4">
                <h3 className="mb-3 text-xs font-bold text-slate-700">Contact and employment details</h3>
                {contactDetailsLoading && <p className="text-xs text-slate-500">Loading contact details...</p>}
                {contactDetailsError && <p role="alert" className="text-xs text-red-700">Unable to load contact details.</p>}
                {!contactDetailsLoading && !contactDetailsError && !contactDetails && (
                  <p className="text-xs text-slate-500">No contact details provided.</p>
                )}
                {contactEdit ? (
                  <form className="space-y-3" onSubmit={(event) => {
                    event.preventDefault()
                    const changes: StaffContactDetails = {}
                    for (const { key } of CONTACT_FIELDS) {
                      if ((contactEdit[key] ?? '') !== (contactDetails?.[key] ?? '')) changes[key] = contactEdit[key] ?? null
                    }
                    if (Object.keys(changes).length) updateContactMutation.mutate({ id: detailStaff.id, details: changes })
                    else setContactEdit(null)
                  }}>
                    <div className="grid gap-3 sm:grid-cols-2">
                      {CONTACT_FIELDS.map(({ key, label }) => <label key={key} className="text-xs font-semibold text-slate-700">
                        {label}
                        <Input value={contactEdit[key] ?? ''} onChange={(event) => setContactEdit((previous) =>
                          previous ? { ...previous, [key]: event.target.value } : previous
                        )} />
                      </label>)}
                    </div>
                    {updateContactMutation.error && <p role="alert" className="text-xs text-red-700">
                      {staffErrorMessage(updateContactMutation.error, 'Unable to update contact details.')}
                    </p>}
                    <div className="flex gap-2">
                      <Button type="submit" disabled={updateContactMutation.isPending}>Save contact details</Button>
                      <Button type="button" variant="outline" onClick={() => setContactEdit(null)}>Cancel</Button>
                    </div>
                  </form>
                ) : contactDetails && (
                  <dl className="grid gap-3 sm:grid-cols-2">
                    {CONTACT_FIELDS.map(({ key, label }) => (
                      <div key={key}>
                        <dt className="text-xs font-semibold text-slate-500">{label}</dt>
                        <dd className="mt-1 whitespace-pre-wrap break-words text-slate-900">{contactDetails[key] || 'Not provided'}</dd>
                      </div>
                    ))}
                  </dl>
                )}
                {!contactEdit && !contactDetailsLoading && !contactDetailsError && canEditDirectoryStaff(detailStaff) &&
                  <Button type="button" variant="outline" className="mt-3" onClick={() => {
                    updateContactMutation.reset()
                    setContactEdit({ ...(contactDetails ?? {}) })
                  }}>Edit contact details</Button>}
              </div>
            )}
            {canEditDirectoryStaff(detailStaff) ? (
              <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-4">
                <Button type="button" onClick={() => openStaffAction('edit', detailStaff)}>Update information</Button>
                {isBackendMode && currentUser.role === 'super_admin' && isBackendRole(detailStaff.role) &&
                  <Button type="button" variant="outline" onClick={() => openStaffAction('role', detailStaff)}>Change access role</Button>}
                {isBackendMode && detailStaff.role === 'staff' && (
                  <Button type="button" variant="outline" disabled={statusMutation.isPending} onClick={() => {
                    const isActive = !detailStaff.is_active
                    if (window.confirm(`${isActive ? 'Activate' : 'Deactivate'} this staff account?`)) {
                      statusMutation.mutate({ id: detailStaff.id, isActive })
                    }
                  }}>{detailStaff.is_active ? 'Deactivate access' : 'Activate access'}</Button>
                )}
                {detailStaff.is_active && (!isBackendMode || detailStaff.role === 'staff' || currentUser.role === 'super_admin') && (
                  <>
                    <Button type="button" variant="outline" onClick={() => openStaffAction('transfer', detailStaff)}>Transfer</Button>
                    {isBackendMode && (currentUser.role === 'hr' || currentUser.role === 'super_admin') && (
                      <>
                        <Button type="button" variant="outline" onClick={() => openStaffAction('promote', detailStaff)}>Promote</Button>
                        {detailStaff.role !== 'super_admin' && (
                          <Button type="button" variant="outline" onClick={() => openStaffAction('terminate', detailStaff)}>Terminate</Button>
                        )}
                      </>
                    )}
                  </>
                )}
                {detailStaff.is_active && !isBackendMode && (
                  <>
                    <Button type="button" variant="outline" onClick={() => openStaffAction('promote', detailStaff)}>Promote</Button>
                    {detailStaff.role !== 'super_admin' && (
                      <Button type="button" variant="outline" onClick={() => openStaffAction('terminate', detailStaff)}>Request termination</Button>
                    )}
                  </>
                )}
              </div>
            ) : (
              <p className="text-xs text-slate-500">
                {isBackendMode && detailStaff.role === 'hr'
                  ? 'Admin accounts are read-only in the staff directory.'
                  : 'You can view this profile but cannot update it.'}
              </p>
            )}
          </div>
        )}
      </Dialog>

      {/* Add Staff Modal Dialog */}
      <Dialog
        open={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        title="Register New Staff Responder"
        description="Add a new employee and configure the inquiry topics they handle."
        maxWidth="lg"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block text-xs font-semibold text-slate-700">
                Full Name *
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </label>
            <label className="block text-xs font-semibold text-slate-700">
                Corporate Email *
              <Input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </label>
          </div>

          <label className="block text-xs font-semibold text-slate-700">
            Job Title / Description
            <Input value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Phone Number
              </label>
              <Input
                placeholder="+1 (555) 789-0123"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>
            <DepartmentField value={department} onChange={setDepartment} departments={staffDepartments} />
          </div>
          {departmentStaffError && <p role="alert" className="text-xs text-red-700">Unable to load all existing departments; you can enter another department manually.</p>}

          <StaffAssignmentFields value={newDetails} onChange={setNewDetails} showAssignment organization={organization} organizationError={Boolean(organizationError)} />
          <label className="block text-xs font-semibold text-slate-700">
            Additional duties (one per line)
            <textarea value={newDuties} onChange={(event) => setNewDuties(event.target.value)}
              className="mt-1 min-h-20 w-full rounded-xl border border-slate-200 p-3 text-xs" />
            <span className="mt-1 block font-normal text-slate-500">These labels do not change system permissions.</span>
          </label>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-2">
              Topics / Categories Handled
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {categoriesError && <p role="alert" className="text-xs text-red-700">Unable to load topics. Retry before assigning topics.</p>}
              {categories?.map((c) => (
                <label
                  key={c.id}
                  className="flex items-center gap-2.5 p-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-white cursor-pointer text-xs font-medium text-slate-800"
                >
                  <input
                    type="checkbox"
                    checked={selectedCategories.includes(c.id)}
                    onChange={() => toggleCategoryCheck(c.id)}
                    className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                  />
                  <span>{c.name}</span>
                </label>
              ))}
            </div>
          </div>

          {createMutation.isError && <p role="alert" className="text-xs text-red-700">
            {staffErrorMessage(createMutation.error, 'Unable to create staff account.')}
          </p>}
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <Button type="button" variant="ghost" onClick={() => setIsAddModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={createMutation.isPending}>
              {createMutation.isPending ? 'Registering...' : 'Create Staff Account'}
            </Button>
          </div>
        </form>
      </Dialog>

      <Dialog
        open={Boolean(staffAction)}
        onClose={() => setStaffAction(null)}
        title={
          staffAction?.action === 'edit' ? 'Edit staff profile'
            : staffAction?.action === 'role' ? 'Change access role'
            : staffAction?.action === 'transfer' ? 'Transfer staff'
              : staffAction?.action === 'promote' ? 'Record promotion'
                : 'Request termination'
        }
        description={staffAction?.staff.name}
        maxWidth="lg"
      >
        {staffAction && (
          <form onSubmit={handleStaffActionSubmit} className="space-y-4">
            {staffAction.action === 'edit' && (
              <>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="text-xs font-semibold text-slate-700">
                    Full name
                    <Input required value={editValues.name || ''} onChange={(event) =>
                      setEditValues((value) => ({ ...value, name: event.target.value }))
                    } />
                  </label>
                  <label className="text-xs font-semibold text-slate-700">
                    Email
                    <Input required type="email" value={editValues.email || ''} onChange={(event) =>
                      setEditValues((value) => ({ ...value, email: event.target.value }))
                    } />
                  </label>
                  <label className="text-xs font-semibold text-slate-700">
                    Phone
                    <Input value={editValues.phone || ''} onChange={(event) =>
                      setEditValues((value) => ({ ...value, phone: event.target.value }))
                    } />
                  </label>
                  <DepartmentField value={editValues.department || ''} onChange={(department) =>
                    setEditValues((value) => ({ ...value, department }))
                  } departments={staffDepartments} />
                </div>
                {departmentStaffError && <p role="alert" className="text-xs text-red-700">Unable to load all existing departments; you can enter another department manually.</p>}
                <label className="block text-xs font-semibold text-slate-700">
                  Job title
                  <Input value={editValues.job_title || ''} onChange={(event) =>
                    setEditValues((value) => ({ ...value, job_title: event.target.value }))
                  } />
                </label>
                {!isBackendMode && (
                  <>
                    <label className="block text-xs font-semibold text-slate-700">
                      Access role
                      <select value={editValues.role ?? staffAction.staff.role} onChange={(event) =>
                        setEditValues((value) => ({ ...value, role: event.target.value as UserRole }))
                      } className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs">
                        <option value={staffAction.staff.role}>{staffAction.staff.role.replaceAll('_', ' ')} (current)</option>
                        {ASSIGNABLE_SCOPED_ROLES.filter((role) =>
                          role !== staffAction.staff.role && canAssignScopedRole(currentUser, staffAction.staff, role)
                        ).map((role) => <option key={role} value={role}>{role.replaceAll('_', ' ')}</option>)}
                      </select>
                    </label>
                    <p className="text-xs text-slate-500">
                      Changing access replaces custom permissions and scopes with the selected role defaults limited to this employee’s company, unit and location. Workflows that cannot verify a location are unavailable. Global roles and broader scopes require a separate authorization process.
                    </p>
                  </>
                )}
                {isBackendMode && <p className="text-xs text-slate-500">
                  Access role: {staffAction.staff.role.replaceAll('_', ' ')}. {currentUser.role === 'super_admin' ? 'Use Change access role in staff details to update it.' : 'Only a Super Admin can change access roles.'}
                </p>}
                <label className="block text-xs font-semibold text-slate-700">
                  Additional duties (one per line)
                  <textarea value={additionalDuties} onChange={(event) => setAdditionalDuties(event.target.value)}
                    className="mt-1 min-h-20 w-full rounded-xl border border-slate-200 p-3 text-xs" />
                  <span className="mt-1 block font-normal text-slate-500">These labels do not change system permissions.</span>
                </label>
                <fieldset className="space-y-2">
                  <legend className="text-xs font-semibold text-slate-700">Topics handled</legend>
                  {categoriesError && <p role="alert" className="text-xs text-red-700">Unable to load topics; existing assignments will be retained.</p>}
                  <div className="grid max-h-40 gap-2 overflow-y-auto sm:grid-cols-2">
                    {categories?.map((category) => (
                      <label key={category.id} className="flex items-center gap-2 text-xs text-slate-600">
                        <input type="checkbox" checked={(editValues.category_ids ?? []).includes(category.id)}
                          onChange={(event) => {
                            setCategoriesChanged(true)
                            setEditValues((value) => ({
                              ...value,
                              category_ids: event.target.checked
                                ? [...(value.category_ids ?? []), category.id]
                                : (value.category_ids ?? []).filter((id) => id !== category.id),
                            }))
                          }} />
                        {category.name}
                      </label>
                    ))}
                  </div>
                </fieldset>
                {(currentUser.role === 'hr' || currentUser.role === 'super_admin') && (
                  <StaffAssignmentFields value={editValues} onChange={setEditValues} showAssignment={isBackendMode} organization={organization} organizationError={Boolean(organizationError)} />
                )}
              </>
            )}

            {staffAction.action === 'role' && (
              <>
                <label className="block text-xs font-semibold text-slate-700">
                  Access role
                  <select value={selectedAccessRole} onChange={(event) => {
                    if (isBackendRole(event.target.value)) setSelectedAccessRole(event.target.value)
                  }} className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs">
                    <option value="staff">Staff</option>
                    <option value="hr">HR Admin</option>
                    <option value="super_admin">Super Admin</option>
                  </select>
                </label>
                <p className="text-xs text-slate-500">Server access changes on the next request; the user should refresh to update their menu. Finance and scoped management roles are not available in the live backend.</p>
              </>
            )}

            {staffAction.action === 'transfer' && (
              <>
                {isBackendMode ? (
                  <>
                    <p className="text-xs text-slate-600">
                      Transfers take effect immediately. The notice is queued for email delivery.
                    </p>
                    <label className="block text-xs font-semibold text-slate-700">
                      Destination company
                      <select required disabled={!organization} value={transferValues.company_id}
                        onChange={(event) => setTransferValues((value) => ({
                          ...value, company_id: event.target.value, unit_id: '',
                        }))} className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs">
                        <option value="">Select a company</option>
                        {organization?.companies.filter((item) => item.is_active).map((item) => (
                          <option key={item.id} value={item.id}>{item.name}</option>
                        ))}
                      </select>
                    </label>
                    <label className="block text-xs font-semibold text-slate-700">
                      Destination unit
                      <select required disabled={!organization} value={transferValues.unit_id}
                        onChange={(event) => setTransferValues((value) => ({ ...value, unit_id: event.target.value }))}
                        className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs">
                        <option value="">Select a unit</option>
                        {organization?.units.filter((item) => item.is_active && item.company_id === transferValues.company_id)
                          .map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                      </select>
                    </label>
                    {organizationError && <p role="alert" className="text-xs text-red-700">
                      Unable to load the organization directory. Reload and try again.
                    </p>}
                  </>
                ) : <label className="block text-xs font-semibold text-slate-700">
                  Destination company or operating unit
                  <select required value={transferValues.unit_id} onChange={(event) =>
                    setTransferValues((value) => ({ ...value, unit_id: event.target.value }))
                  } className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs">
                    {GROUP_ENTITIES.filter((entity) =>
                      entity.status === 'active' && entity.type !== 'holding'
                    ).map((entity) => <option key={entity.id} value={entity.id}>{entity.name}</option>)}
                  </select>
                </label>}
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="text-xs font-semibold text-slate-700">
                    Work location
                    {isBackendMode ? <select required disabled={!organization} value={transferValues.work_location}
                      onChange={(event) => setTransferValues((value) => ({ ...value, work_location: event.target.value }))}
                      className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs">
                      <option value="">Select a location</option>
                      {organization?.locations.filter((item) => item.is_active).map((item) => (
                        <option key={item.id} value={item.name}>{item.name}</option>
                      ))}
                    </select> : <Input required value={transferValues.work_location} onChange={(event) =>
                      setTransferValues((value) => ({ ...value, work_location: event.target.value }))
                    } />}
                  </label>
                  <label className="text-xs font-semibold text-slate-700">
                    Department
                    <select value={transferValues.department} onChange={(event) =>
                      setTransferValues((value) => ({ ...value, department: event.target.value }))
                    } className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs">
                      {transferValues.department && !staffDepartments.includes(transferValues.department) &&
                        <option value={transferValues.department}>Current: {transferValues.department}</option>}
                      {staffDepartments.map((item) => <option key={item}>{item}</option>)}
                    </select>
                  </label>
                  <label className="text-xs font-semibold text-slate-700">
                    Job title
                    <Input value={transferValues.job_title} onChange={(event) =>
                      setTransferValues((value) => ({ ...value, job_title: event.target.value }))
                    } />
                  </label>
                  <label className="text-xs font-semibold text-slate-700">
                    Effective date
                    <Input required type="date" max={isBackendMode ? new Date().toISOString().slice(0, 10) : undefined}
                      value={transferValues.effective_date} onChange={(event) =>
                      setTransferValues((value) => ({ ...value, effective_date: event.target.value }))
                    } />
                  </label>
                </div>
                <label className="block text-xs font-semibold text-slate-700">
                  Transfer reason
                  <textarea required value={transferValues.reason} onChange={(event) =>
                    setTransferValues((value) => ({ ...value, reason: event.target.value }))
                  } className="mt-1 min-h-20 w-full rounded-xl border border-slate-200 p-3 text-xs" />
                </label>
              </>
            )}

            {staffAction.action === 'promote' && (
              <>
                <label className="block text-xs font-semibold text-slate-700">
                  New job title
                  <Input required value={promotionValues.new_job_title} onChange={(event) =>
                    setPromotionValues((value) => ({ ...value, new_job_title: event.target.value }))
                  } />
                </label>
                <label className="block text-xs font-semibold text-slate-700">
                  Effective date
                  <Input required type="date" value={promotionValues.effective_date} onChange={(event) =>
                    setPromotionValues((value) => ({ ...value, effective_date: event.target.value }))
                  } />
                </label>
                <label className="block text-xs font-semibold text-slate-700">
                  Reason
                  <textarea required value={promotionValues.reason} onChange={(event) =>
                    setPromotionValues((value) => ({ ...value, reason: event.target.value }))
                  } className="mt-1 min-h-20 w-full rounded-xl border border-slate-200 p-3 text-xs" />
                </label>
              </>
            )}

            {staffAction.action === 'terminate' && (
              <>
                <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-900">
                  This begins HR and executive review. The staff account remains active until final approval.
                </p>
                <label className="block text-xs font-semibold text-slate-700">
                  Termination reason
                  <textarea required value={terminationReason} onChange={(event) =>
                    setTerminationReason(event.target.value)
                  } className="mt-1 min-h-24 w-full rounded-xl border border-slate-200 p-3 text-xs" />
                </label>
              </>
            )}

            {actionError && (
              <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{actionError}</p>
            )}
            <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
              <Button type="button" variant="ghost" onClick={() => setStaffAction(null)}>Cancel</Button>
              <Button type="submit" disabled={
                updateStaffMutation.isPending ||
                changeRoleMutation.isPending ||
                transferStaffMutation.isPending ||
                promoteStaffMutation.isPending ||
                requestTerminationMutation.isPending ||
                (staffAction.action === 'role' && selectedAccessRole === staffAction.staff.role)
              }>
                Save
              </Button>
            </div>
          </form>
        )}
      </Dialog>
    </div>
  )
}


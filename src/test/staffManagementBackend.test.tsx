import React from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StaffManagementPage } from '@/pages/StaffManagementPage'
import { api } from '@/services/api'
import { mapBackendUser } from '@/services/backendAdapter'
import { User } from '@/types'

const admin: User = {
  id: 'admin', name: 'HR Admin', email: 'admin@example.test', role: 'hr',
  is_active: true, created_at: '2026-01-01',
}
const employee: User = {
  id: 'employee', name: 'Test Employee', email: 'employee@example.test', role: 'staff',
  is_active: false, created_at: '2026-01-01', department: 'Engineering',
  job_title: 'Technician', company_id: 'GUE Cyber', unit_id: 'Support',
  work_location: 'Makurdi', date_of_birth: '1990-01-02', hire_date: '2024-01-02',
  additional_roles: ['Support'], categories: ['previous-topic'],
}
let currentUser = admin

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ currentUser, isBackendMode: true }),
}))

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={client}><StaffManagementPage /></QueryClientProvider>)
}

describe('Live staff details', () => {
  beforeEach(() => {
    vi.spyOn(api.staff, 'getContactDetails').mockResolvedValue(null)
    vi.spyOn(api.organization, 'list').mockResolvedValue({
      companies: [
        { id: 'gue-group', name: 'GUE Group Limited', is_active: true },
        { id: 'gue-cyber', name: 'GUE Cyber', is_active: true },
        { id: 'gue-engineering', name: 'GUE Engineering', is_active: true },
        { id: 'gue-education', name: 'GUE Educational Limited', is_active: true },
      ],
      units: [
        { id: 'gue-group-head-office', name: 'Head Office', company_id: 'gue-group', is_active: true },
        { id: 'cyber-gboko', name: 'Cyber Cafe Gboko', company_id: 'gue-cyber', is_active: true },
        { id: 'west-africa', name: 'West Africa Redeemer Schools', company_id: 'gue-education', is_active: true },
        { id: 'skills', name: 'Skills Training Centre', company_id: 'gue-education', is_active: true },
      ],
      locations: [
        { id: 'makurdi', name: 'Makurdi', is_active: true },
        { id: 'abuja', name: 'Abuja', is_active: true },
      ],
    })
  })
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
    currentUser = admin
  })

  it('maps saved profile fields and inactive status from the backend', () => {
    const result = mapBackendUser({
      id: 'employee', name: 'Employee', email: 'employee@example.test', role: 'staff',
      is_active: false, job_title: 'Technician', company_id: 'GUE Cyber',
      unit_id: 'Support', work_location: 'Makurdi', date_of_birth: '1990-01-02',
      hire_date: '2024-01-02', additional_roles: ['Support'],
    })
    expect(result).toMatchObject({
      is_active: false, job_title: 'Technician', company_id: 'GUE Cyber',
      unit_id: 'Support', work_location: 'Makurdi', date_of_birth: '1990-01-02',
      hire_date: '2024-01-02', additional_roles: ['Support'],
    })
  })

  it('transfers active staff using live destinations and the original assignment', async () => {
    const active = { ...employee, is_active: true }
    vi.spyOn(api.staff, 'list').mockResolvedValue([active])
    vi.spyOn(api.categories, 'list').mockResolvedValue([])
    vi.spyOn(api.monitoring, 'getStaffList').mockResolvedValue([])
    const transfer = vi.spyOn(api.staff, 'transfer').mockResolvedValue({
      staff: active, email_status: 'queued', letter_text: 'Transfer notice',
    })
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: employee.name }, { timeout: 30000 }))
    fireEvent.click(screen.getAllByRole('button', { name: 'Transfer' })[1])
    await screen.findByRole('option', { name: 'GUE Cyber' }, { timeout: 30000 })
    fireEvent.change(screen.getByLabelText('Destination company'), { target: { value: 'gue-cyber' } })
    fireEvent.change(screen.getByLabelText('Destination unit'), { target: { value: 'cyber-gboko' } })
    fireEvent.change(screen.getByLabelText('Work location'), { target: { value: 'Abuja' } })
    fireEvent.change(screen.getByLabelText('Transfer reason'), { target: { value: 'Reassignment' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(transfer).toHaveBeenCalledWith(
      employee.id,
      expect.objectContaining({
        company_id: 'gue-cyber', unit_id: 'cyber-gboko', work_location: 'Abuja',
        expected_assignment: { company_id: 'GUE Cyber', unit_id: 'Support', work_location: 'Makurdi' },
      }),
      admin,
    ))
    expect(await screen.findByText(/notice is queued for email delivery/)).toBeInTheDocument()
  })

  it('allows super admins to edit HR profiles without staff status controls', async () => {
    currentUser = { ...admin, id: 'super', role: 'super_admin' }
    const list = vi.spyOn(api.staff, 'list').mockResolvedValue([{ ...admin, id: 'another-admin' }])
    vi.spyOn(api.categories, 'list').mockResolvedValue([])
    vi.spyOn(api.monitoring, 'getStaffList').mockResolvedValue([])
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: admin.name }, { timeout: 15000 }))
    expect(list).toHaveBeenCalledWith(expect.objectContaining({ include_admins: true }))
    expect(screen.getByRole('button', { name: 'Update information' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Deactivate access|Activate access/ })).not.toBeInTheDocument()
  })

  it('lets a super admin change a staff access role with confirmation', async () => {
    currentUser = { ...admin, id: 'super', role: 'super_admin' }
    vi.spyOn(api.staff, 'list').mockResolvedValue([employee])
    vi.spyOn(api.categories, 'list').mockResolvedValue([])
    vi.spyOn(api.monitoring, 'getStaffList').mockResolvedValue([])
    const changeRole = vi.spyOn(api.users, 'changeRole').mockResolvedValue()
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: employee.name }))
    fireEvent.click(screen.getByRole('button', { name: 'Change access role' }))
    fireEvent.change(screen.getByLabelText('Access role'), { target: { value: 'hr' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(changeRole).toHaveBeenCalledWith(employee.id, 'hr', 'staff'))
  })

  it('lets a super admin view and edit another super admin profile', async () => {
    currentUser = { ...admin, id: 'super', role: 'super_admin' }
    const peer = { ...admin, id: 'peer', name: 'Other Admin', role: 'super_admin' as const }
    vi.spyOn(api.staff, 'list').mockResolvedValue([peer])
    vi.spyOn(api.categories, 'list').mockResolvedValue([])
    vi.spyOn(api.monitoring, 'getStaffList').mockResolvedValue([])
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Other Admin' }))
    expect(screen.getByRole('button', { name: 'Update information' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Change access role' })).toBeInTheDocument()
  })

  it('displays imported contact details on the staff profile', async () => {
    vi.spyOn(api.staff, 'list').mockResolvedValue([employee])
    vi.spyOn(api.categories, 'list').mockResolvedValue([])
    vi.spyOn(api.monitoring, 'getStaffList').mockResolvedValue([])
    vi.mocked(api.staff.getContactDetails).mockResolvedValue({
      personal_email: 'person@example.test',
      contact_phone: '555123',
      next_of_kin_name: 'Contact Person',
      qualification: 'BSc',
    })
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: employee.name }, { timeout: 15000 }))
    expect(await screen.findByText('person@example.test')).toBeInTheDocument()
    expect(screen.getByText('555123')).toBeInTheDocument()
    expect(screen.getByText('Contact Person')).toBeInTheDocument()
  })

  it('edits live profile fields without replacing topics when loading fails', async () => {
    vi.spyOn(api.staff, 'list').mockResolvedValue([employee])
    vi.spyOn(api.categories, 'list').mockRejectedValue(new Error('Unavailable'))
    vi.spyOn(api.monitoring, 'getStaffList').mockResolvedValue([])
    const update = vi.spyOn(api.staff, 'update').mockResolvedValue(employee)
    renderPage()

    fireEvent.click(await screen.findByRole('button', { name: employee.name }, { timeout: 15000 }))
    expect(screen.getAllByText('Deactivated').length).toBeGreaterThan(0)
    fireEvent.click(screen.getByRole('button', { name: 'Update information' }))
    expect(await screen.findByText(/Unable to load topics/)).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Job title'), { target: { value: 'Senior Technician' } })
    await screen.findByRole('option', { name: 'GUE Engineering' })
    fireEvent.change(screen.getByLabelText('Company / subsidiary'), { target: { value: 'gue-engineering' } })
    fireEvent.change(screen.getByLabelText('Date of birth'), { target: { value: '' } })
    fireEvent.change(screen.getByLabelText(/Additional duties/), { target: { value: 'Coordinator' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => expect(update).toHaveBeenCalledOnce())
    const payload = update.mock.calls[0][1]
    expect(payload).toMatchObject({
      job_title: 'Senior Technician', company_id: 'gue-engineering',
      unit_id: '', work_location: 'Makurdi', date_of_birth: '',
      additional_roles: ['Coordinator'],
    })
    expect(payload).not.toHaveProperty('category_ids')
    expect(payload).not.toHaveProperty('role')
  })

  it('includes extended details when registering a staff member', async () => {
    vi.spyOn(api.staff, 'list').mockResolvedValue([])
    vi.spyOn(api.categories, 'list').mockResolvedValue([])
    vi.spyOn(api.monitoring, 'getStaffList').mockResolvedValue([])
    const create = vi.spyOn(api.staff, 'create').mockResolvedValue(employee)
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Register New Staff' }))
    fireEvent.change(screen.getByLabelText('Full Name *'), { target: { value: 'New Employee' } })
    fireEvent.change(screen.getByLabelText('Corporate Email *'), { target: { value: 'new@example.test' } })
    fireEvent.change(screen.getByLabelText('Job Title / Description'), { target: { value: 'Engineer' } })
    await screen.findByRole('option', { name: 'GUE Educational Limited' })
    fireEvent.change(screen.getByLabelText('Company / subsidiary'), { target: { value: 'gue-cyber' } })
    const groups = within(screen.getByLabelText('Unit')).getAllByRole('group')
    expect(groups[0]).toHaveAccessibleName('GUE Cyber (selected company)')
    expect(within(groups[0]).getByRole('option', { name: 'Cyber Cafe Gboko' })).toBeInTheDocument()
    expect(within(screen.getByLabelText('Unit')).getByRole('option', { name: 'Skills Training Centre' })).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Unit'), { target: { value: 'skills' } })
    expect(screen.getByLabelText('Company / subsidiary')).toHaveValue('gue-education')
    fireEvent.change(screen.getByLabelText('Company / subsidiary'), { target: { value: 'gue-education' } })
    expect(screen.getByRole('option', { name: 'West Africa Redeemer Schools' })).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Unit'), { target: { value: 'skills' } })
    fireEvent.change(screen.getByLabelText('Work location'), { target: { value: 'Makurdi' } })
    fireEvent.change(screen.getByLabelText('Company / subsidiary'), { target: { value: 'gue-cyber' } })
    expect(screen.getByLabelText('Unit')).toHaveValue('')
    fireEvent.change(screen.getByLabelText('Company / subsidiary'), { target: { value: 'gue-education' } })
    fireEvent.change(screen.getByLabelText('Unit'), { target: { value: 'skills' } })
    fireEvent.change(screen.getByLabelText('Hire date'), { target: { value: '2025-03-04' } })
    fireEvent.change(screen.getByLabelText(/Additional duties/), { target: { value: 'Support' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create Staff Account' }))
    await waitFor(() => expect(create).toHaveBeenCalledWith(expect.objectContaining({
      job_title: 'Engineer', company_id: 'gue-education', unit_id: 'skills', work_location: 'Makurdi', hire_date: '2025-03-04',
      additional_roles: ['Support'],
    })))
  })

  it('retains existing assignments when the directory is unavailable', async () => {
    vi.mocked(api.organization.list).mockRejectedValue(new Error('Unavailable'))
    vi.spyOn(api.staff, 'list').mockResolvedValue([employee])
    vi.spyOn(api.categories, 'list').mockResolvedValue([])
    vi.spyOn(api.monitoring, 'getStaffList').mockResolvedValue([])
    const update = vi.spyOn(api.staff, 'update').mockResolvedValue(employee)
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: employee.name }, { timeout: 15000 }))
    fireEvent.click(screen.getByRole('button', { name: 'Update information' }))
    expect(await screen.findByText(/Unable to load companies, units and work locations/)).toBeInTheDocument()
    expect(screen.getByLabelText('Company / subsidiary')).toBeDisabled()
    expect(screen.getByLabelText('Work location')).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(update).toHaveBeenCalledOnce())
    expect(update.mock.calls[0][1]).toMatchObject({ company_id: 'GUE Cyber', unit_id: 'Support', work_location: 'Makurdi' })
  })

  it('assigns head office as a unit and keeps locations out of department suggestions', async () => {
    const groupEmployee = { ...employee, company_id: 'gue-group', department: 'Head Office', unit_id: undefined }
    vi.spyOn(api.staff, 'list').mockResolvedValue([groupEmployee])
    vi.spyOn(api.categories, 'list').mockResolvedValue([])
    vi.spyOn(api.monitoring, 'getStaffList').mockResolvedValue([])
    const update = vi.spyOn(api.staff, 'update').mockResolvedValue(groupEmployee)
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: employee.name }))
    fireEvent.click(screen.getByRole('button', { name: 'Update information' }))
    expect(await screen.findByRole('option', { name: 'Head Office' })).toBeInTheDocument()
    const departmentInput = screen.getByLabelText('Department')
    expect(within(departmentInput).getByRole('option', { name: 'Human Resources' })).toBeInTheDocument()
    expect(within(departmentInput).queryByRole('option', { name: 'Head Office' })).not.toBeInTheDocument()
    expect(within(departmentInput).queryByRole('option', { name: 'Abuja' })).not.toBeInTheDocument()
    fireEvent.change(departmentInput, { target: { value: 'Human Resources' } })
    fireEvent.change(screen.getByLabelText('Unit'), { target: { value: 'gue-group-head-office' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(update.mock.calls[0][1]).toMatchObject({
      company_id: 'gue-group', unit_id: 'gue-group-head-office', department: 'Human Resources', work_location: 'Makurdi',
    }))
  })

  it('lets an admin edit only changed contact fields', async () => {
    vi.spyOn(api.staff, 'list').mockResolvedValue([employee])
    vi.spyOn(api.categories, 'list').mockResolvedValue([])
    vi.spyOn(api.monitoring, 'getStaffList').mockResolvedValue([])
    vi.mocked(api.staff.getContactDetails).mockResolvedValue({
      personal_email: 'person@example.test', address: 'Old address', qualification: 'Degree',
    })
    const update = vi.spyOn(api.staff, 'updateContactDetails').mockResolvedValue()
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: employee.name }))
    fireEvent.click(await screen.findByRole('button', { name: 'Edit contact details' }))
    fireEvent.change(screen.getByLabelText('Address'), { target: { value: 'New address' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save contact details' }))
    await waitFor(() => expect(update).toHaveBeenCalledWith(employee.id, { address: 'New address' }))
  })

  it('accepts a custom department without changing other assignments', async () => {
    vi.spyOn(api.staff, 'list').mockResolvedValue([employee])
    vi.spyOn(api.categories, 'list').mockResolvedValue([])
    vi.spyOn(api.monitoring, 'getStaffList').mockResolvedValue([])
    const update = vi.spyOn(api.staff, 'update').mockResolvedValue(employee)
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: employee.name }))
    fireEvent.click(screen.getByRole('button', { name: 'Update information' }))
    fireEvent.change(screen.getByLabelText('Department'), { target: { value: '__custom__' } })
    fireEvent.change(screen.getByLabelText('Custom department'), { target: { value: 'Research' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(update.mock.calls[0][1]).toMatchObject({
      department: 'Research', company_id: 'GUE Cyber', unit_id: 'Support', work_location: 'Makurdi',
    }))
  })

  it('lists existing departments from other staff independently of the current search', async () => {
    vi.spyOn(api.staff, 'list').mockResolvedValue([{ ...employee, department: 'Research Office' }])
    vi.spyOn(api.categories, 'list').mockResolvedValue([])
    vi.spyOn(api.monitoring, 'getStaffList').mockResolvedValue([])
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: employee.name }))
    fireEvent.click(screen.getByRole('button', { name: 'Update information' }))
    expect(await within(screen.getByLabelText('Department')).findByRole('option', { name: 'Research Office' })).toBeInTheDocument()
  })

  it('excludes company and education unit aliases from department choices', async () => {
    const aliases = ['Guemoni', 'Training Center', 'Skills Training Centre', 'West Africa', 'West Africa/Training Center']
    vi.spyOn(api.staff, 'list').mockResolvedValue(aliases.map((department, index) => ({
      ...employee, id: `staff-${index}`, department,
    })))
    vi.spyOn(api.categories, 'list').mockResolvedValue([])
    vi.spyOn(api.monitoring, 'getStaffList').mockResolvedValue([])
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Register New Staff' }))
    const departments = screen.getByLabelText('Department')
    await screen.findByRole('option', { name: 'GUE Educational Limited' })
    for (const alias of aliases) {
      expect(within(departments).queryByRole('option', { name: alias })).not.toBeInTheDocument()
    }
    expect(within(departments).getByRole('option', { name: 'Training' })).toBeInTheDocument()
  })

  it('retains an existing legacy department until explicitly changed', async () => {
    const legacy = { ...employee, department: 'Guemoni' }
    vi.spyOn(api.staff, 'list').mockResolvedValue([legacy])
    vi.spyOn(api.categories, 'list').mockResolvedValue([])
    vi.spyOn(api.monitoring, 'getStaffList').mockResolvedValue([])
    const update = vi.spyOn(api.staff, 'update').mockResolvedValue(legacy)
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: employee.name }))
    fireEvent.click(screen.getByRole('button', { name: 'Update information' }))
    expect(within(screen.getByLabelText('Department')).getByRole('option', { name: 'Current: Guemoni' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(update.mock.calls[0][1].department).toBe('Guemoni'))
  })

  it('preserves a legacy location when editing staff', async () => {
    const legacyEmployee = { ...employee, work_location: 'Old branch' }
    vi.spyOn(api.staff, 'list').mockResolvedValue([legacyEmployee])
    vi.spyOn(api.categories, 'list').mockResolvedValue([])
    vi.spyOn(api.monitoring, 'getStaffList').mockResolvedValue([])
    const update = vi.spyOn(api.staff, 'update').mockResolvedValue(legacyEmployee)
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: employee.name }))
    fireEvent.click(screen.getByRole('button', { name: 'Update information' }))
    expect(await screen.findByRole('option', { name: 'Current: Old branch' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(update.mock.calls[0][1].work_location).toBe('Old branch'))
  })

  it('creates a location and makes it selectable when registering staff', async () => {
    vi.spyOn(api.staff, 'list').mockResolvedValue([])
    vi.spyOn(api.categories, 'list').mockResolvedValue([])
    vi.spyOn(api.monitoring, 'getStaffList').mockResolvedValue([])
    const initial = await api.organization.list()
    const newLocation = { id: 'new-town', name: 'New Town', is_active: true }
    let created = false
    vi.mocked(api.organization.list).mockImplementation(async () => ({
      ...initial, locations: created ? [...initial.locations, newLocation] : initial.locations,
    }))
    const createLocation = vi.spyOn(api.organization, 'createLocation').mockImplementation(async () => {
      created = true
      return newLocation
    })
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Manage work locations' }))
    fireEvent.change(screen.getByLabelText('New work location'), { target: { value: 'New Town' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add work location' }))
    await waitFor(() => expect(createLocation).toHaveBeenCalledWith('New Town'))
    fireEvent.keyDown(window, { key: 'Escape' })
    fireEvent.click(screen.getByRole('button', { name: 'Register New Staff' }))
    expect(await screen.findByRole('option', { name: 'New Town' })).toBeInTheDocument()
  })
})

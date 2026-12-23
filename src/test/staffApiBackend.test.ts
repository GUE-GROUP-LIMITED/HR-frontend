import { afterEach, describe, expect, it, vi } from 'vitest'

describe('Live staff API payloads', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
    vi.resetModules()
  })

  it('creates work locations through the authenticated backend', async () => {
    vi.stubEnv('MODE', 'development')
    vi.stubEnv('VITE_USE_MOCK_API', 'false')
    const { api, apiClient } = await import('@/services/api')
    const location = { id: 'new-town', name: 'New Town', is_active: true }
    const post = vi.spyOn(apiClient, 'post').mockResolvedValue({ data: { data: location } })
    expect(await api.organization.createLocation('New Town')).toEqual(location)
    expect(post).toHaveBeenCalledWith('/work-locations', { name: 'New Town' })
  })

  it('preserves category descriptions and routing audiences in backend mode', async () => {
    vi.stubEnv('MODE', 'development')
    vi.stubEnv('VITE_USE_MOCK_API', 'false')
    const { api, apiClient } = await import('@/services/api')
    vi.spyOn(api.staff, 'list').mockResolvedValue([])
    const category = { id: 'category-1', name: 'Support', description: 'Help', audience: 'all' }
    const post = vi.spyOn(apiClient, 'post').mockResolvedValue({ data: { data: category } })
    const patch = vi.spyOn(apiClient, 'patch').mockResolvedValue({
      data: { data: { ...category, audience: 'external' } },
    })

    expect(await api.categories.create({ name: 'Support', description: 'Help', audience: 'both' }))
      .toMatchObject({ description: 'Help', audience: 'both' })
    expect(post).toHaveBeenCalledWith('/categories', {
      name: 'Support', default_assignee_id: null, description: 'Help', audience: 'all',
    })
    expect(await api.categories.update('category-1', { audience: 'external', description: 'Help' }))
      .toMatchObject({ audience: 'external', description: 'Help' })
    expect(patch).toHaveBeenCalledWith('/categories/category-1', { audience: 'external', description: 'Help' })
  })

  it('retrieves and maps backend external requests without inventing sender email', async () => {
    vi.stubEnv('MODE', 'development')
    vi.stubEnv('VITE_USE_MOCK_API', 'false')
    const { api, apiClient } = await import('@/services/api')
    vi.spyOn(api.websites, 'list').mockResolvedValue([])
    vi.spyOn(api.categories, 'list').mockResolvedValue([])
    vi.spyOn(api.staff, 'list').mockResolvedValue([])
    vi.spyOn(api.users, 'list').mockResolvedValue([])
    const get = vi.spyOn(apiClient, 'get').mockResolvedValue({
      data: { data: [{
        id: 'm1', website_id: null, sender_name: 'Partner', sender_email: null,
        subject: 'Issue', body: 'Details', category_id: null, status: 'new',
        source_type: 'external', created_by: 'staff-1', organization_name: 'Partner',
        source_unit_id: 'branch', created_at: '2026-01-01', updated_at: '2026-01-01',
      }], meta: { page: 1, limit: 20, total: 1 } },
    })

    const result = await api.messages.list({ source_type: 'external' })
    expect(get).toHaveBeenCalledWith('/messages', { params: { source_type: 'external' } })
    expect(result.data[0]).toMatchObject({
      source_type: 'external', requester_id: 'staff-1', external_organization: 'Partner',
      source_unit_id: 'branch', sender_email: '',
    })
  })

  it('creates external tracking records without sending a client-supplied identity', async () => {
    vi.stubEnv('MODE', 'development')
    vi.stubEnv('VITE_USE_MOCK_API', 'false')
    const { api, apiClient } = await import('@/services/api')
    const post = vi.spyOn(apiClient, 'post').mockResolvedValue({
      data: { data: { message_id: 'm1', status: 'new' } },
    })
    const payload = {
      category_id: 'c1', organization_name: 'Partner', subject: 'Issue', message: 'Details',
    }
    await api.messages.createExternalRequest(payload, {
      id: 'staff-1', name: 'Employee', email: 'employee@example.test',
      role: 'staff', is_active: true, created_at: '2026-01-01',
    })
    expect(post).toHaveBeenCalledWith('/messages/external-requests', payload)
  })

  it('sends internal requests to the live endpoint', async () => {
    vi.stubEnv('MODE', 'development')
    vi.stubEnv('VITE_USE_MOCK_API', 'false')
    const { api, apiClient } = await import('@/services/api')
    const post = vi.spyOn(apiClient, 'post').mockResolvedValue({
      data: { data: { message_id: 'm1', status: 'assigned' } },
    })
    const payload = {
      category_id: 'c1', target_unit_id: 'unit:u1', assignee_id: 's1', subject: 'Help', message: 'Details',
    }
    await api.messages.createInternalRequest(payload, {
      id: 'staff-1', name: 'Employee', email: 'employee@example.test',
      role: 'staff', is_active: true, created_at: '2026-01-01',
    })
    expect(post).toHaveBeenCalledWith('/messages/internal-requests', payload)
  })

  it('uses the live meetings endpoints', async () => {
    vi.stubEnv('MODE', 'development')
    vi.stubEnv('VITE_USE_MOCK_API', 'false')
    const { api, apiClient } = await import('@/services/api')
    const get = vi.spyOn(apiClient, 'get').mockResolvedValue({ data: { data: [] } })
    const post = vi.spyOn(apiClient, 'post').mockResolvedValue({ data: { data: {} } })
    const user = {
      id: 'admin', name: 'Admin', email: 'admin@example.test',
      role: 'super_admin' as const, is_active: true, created_at: '2026-01-01',
    }
    const payload = {
      kind: 'meeting' as const, title: 'Planning', description: 'Details',
      starts_at: '2027-01-01T10:00:00Z', ends_at: '2027-01-01T11:00:00Z',
      audience: 'scoped_team' as const, invitee_ids: ['staff'],
    }
    await api.meetings.list(user)
    await api.meetings.create(payload, user)
    await api.meetings.respond('m1', 'accepted', user)
    expect(get).toHaveBeenCalledWith('/meetings')
    expect(post).toHaveBeenCalledWith('/meetings', payload)
    expect(post).toHaveBeenCalledWith('/meetings/m1/response', { response: 'accepted' })
  })

  it('maps meeting notification bodies from the backend', async () => {
    const { mapBackendNotification } = await import('@/services/backendAdapter')
    expect(mapBackendNotification({
      id: 'n1', title: 'Meeting invitation', body: 'Please attend',
      type: 'meeting_invitation', entity: 'meeting', entity_id: 'm1',
      created_at: '2026-01-01',
    })).toMatchObject({ message: 'Please attend', type: 'info', link: '/meetings?meeting=m1' })
  })

  it('uses live recruitment opening endpoints and sends expected status', async () => {
    const { api, apiClient } = await import('@/services/api')
    const get = vi.spyOn(apiClient, 'get').mockResolvedValue({ data: { data: [] } })
    const post = vi.spyOn(apiClient, 'post').mockResolvedValue({ data: { data: {} } })
    const patch = vi.spyOn(apiClient, 'patch').mockResolvedValue({ data: { data: {} } })
    const payload = { title: 'Analyst', department: 'Finance', company_id: 'c1' }
    await api.recruitment.listOpenings()
    await api.recruitment.createOpening(payload)
    await api.recruitment.updateOpeningStatus('o1', 'paused', 'open')
    expect(get).toHaveBeenCalledWith('/recruitment/openings')
    expect(post).toHaveBeenCalledWith('/recruitment/openings', payload)
    expect(patch).toHaveBeenCalledWith('/recruitment/openings/o1/status', {
      status: 'paused', expected_status: 'open',
    })
  })

  it('uses live payroll period, line, and approval endpoints', async () => {
    vi.stubEnv('MODE', 'development')
    vi.stubEnv('VITE_USE_MOCK_API', 'false')
    const { api, apiClient } = await import('@/services/api')
    const get = vi.spyOn(apiClient, 'get').mockResolvedValue({ data: { data: [] } })
    const post = vi.spyOn(apiClient, 'post').mockResolvedValue({ data: { data: {} } })
    const patch = vi.spyOn(apiClient, 'patch').mockResolvedValue({ data: { data: {} } })
    await api.payroll.listPeriods()
    await api.payroll.createPeriod('2026-12')
    await api.payroll.updateLine('payroll_2026-12', 'line_staff1', { allowance: 5000 })
    await api.payroll.approvePeriod('payroll_2026-12')
    expect(get).toHaveBeenCalledWith('/payroll/periods')
    expect(post).toHaveBeenNthCalledWith(1, '/payroll/periods', { period: '2026-12' })
    expect(patch).toHaveBeenCalledWith('/payroll/periods/payroll_2026-12/lines/line_staff1', { allowance: 5000 })
    expect(post).toHaveBeenNthCalledWith(2, '/payroll/periods/payroll_2026-12/group-approval')
  })

  it('updates only the supplied contact details', async () => {
    vi.stubEnv('MODE', 'development')
    vi.stubEnv('VITE_USE_MOCK_API', 'false')
    const { api, apiClient } = await import('@/services/api')
    const patch = vi.spyOn(apiClient, 'patch').mockResolvedValue({ data: { data: { updated: true } } })
    await api.staff.updateContactDetails('staff-1', { address: 'Updated address' })
    expect(patch).toHaveBeenCalledWith('/staff/staff-1/contact-details', { address: 'Updated address' })
  })

  it('posts transfers to the live backend and maps the returned staff profile', async () => {
    vi.stubEnv('MODE', 'development')
    vi.stubEnv('VITE_USE_MOCK_API', 'false')
    const { api, apiClient } = await import('@/services/api')
    const post = vi.spyOn(apiClient, 'post').mockResolvedValue({ data: { data: {
      staff: { id: 's1', name: 'Employee', email: 'employee@example.test', role: 'staff', is_active: true },
      email_status: 'queued', letter_text: 'Notice',
    } } })
    const payload = {
      company_id: 'c1', unit_id: 'u1', work_location: 'Makurdi',
      department: 'Engineering', effective_date: '2026-01-01', reason: 'Transfer',
      expected_assignment: { company_id: null, unit_id: null, work_location: null },
    }
    const result = await api.staff.transfer('s1', payload, {
      id: 'hr', name: 'HR', email: 'hr@example.test', role: 'hr', is_active: true, created_at: '2026-01-01',
    })
    expect(post).toHaveBeenCalledWith('/staff/s1/transfer', payload)
    expect(result).toMatchObject({ staff: { id: 's1', name: 'Employee' }, email_status: 'queued' })
  })

  it('posts promotions and termination decisions to the live staff lifecycle routes', async () => {
    vi.stubEnv('MODE', 'development')
    vi.stubEnv('VITE_USE_MOCK_API', 'false')
    const { api, apiClient } = await import('@/services/api')
    const post = vi.spyOn(apiClient, 'post')
      .mockResolvedValueOnce({ data: { data: {
        staff: { id: 's1', name: 'Employee', email: 'employee@example.test', role: 'staff', is_active: true,
          job_title: 'Senior Officer' },
      } } })
      .mockResolvedValueOnce({ data: { data: { id: 't1', staff_id: 's1', status: 'approved' } } })
    const user = {
      id: 'hr', name: 'HR', email: 'hr@example.test', role: 'hr' as const,
      is_active: true, created_at: '2026-01-01',
    }
    await api.staff.promote('s1', {
      new_job_title: 'Senior Officer', effective_date: '2026-01-01', reason: 'Performance',
    }, user)
    await api.staff.decideTermination('t1', { decision: 'approved', note: 'Approved' }, user)
    expect(post).toHaveBeenNthCalledWith(1, '/staff/s1/promote', {
      new_job_title: 'Senior Officer', effective_date: '2026-01-01', reason: 'Performance',
    })
    expect(post).toHaveBeenNthCalledWith(2, '/staff/termination-requests/t1/decision', {
      decision: 'approved', note: 'Approved',
    })
  })

  it('sends an expected role when changing a user access role', async () => {
    vi.stubEnv('MODE', 'development')
    vi.stubEnv('VITE_USE_MOCK_API', 'false')
    const { api, apiClient } = await import('@/services/api')
    const patch = vi.spyOn(apiClient, 'patch').mockResolvedValue({ data: { data: { role: 'hr' } } })
    await api.users.changeRole('staff-1', 'hr', 'staff')
    expect(patch).toHaveBeenCalledWith('/users/staff-1/role', { role: 'hr', expected_role: 'staff' })
  })

  it('fetches all pages when including HR accounts in the directory', async () => {
    vi.stubEnv('MODE', 'development')
    vi.stubEnv('VITE_USE_MOCK_API', 'false')
    const { api, apiClient } = await import('@/services/api')
    const users = Array.from({ length: 100 }, (_, index) => ({
      id: `staff-${index}`, name: `Staff ${index}`, email: 'staff@example.test', role: 'staff',
    }))
    const get = vi.spyOn(apiClient, 'get')
      .mockResolvedValueOnce({ data: { data: users, meta: { total: 101 } } })
      .mockResolvedValueOnce({ data: { data: [{
        id: 'hr-1', name: 'HR', email: 'hr@example.test', role: 'hr',
      }], meta: { total: 101 } } })
    const result = await api.staff.list({ include_hr: true })
    expect(result).toHaveLength(101)
    expect(result[100].role).toBe('hr')
    expect(get).toHaveBeenNthCalledWith(2, '/staff', { params: { include_hr: true, page: 2, limit: 100 } })
  })

  it('fetches all staff pages for HR without sending a client-only option', async () => {
    vi.stubEnv('MODE', 'development')
    vi.stubEnv('VITE_USE_MOCK_API', 'false')
    const { api, apiClient } = await import('@/services/api')
    const get = vi.spyOn(apiClient, 'get').mockResolvedValue({
      data: { data: [{ id: 's1', name: 'Staff', email: 'staff@example.test', role: 'staff' }], meta: { total: 1 } },
    })
    expect(await api.staff.list({ all_pages: true })).toHaveLength(1)
    expect(get).toHaveBeenCalledWith('/staff', { params: { page: 1, limit: 100 } })
  })

  it('sends extended fields on create and maps the returned profile', async () => {
    vi.stubEnv('MODE', 'development')
    vi.stubEnv('VITE_USE_MOCK_API', 'false')
    const { api, apiClient } = await import('@/services/api')
    const post = vi.spyOn(apiClient, 'post').mockResolvedValue({
      data: { data: {
        id: 'staff-1', name: 'Employee', email: 'employee@example.test', role: 'staff',
        job_title: 'Engineer', company_id: 'GUE Cyber', additional_roles: ['Support'],
      } },
    })
    const result = await api.staff.create({
      name: 'Employee', email: 'employee@example.test', department: 'Engineering',
      job_title: 'Engineer', company_id: 'GUE Cyber', hire_date: '',
      additional_roles: ['Support'], category_ids: [],
    })
    expect(post).toHaveBeenCalledWith('/staff', expect.objectContaining({
      job_title: 'Engineer', company_id: 'GUE Cyber', hire_date: null,
      additional_roles: ['Support'],
    }))
    expect(result).toMatchObject({ job_title: 'Engineer', company_id: 'GUE Cyber', additional_roles: ['Support'] })
  })

  it('clears optional fields and does not send unrelated topics or roles on edit', async () => {
    vi.stubEnv('MODE', 'development')
    vi.stubEnv('VITE_USE_MOCK_API', 'false')
    const { api, apiClient } = await import('@/services/api')
    const patch = vi.spyOn(apiClient, 'patch').mockResolvedValue({ data: {} })
    vi.spyOn(apiClient, 'get').mockResolvedValue({ data: { data: {
      id: 'staff-1', name: 'Employee', email: 'employee@example.test', role: 'staff',
      is_active: false, job_title: null,
    } } })
    const result = await api.staff.update('staff-1', { job_title: '', additional_roles: [] })
    expect(patch).toHaveBeenCalledWith('/staff/staff-1', { job_title: null, additional_roles: [] })
    expect(result.is_active).toBe(false)
    await expect(api.staff.update('staff-1', { role: 'super_admin' })).rejects.toThrow('Access role changes')
  })
})

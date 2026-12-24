import { afterEach, describe, expect, it, vi } from 'vitest'

describe('Live staff API payloads', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
    vi.resetModules()
  })

  it('does not call a work location route that is not mounted', async () => {
    vi.stubEnv('MODE', 'development')
    vi.stubEnv('VITE_USE_MOCK_API', 'false')
    const { api, apiClient } = await import('@/services/api')
    const post = vi.spyOn(apiClient, 'post').mockResolvedValue({ data: { data: {} } })
    await expect(api.organization.createLocation('New Town')).rejects.toThrow('not available')
    expect(post).not.toHaveBeenCalled()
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
    expect(get).toHaveBeenCalledWith('/messages', { params: { page: 1, limit: 100 } })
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
      category_id: 'c1', target_unit_id: 'u1', assignee_id: 's1', subject: 'Help', message: 'Details',
    }
    await api.messages.createInternalRequest(payload, {
      id: 'staff-1', name: 'Employee', email: 'employee@example.test',
      role: 'staff', is_active: true, created_at: '2026-01-01',
    })
    expect(post).toHaveBeenCalledWith('/messages/internal-requests', payload)
  })

  it('does not call meeting endpoints that are not mounted', async () => {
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
    await expect(api.meetings.list(user)).rejects.toThrow('not available')
    await expect(api.meetings.create(payload, user)).rejects.toThrow('not available')
    await expect(api.meetings.respond('m1', 'accepted', user)).rejects.toThrow('not available')
    expect(get).not.toHaveBeenCalled()
    expect(post).not.toHaveBeenCalled()
  })

  it('maps meeting notification bodies from the backend', async () => {
    const { mapBackendNotification } = await import('@/services/backendAdapter')
    expect(mapBackendNotification({
      id: 'n1', title: 'Meeting invitation', body: 'Please attend',
      type: 'meeting_invitation', entity: 'meeting', entity_id: 'm1',
      created_at: '2026-01-01',
    })).toMatchObject({ message: 'Please attend', type: 'info', link: '/meetings?meeting=m1' })
  })

  it('does not call recruitment endpoints that are not mounted', async () => {
    const { api, apiClient } = await import('@/services/api')
    const get = vi.spyOn(apiClient, 'get').mockResolvedValue({ data: { data: [] } })
    const post = vi.spyOn(apiClient, 'post').mockResolvedValue({ data: { data: {} } })
    const patch = vi.spyOn(apiClient, 'patch').mockResolvedValue({ data: { data: {} } })
    const payload = { title: 'Analyst', department: 'Finance', company_id: 'c1' }
    await expect(api.recruitment.listOpenings()).rejects.toThrow('not available')
    await expect(api.recruitment.createOpening(payload)).rejects.toThrow('not available')
    await expect(api.recruitment.updateOpeningStatus('o1', 'paused', 'open')).rejects.toThrow('not available')
    expect(get).not.toHaveBeenCalled()
    expect(post).not.toHaveBeenCalled()
    expect(patch).not.toHaveBeenCalled()
  })

  it('does not call payroll endpoints that are not mounted', async () => {
    vi.stubEnv('MODE', 'development')
    vi.stubEnv('VITE_USE_MOCK_API', 'false')
    const { api, apiClient } = await import('@/services/api')
    const get = vi.spyOn(apiClient, 'get').mockResolvedValue({ data: { data: [] } })
    const post = vi.spyOn(apiClient, 'post').mockResolvedValue({ data: { data: {} } })
    const patch = vi.spyOn(apiClient, 'patch').mockResolvedValue({ data: { data: {} } })
    await expect(api.payroll.listPeriods()).rejects.toThrow('not available')
    await expect(api.payroll.createPeriod('2026-12')).rejects.toThrow('not available')
    await expect(api.payroll.updateLine('payroll_2026-12', 'line_staff1', { allowance: 5000 })).rejects.toThrow('not available')
    await expect(api.payroll.approvePeriod('payroll_2026-12')).rejects.toThrow('not available')
    expect(get).not.toHaveBeenCalled()
    expect(post).not.toHaveBeenCalled()
    expect(patch).not.toHaveBeenCalled()
  })

  it('does not call the unmounted staff contact details route', async () => {
    vi.stubEnv('MODE', 'development')
    vi.stubEnv('VITE_USE_MOCK_API', 'false')
    const { api, apiClient } = await import('@/services/api')
    const patch = vi.spyOn(apiClient, 'patch').mockResolvedValue({ data: { data: { updated: true } } })
    await expect(api.staff.updateContactDetails('staff-1', { address: 'Updated address' })).rejects.toThrow('not available')
    expect(patch).not.toHaveBeenCalled()
  })

  it('posts transfers to the live backend and maps the returned staff profile', async () => {
    vi.stubEnv('MODE', 'development')
    vi.stubEnv('VITE_USE_MOCK_API', 'false')
    const { api, apiClient } = await import('@/services/api')
    const post = vi.spyOn(apiClient, 'post').mockResolvedValue({ data: { data: {
      staff: { id: 's1' }, email_status: 'queued', letter_text: 'Notice',
    } } })
    vi.spyOn(apiClient, 'get').mockResolvedValue({ data: { data: {
      id: 's1', name: 'Employee', email: 'employee@example.test', role: 'staff', is_active: true,
    } } })
    const payload = {
      company_id: 'c1', unit_id: 'u1', work_location: 'Makurdi',
      department: 'Engineering', effective_date: '2026-01-01', reason: 'Transfer',
      expected_assignment: { company_id: null, unit_id: null, work_location: null },
    }
    const result = await api.staff.transfer('s1', payload, {
      id: 'hr', name: 'HR', email: 'hr@example.test', role: 'hr', is_active: true, created_at: '2026-01-01',
    })
    expect(post).toHaveBeenCalledWith('/staff/s1/transfer', {
      company_id: 'c1', unit_id: 'u1', work_location: 'Makurdi',
      department: 'Engineering', effective_date: '2026-01-01', reason: 'Transfer',
    })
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
    vi.spyOn(apiClient, 'get').mockImplementation((url: string) => {
      if (url === '/staff/s1') {
        return Promise.resolve({ data: { data: {
          id: 's1', name: 'Employee', email: 'employee@example.test', role: 'staff', is_active: true,
        } } })
      }
      return Promise.resolve({ data: { data: [], meta: { total: 0 } } })
    })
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
    expect(patch).toHaveBeenCalledWith('/users/staff-1', { role: 'hr' })
  })

  it('fetches all pages when including HR accounts in the directory', async () => {
    vi.stubEnv('MODE', 'development')
    vi.stubEnv('VITE_USE_MOCK_API', 'false')
    const { api, apiClient } = await import('@/services/api')
    const staff = Array.from({ length: 100 }, (_, index) => ({
      id: `staff-${index}`, name: `Staff ${index}`, email: 'staff@example.test', role: 'staff',
    }))
    const hrUser = { id: 'hr-1', name: 'HR', email: 'hr@example.test', role: 'hr' }
    const get = vi.spyOn(apiClient, 'get').mockImplementation((url: string) => {
      if (url === '/staff') {
        return Promise.resolve({ data: { data: staff, meta: { total: 100 } } })
      }
      if (url === '/users') {
        return Promise.resolve({ data: { data: [hrUser], meta: { total: 1 } } })
      }
      return Promise.resolve({ data: { data: [], meta: { total: 0 } } })
    })
    const result = await api.staff.list({ include_hr: true })
    expect(result).toHaveLength(101)
    expect(result[100].role).toBe('hr')
    expect(get).toHaveBeenCalledWith('/staff', { params: { page: 1, limit: 100 } })
    expect(get).toHaveBeenCalledWith('/users', { params: { role: 'hr', page: 1, limit: 100 } })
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

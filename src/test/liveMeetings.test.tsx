import React from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MeetingsPage } from '@/pages/MeetingsPage'
import { api } from '@/services/api'
import type { User } from '@/types'

const admin: User = {
  id: 'admin', name: 'Admin', email: 'admin@example.test', role: 'super_admin',
  is_active: true, created_at: '2026-01-01',
}
const staff: User = {
  id: 'staff', name: 'Employee', email: 'employee@example.test', role: 'staff',
  is_active: true, created_at: '2026-01-01',
}
let viewer = admin
vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ currentUser: viewer, allUsers: [viewer], isBackendMode: true }),
}))
vi.mock('@/contexts/NotificationContext', () => ({
  useNotifications: () => ({ refreshNotifications: vi.fn().mockResolvedValue(undefined) }),
}))

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(<QueryClientProvider client={client}><MeetingsPage /></QueryClientProvider>)
}

describe('Live meetings', () => {
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
    viewer = admin
  })

  it('creates a meeting with selected live invitees', async () => {
    vi.spyOn(api.meetings, 'list').mockResolvedValue([])
    vi.spyOn(api.staff, 'list').mockResolvedValue([admin, staff])
    const create = vi.spyOn(api.meetings, 'create').mockResolvedValue({
      meeting: {
        id: 'm1', kind: 'meeting', title: 'Planning', description: 'Details',
        starts_at: '2027-01-01T10:00:00Z', ends_at: '2027-01-01T11:00:00Z',
        organizer_id: 'admin', organizer_name: 'Admin', organizer_role: 'super_admin',
        source_company_id: '', audience: 'scoped_team', include_branch_managers: false,
        invitees: [], created_at: '2026-01-01',
      },
      notified_user_ids: ['staff'],
    })
    renderPage()
    await screen.findByRole('option', { name: 'Employee — staff' }, { timeout: 30000 })
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Planning' } })
    fireEvent.change(screen.getByLabelText('Purpose and details'), { target: { value: 'Details' } })
    fireEvent.change(screen.getByLabelText('Starts'), { target: { value: '2027-01-01T10:00' } })
    fireEvent.change(screen.getByLabelText('Ends'), { target: { value: '2027-01-01T11:00' } })
    const select = screen.getByLabelText(/Select invitees/) as HTMLSelectElement
    const option = screen.getByRole('option', { name: 'Employee — staff' }) as HTMLOptionElement
    option.selected = true
    fireEvent.change(select)
    fireEvent.click(screen.getByRole('button', { name: 'Create and notify invitees' }))
    await waitFor(() => expect(create).toHaveBeenCalledWith(expect.objectContaining({
      title: 'Planning', description: 'Details', invitee_ids: ['staff'], audience: 'scoped_team',
    }), admin))
    expect(await screen.findByText('In-app invitations created for 1 user(s).')).toBeInTheDocument()
  })

  it('lets an invited employee respond and shows loading errors', async () => {
    viewer = staff
    vi.spyOn(api.meetings, 'list').mockResolvedValue([{
      id: 'm1', kind: 'meeting', title: 'Planning', description: 'Details',
      starts_at: '2027-01-01T10:00:00Z', ends_at: '2027-01-01T11:00:00Z',
      organizer_id: 'admin', organizer_name: 'Admin', organizer_role: 'super_admin',
      source_company_id: '', audience: 'scoped_team', include_branch_managers: false,
      invitees: [{ user_id: 'staff', user_name: 'Employee', user_role: 'staff', status: 'invited' }],
      created_at: '2026-01-01',
    }])
    const respond = vi.spyOn(api.meetings, 'respond').mockRejectedValue(new Error('Already answered'))
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Accept' }))
    await waitFor(() => expect(respond).toHaveBeenCalledWith('m1', 'accepted', staff))
    expect(await screen.findByText('Already answered')).toBeInTheDocument()
    expect(screen.queryByText('Create a meeting or event')).not.toBeInTheDocument()
  })
})

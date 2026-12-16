import React from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { InboxPage } from '@/pages/InboxPage'
import { api } from '@/services/api'

const employee = {
  id: 'staff-1', name: 'Employee', email: 'employee@example.test',
  role: 'staff' as const, is_active: true, created_at: '2026-01-01',
}
vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ currentUser: employee, isBackendMode: true }),
}))

describe('Live external requests', () => {
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it('creates a tracking-only request using live request topics', async () => {
    vi.spyOn(api.messages, 'list').mockResolvedValue({
      data: [], meta: { page: 1, limit: 15, total: 0 },
    })
    vi.spyOn(api.messages, 'requestCategories').mockResolvedValue([{
      id: 'topic-1', name: 'External support', slug: 'external-support', audience: 'external',
    }])
    vi.spyOn(api.messages, 'requestRouting').mockResolvedValue({ companies: [], units: [], staff: [] })
    vi.spyOn(api.websites, 'list').mockResolvedValue([])
    vi.spyOn(api.categories, 'list').mockResolvedValue([])
    vi.spyOn(api.staff, 'list').mockResolvedValue([])
    const create = vi.spyOn(api.messages, 'createExternalRequest').mockResolvedValue({
      message_id: 'm1', status: 'new',
    })
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={client}><MemoryRouter><InboxPage /></MemoryRouter></QueryClientProvider>)
    const button = await screen.findByRole('button', { name: 'New External Request' })
    await waitFor(() => expect(button).toBeEnabled())
    fireEvent.click(button)
    fireEvent.change(screen.getByPlaceholderText(/For example: UBA/), { target: { value: 'Terminal issue' } })
    fireEvent.change(screen.getByPlaceholderText(/Describe the issue/), { target: { value: 'Needs follow-up' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create Tracking Record' }))
    await waitFor(() => expect(create).toHaveBeenCalledWith(expect.objectContaining({
      category_id: 'topic-1', organization_name: 'UBA', subject: 'Terminal issue', message: 'Needs follow-up',
    }), employee))
    await waitFor(() => expect(screen.getByLabelText('Message source')).toHaveValue('external'))
  })

  it('routes an internal request to an eligible live staff member', async () => {
    vi.spyOn(api.messages, 'list').mockResolvedValue({ data: [], meta: { page: 1, limit: 15, total: 0 } })
    vi.spyOn(api.messages, 'requestCategories').mockResolvedValue([{
      id: 'topic-1', name: 'Internal support', slug: 'support', audience: 'internal',
    }])
    vi.spyOn(api.messages, 'requestRouting').mockResolvedValue({
      companies: [{ id: 'c1', name: 'Company' }],
      units: [{ id: 'u1', name: 'Branch', company_id: 'c1' }],
      staff: [
        { id: 's1', name: 'Responder', job_title: 'Officer', company_id: 'c1', unit_id: 'u1' },
        { id: 's2', name: 'Other', job_title: null, company_id: 'c1', unit_id: 'u2' },
      ],
    })
    vi.spyOn(api.websites, 'list').mockResolvedValue([])
    vi.spyOn(api.categories, 'list').mockResolvedValue([])
    vi.spyOn(api.staff, 'list').mockResolvedValue([])
    const create = vi.spyOn(api.messages, 'createInternalRequest').mockResolvedValue({
      message_id: 'm1', status: 'assigned',
    })
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={client}><MemoryRouter><InboxPage /></MemoryRouter></QueryClientProvider>)
    const button = await screen.findByRole('button', { name: 'New Internal Request' })
    await waitFor(() => expect(button).toBeEnabled())
    fireEvent.click(button)
    fireEvent.change(screen.getByDisplayValue('Company'), { target: { value: 'unit:u1' } })
    expect(screen.getByRole('option', { name: 'Responder · Officer' })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: 'Other' })).not.toBeInTheDocument()
    fireEvent.change(screen.getByDisplayValue('Select a staff member...'), { target: { value: 's1' } })
    fireEvent.change(screen.getByPlaceholderText('Briefly describe the request'), { target: { value: 'Help' } })
    fireEvent.change(screen.getByPlaceholderText('Include the context and action needed.'), { target: { value: 'Details' } })
    fireEvent.submit(screen.getByPlaceholderText('Briefly describe the request').closest('form')!)
    await waitFor(() => expect(create).toHaveBeenCalledWith({
      category_id: 'topic-1', target_unit_id: 'unit:u1', assignee_id: 's1', subject: 'Help', message: 'Details',
    }, employee))
    await waitFor(() => expect(screen.getByLabelText('Message source')).toHaveValue('internal'))
  })
})

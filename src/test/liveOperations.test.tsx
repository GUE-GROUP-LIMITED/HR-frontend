import React from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { LiveGroupOperationsPage } from '@/pages/LiveGroupOperationsPage'
import { api, apiClient } from '@/services/api'

const item = {
  id: 'item-1', entity_id: 'unit:branch', title: 'Review equipment',
  workstream: 'Support', description: 'Check the equipment', status: 'open' as const,
  due_at: null,
}

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={client}><LiveGroupOperationsPage /></QueryClientProvider>)
}

describe('Live operations', () => {
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it('creates directory-backed work and updates status with its expected value', async () => {
    vi.spyOn(api.organization, 'list').mockResolvedValue({
      companies: [{ id: 'company', name: 'Company', is_active: true }],
      units: [{ id: 'branch', name: 'Branch', company_id: 'company', is_active: true }],
      locations: [],
    })
    vi.spyOn(api.operations, 'list').mockResolvedValue([item])
    const create = vi.spyOn(api.operations, 'create').mockResolvedValue(item)
    const update = vi.spyOn(api.operations, 'updateStatus').mockResolvedValue(item)
    renderPage()

    expect(await screen.findByText('Review equipment')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Company or unit'), { target: { value: 'company:company' } })
    expect(screen.getByText('Review equipment')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Update status for Review equipment'), { target: { value: 'needs_review' } })
    await waitFor(() => expect(update).toHaveBeenCalledWith('item-1', 'needs_review', 'open'))

    fireEvent.click(screen.getByRole('button', { name: 'Add work item' }))
    fireEvent.change(screen.getByLabelText('Company or operating unit'), { target: { value: 'unit:branch' } })
    fireEvent.change(screen.getByLabelText('Work item'), { target: { value: 'New task' } })
    fireEvent.change(screen.getByLabelText('Workstream'), { target: { value: 'Support' } })
    fireEvent.change(screen.getByLabelText('Summary'), { target: { value: 'Check issue' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create work item' }))
    await waitFor(() => expect(create).toHaveBeenCalledWith({
      entity_id: 'unit:branch', title: 'New task', workstream: 'Support',
      description: 'Check issue', due_at: null,
    }))
  })

  it('shows loading errors rather than demo data', async () => {
    vi.spyOn(api.organization, 'list').mockRejectedValue(new Error('Unavailable'))
    vi.spyOn(api.operations, 'list').mockRejectedValue(new Error('Unavailable'))
    renderPage()
    expect(await screen.findByRole('alert')).toHaveTextContent('Unable to load')
    expect(screen.queryByText('Review equipment')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add work item' })).toBeDisabled()
  })

  it('fetches all pages and sends a guarded status update', async () => {
    const get = vi.spyOn(apiClient, 'get')
      .mockResolvedValueOnce({ data: { data: [item], meta: { total: 2 } } })
      .mockResolvedValueOnce({ data: { data: [{ ...item, id: 'item-2' }], meta: { total: 2 } } })
    const patch = vi.spyOn(apiClient, 'patch').mockResolvedValue({ data: { data: item } })
    expect(await api.operations.list()).toHaveLength(2)
    expect(get).toHaveBeenNthCalledWith(2, '/operations/work-items', { params: { page: 2, limit: 100 } })
    await api.operations.updateStatus('item-1', 'completed', 'open')
    expect(patch).toHaveBeenCalledWith('/operations/work-items/item-1', {
      status: 'completed', expected_status: 'open',
    })
  })
})

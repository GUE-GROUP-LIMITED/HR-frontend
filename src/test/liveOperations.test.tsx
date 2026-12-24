import React from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { LiveGroupOperationsPage } from '@/pages/LiveGroupOperationsPage'
import { api, apiClient } from '@/services/api'

const item = {
  id: 'item-1', entity_id: 'branch', title: 'Review equipment',
  description: 'Check the equipment', status: 'open' as const, priority: 'medium' as const,
  due_at: null, assigned_to: null,
}
const entity = {
  id: 'branch', name: 'Branch', type: 'operating_unit' as const, sector: '', status: 'active' as const,
  domains: [], description: '', operatingAreas: [], is_active: true,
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

  it('creates entity-backed work and updates status using mounted operations routes', async () => {
    vi.spyOn(api.operations, 'listEntities').mockResolvedValue([entity])
    vi.spyOn(api.operations, 'list').mockResolvedValue([item])
    const create = vi.spyOn(api.operations, 'create').mockResolvedValue(item)
    const update = vi.spyOn(api.operations, 'updateStatus').mockResolvedValue(item)
    renderPage()

    expect(await screen.findByText('Review equipment')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Entity filter'), { target: { value: 'branch' } })
    expect(screen.getByText('Review equipment')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Update status for Review equipment'), { target: { value: 'in_progress' } })
    await waitFor(() => expect(update).toHaveBeenCalledWith('item-1', 'in_progress'))

    fireEvent.click(screen.getByRole('button', { name: 'Add work item' }))
    fireEvent.change(screen.getByLabelText('Entity', { selector: 'select' }), { target: { value: 'branch' } })
    fireEvent.change(screen.getByLabelText('Work item'), { target: { value: 'New task' } })
    fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'Check issue' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create work item' }))
    await waitFor(() => expect(create).toHaveBeenCalledWith({
      entity_id: 'branch', title: 'New task', description: 'Check issue', priority: 'medium', due_at: null,
    }))
  })

  it('shows loading errors rather than demo data', async () => {
    vi.spyOn(api.operations, 'listEntities').mockRejectedValue(new Error('Unavailable'))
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
    await api.operations.updateStatus('item-1', 'completed')
    expect(patch).toHaveBeenCalledWith('/operations/work-items/item-1', { status: 'completed' })
  })
})

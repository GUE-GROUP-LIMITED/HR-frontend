import React from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { LiveRecruitmentPage } from '@/pages/LiveRecruitmentPage'
import { api } from '@/services/api'

describe('Live recruitment openings', () => {
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it('creates openings from the live company directory and updates status', async () => {
    vi.spyOn(api.organization, 'list').mockResolvedValue({
      companies: [{ id: 'c1', name: 'Company', is_active: true }],
      units: [], locations: [],
    })
    vi.spyOn(api.recruitment, 'listOpenings').mockResolvedValue([{
      id: 'o1', title: 'Engineer', department: 'Engineering', companyId: 'c1', status: 'open',
    }])
    const create = vi.spyOn(api.recruitment, 'createOpening').mockResolvedValue({
      id: 'o2', title: 'Analyst', department: 'Finance', companyId: 'c1', status: 'open',
    })
    const update = vi.spyOn(api.recruitment, 'updateOpeningStatus').mockResolvedValue({
      id: 'o1', title: 'Engineer', department: 'Engineering', companyId: 'c1', status: 'paused',
    })
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={client}><LiveRecruitmentPage /></QueryClientProvider>)
    await screen.findByRole('option', { name: 'Company' }, { timeout: 30000 })
    expect(screen.getByText(/Candidate applications and onboarding are not yet available/)).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Job title'), { target: { value: 'Analyst' } })
    fireEvent.change(screen.getByLabelText('Department'), { target: { value: 'Finance' } })
    fireEvent.change(screen.getByLabelText('Company'), { target: { value: 'c1' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create opening' }))
    await waitFor(() => expect(create).toHaveBeenCalledWith({
      title: 'Analyst', department: 'Finance', company_id: 'c1',
    }))
    const status = await screen.findByLabelText('Status for Engineer', {}, { timeout: 30000 })
    fireEvent.change(status, { target: { value: 'paused' } })
    await waitFor(() => expect(update).toHaveBeenCalledWith('o1', 'paused', 'open'))
  })
})

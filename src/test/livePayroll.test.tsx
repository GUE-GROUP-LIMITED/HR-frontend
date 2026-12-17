import React from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { LivePayrollPage } from '@/pages/LivePayrollPage'
import { api } from '@/services/api'

const admin = {
  id: 'admin', name: 'Admin', email: 'admin@example.test',
  role: 'super_admin' as const, is_active: true, created_at: '2026-01-01',
}
vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ currentUser: admin }),
}))

describe('Live payroll', () => {
  afterEach(() => cleanup())

  it('creates a period and applies salary adjustments', async () => {
    vi.spyOn(api.payroll, 'listPeriods').mockResolvedValue([{
      id: 'payroll_2026-12', period: '2026-12', status: 'draft',
      created_at: '2026-12-01', group_approved_at: null, approved_by: null,
      lines: [{
        id: 'line_staff1', staff_id: 'staff1', staff_name: 'Employee',
        company_id: 'c1', unit_id: 'u1', work_location: 'Makurdi',
        department: 'Operations', job_title: 'Officer', qualification: 'SSCE',
        basic_salary: 25000, deduction: 0, backlog: 0, allowance: 0,
        net_salary: 25000, bank_name: 'UBA', account_last_four: '7890',
      }],
    }])
    const update = vi.spyOn(api.payroll, 'updateLine').mockResolvedValue({
      id: 'payroll_2026-12', period: '2026-12', status: 'draft',
      created_at: '2026-12-01', group_approved_at: null, approved_by: null,
      lines: [],
    })
    const approve = vi.spyOn(api.payroll, 'approvePeriod').mockResolvedValue({
      id: 'payroll_2026-12', period: '2026-12', status: 'group_approved',
      created_at: '2026-12-01', group_approved_at: '2026-12-16', approved_by: 'admin',
      lines: [],
    })
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={client}><LivePayrollPage /></QueryClientProvider>)
    await screen.findByText('Employee')
    fireEvent.change(screen.getByLabelText('Employee allowance'), { target: { value: '5000' } })
    await waitFor(() => expect(update).toHaveBeenCalledWith(
      'payroll_2026-12', 'line_staff1', { allowance: 5000 }
    ))
    fireEvent.click(screen.getByRole('button', { name: 'Give final approval' }))
    await waitFor(() => expect(approve).toHaveBeenCalledWith('payroll_2026-12'))
  })
})

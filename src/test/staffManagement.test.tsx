import React from 'react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AuthProvider, useAuth } from '@/contexts/AuthContext'
import { StaffManagementPage } from '@/pages/StaffManagementPage'
import { api } from '@/services/api'
import { MockApiService } from '@/services/mockAdapter'
import { GROUP_HEAD_DEMO_USER, WORKBOOK_STAFF_DIRECTORY } from '@/services/operationsData'

const staff = WORKBOOK_STAFF_DIRECTORY.find((user) => user.id === 'workbook-staff-13')!

const DemoUserSwitcher = () => {
  const { currentUser, switchUser } = useAuth()
  return (
    <div>
      <button onClick={() => switchUser(GROUP_HEAD_DEMO_USER.id)}>Switch to GMD</button>
      <button onClick={() => switchUser(staff.id)}>Switch to staff</button>
      <output data-testid="active-role">{currentUser.role}</output>
      <StaffManagementPage />
    </div>
  )
}

describe('Staff details and access', () => {
  beforeEach(() => {
    localStorage.clear()
    MockApiService.resetData()
  })

  afterEach(cleanup)

  it('opens a staff profile and saves scoped access and duties for the demo persona', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={client}>
        <AuthProvider><DemoUserSwitcher /></AuthProvider>
      </QueryClientProvider>
    )

    fireEvent.click(screen.getByRole('button', { name: 'Switch to GMD' }))
    fireEvent.click(await screen.findByRole('button', { name: staff.name }))
    expect(screen.getByText('Staff details')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Update information' }))
    fireEvent.change(screen.getByLabelText('Access role'), { target: { value: 'branch_manager' } })
    fireEvent.change(screen.getByLabelText(/Additional duties \(one per line\)/), {
      target: { value: 'Customer Support' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await screen.findByText('Staff profile updated.', {}, { timeout: 15000 })
    await waitFor(async () => {
      const updated = (await api.staff.list()).find((user) => user.id === staff.id)
      expect(updated?.role).toBe('branch_manager')
      expect(updated?.additional_roles).toEqual(['Customer Support'])
    })
    fireEvent.click(screen.getByRole('button', { name: 'Switch to staff' }))
    expect(screen.getByTestId('active-role')).toHaveTextContent('branch_manager')
  }, 60000)
})

import React from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import '@testing-library/jest-dom/vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { ProfilePage } from '@/pages/ProfilePage'

const { updateProfile, forgotPassword, getPayrollBankDetails, updatePayrollBankDetails } = vi.hoisted(() => ({
  updateProfile: vi.fn(),
  forgotPassword: vi.fn(),
  getPayrollBankDetails: vi.fn(),
  updatePayrollBankDetails: vi.fn(),
}))

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    currentUser: { id: 'user-1', name: 'Old Name', phone: '123', email: 'user@example.test' },
    isBackendMode: true,
    updateProfile,
  }),
}))

vi.mock('@/services/api', () => ({
  api: { auth: { forgotPassword, getPayrollBankDetails, updatePayrollBankDetails } },
}))

describe('My profile', () => {
  beforeEach(() => {
    updateProfile.mockReset()
    forgotPassword.mockReset()
    getPayrollBankDetails.mockReset().mockResolvedValue(null)
    updatePayrollBankDetails.mockReset()
  })

  it('saves trimmed profile details and permits clearing the phone number', async () => {
    updateProfile.mockResolvedValue(undefined)
    render(<ProfilePage />)
    fireEvent.change(screen.getByLabelText('Display name'), { target: { value: '  New Name  ' } })
    fireEvent.change(screen.getByLabelText('Phone number'), { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(updateProfile).toHaveBeenCalledWith({ name: 'New Name', phone: null }))
    expect(await screen.findByRole('status')).toHaveTextContent('Profile updated')
  })

  it('reports save errors and requests a password reset for the signed-in email', async () => {
    updateProfile.mockRejectedValue(new Error('Save failed'))
    forgotPassword.mockResolvedValue(undefined)
    render(<ProfilePage />)
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Save failed')
    fireEvent.click(screen.getByRole('button', { name: 'Send password reset link' }))
    await waitFor(() => expect(forgotPassword).toHaveBeenCalledWith('user@example.test'))
    expect(await screen.findByRole('status')).toHaveTextContent('password reset email')
  })

  it('saves bank details with password confirmation and shows only the final digits', async () => {
    updatePayrollBankDetails.mockResolvedValue({
      bank_name: 'Demo Bank', account_holder: 'Test Person', account_last_four: '1234',
    })
    render(<ProfilePage />)
    await screen.findByLabelText('Bank name')
    fireEvent.change(screen.getByLabelText('Bank name'), { target: { value: 'Demo Bank' } })
    fireEvent.change(screen.getByLabelText('Account holder name'), { target: { value: 'Test Person' } })
    fireEvent.change(screen.getByLabelText('Account number'), { target: { value: '0000001234' } })
    fireEvent.change(screen.getByLabelText('Confirm your password'), { target: { value: 'test-password' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save bank details' }))
    await waitFor(() => expect(updatePayrollBankDetails).toHaveBeenCalledWith({
      bank_name: 'Demo Bank', account_holder: 'Test Person',
      account_number: '0000001234', password: 'test-password',
    }))
    expect(await screen.findByText('Current account ends in 1234.')).toBeInTheDocument()
    expect(screen.getByLabelText('New account number')).toHaveValue('')
    expect(screen.getByLabelText('Confirm your password')).toHaveValue('')
  })

  it('surfaces bank-detail loading errors and can retry', async () => {
    getPayrollBankDetails.mockRejectedValueOnce(new Error('Details unavailable')).mockResolvedValueOnce(null)
    render(<ProfilePage />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Details unavailable')
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(await screen.findByLabelText('Bank name')).toBeInTheDocument()
  })
})

import React from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import '@testing-library/jest-dom/vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { ProfilePage } from '@/pages/ProfilePage'

const { updateProfile, forgotPassword } = vi.hoisted(() => ({
  updateProfile: vi.fn(),
  forgotPassword: vi.fn(),
}))

const backendUser = {
  id: 'user-1', name: 'Old Name', phone: '123', email: 'user@example.test',
  department: 'People',
}

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    currentUser: backendUser,
    isBackendMode: true,
    updateProfile,
  }),
}))

vi.mock('@/services/api', () => ({
  api: { auth: { forgotPassword } },
}))

describe('My profile', () => {
  beforeEach(() => {
    updateProfile.mockReset()
    forgotPassword.mockReset()
  })

  it('shows read-only account details in backend mode', () => {
    render(<ProfilePage />)
    expect(screen.getByText('Old Name')).toBeInTheDocument()
    expect(screen.getByText('user@example.test')).toBeInTheDocument()
    expect(screen.getByText('People')).toBeInTheDocument()
    expect(screen.queryByLabelText('Display name')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Save changes' })).not.toBeInTheDocument()
  })

  it('requests a password reset for the signed-in email', async () => {
    forgotPassword.mockResolvedValue(undefined)
    render(<ProfilePage />)
    fireEvent.click(screen.getByRole('button', { name: 'Send password reset link' }))
    await waitFor(() => expect(forgotPassword).toHaveBeenCalledWith('user@example.test'))
    expect(await screen.findByRole('status')).toHaveTextContent('password reset email')
  })

  it('reports password reset errors', async () => {
    forgotPassword.mockRejectedValue(new Error('Reset failed'))
    render(<ProfilePage />)
    fireEvent.click(screen.getByRole('button', { name: 'Send password reset link' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Reset failed')
  })
})

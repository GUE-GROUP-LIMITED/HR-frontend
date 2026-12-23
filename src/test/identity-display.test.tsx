import React from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import '@testing-library/jest-dom/vitest'
import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { Sidebar } from '@/components/layout/Sidebar'
import { TopNavbar } from '@/components/layout/TopNavbar'

const { auth } = vi.hoisted(() => ({
  auth: {
    currentUser: {
      id: 'user-1', name: '  Ernest Chia  ', email: 'ernest@example.test',
      role: 'super_admin', is_active: true,
    },
    role: 'super_admin',
    isBackendMode: true,
    allUsers: [],
    switchUser: vi.fn(),
    logout: vi.fn(),
  },
}))

vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => auth }))
vi.mock('@/contexts/NotificationContext', () => ({
  useNotifications: () => ({
    notifications: [], unreadCount: 0, markAsRead: vi.fn(), markAllAsRead: vi.fn(),
  }),
}))
vi.mock('@tanstack/react-query', () => ({ useQuery: () => ({ data: [] }) }))

describe('Signed-in identity display', () => {
  beforeEach(() => {
    auth.isBackendMode = true
  })

  it('shows the first name without the role in the live header or profile card', () => {
    render(<MemoryRouter><TopNavbar onOpenSimulator={vi.fn()} /><Sidebar onOpenSimulator={vi.fn()} /></MemoryRouter>)
    const header = screen.getByRole('banner')
    expect(within(header).getByText('Ernest')).toBeInTheDocument()
    expect(within(header).queryByText(/super.admin/i)).not.toBeInTheDocument()
    expect(within(screen.getByRole('link', { name: 'My profile' })).queryByText(/super.admin/i)).not.toBeInTheDocument()
  })

  it('retains the role selector for demo personas', () => {
    auth.isBackendMode = false
    render(<MemoryRouter><TopNavbar onOpenSimulator={vi.fn()} /></MemoryRouter>)
    expect(screen.getByRole('button', { name: /role:\s*super admin/i })).toBeInTheDocument()
  })
})

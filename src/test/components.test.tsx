import React from 'react'
import { describe, it, expect, vi } from 'vitest'
import '@testing-library/jest-dom/vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Avatar } from '@/components/ui/avatar'
import { SlaGauge } from '@/components/dashboard/SlaGauge'
import { TopNavbar } from '@/components/layout/TopNavbar'

const { markAllAsRead, markAsRead, notificationState } = vi.hoisted(() => ({
  markAllAsRead: vi.fn(),
  markAsRead: vi.fn().mockResolvedValue(undefined),
  notificationState: { items: [] as Array<{
    id: string; title: string; message: string; type: 'info'; link: string;
    is_read: boolean; created_at: string
  }> },
}))

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    currentUser: { id: 'test-user', role: 'hr' },
    role: 'hr',
    allUsers: [],
    switchUser: vi.fn(),
    isBackendMode: false,
  }),
}))

vi.mock('@/contexts/NotificationContext', () => ({
  useNotifications: () => ({
    notifications: notificationState.items,
    unreadCount: 1,
    markAsRead,
    markAllAsRead,
  }),
}))

describe('GUE HR UI Components', () => {
  describe('Badge component', () => {
    it('renders with children text', () => {
      render(<Badge>Test Badge</Badge>)
      expect(screen.getByText('Test Badge')).toBeInTheDocument()
    })

    it('applies variant styling', () => {
      const { container } = render(<Badge variant="success">Active</Badge>)
      expect(container.firstChild).toHaveClass('bg-emerald-50')
    })
  })

  describe('Button component', () => {
    it('renders button with text and triggers onClick', () => {
      const handleClick = vi.fn()
      render(<Button onClick={handleClick}>Click Me</Button>)

      const btn = screen.getByRole('button', { name: /click me/i })
      expect(btn).toBeInTheDocument()
      fireEvent.click(btn)
      expect(handleClick).toHaveBeenCalledTimes(1)
    })

    it('respects disabled prop', () => {
      const handleClick = vi.fn()
      render(
        <Button disabled onClick={handleClick}>
          Disabled Button
        </Button>
      )

      const btn = screen.getByRole('button', { name: /disabled button/i })
      expect(btn).toBeDisabled()
      fireEvent.click(btn)
      expect(handleClick).not.toHaveBeenCalled()
    })
  })

  describe('Avatar component', () => {
    it('renders initials when no src image is given', () => {
      render(<Avatar fallback="Elena Rostova" />)
      expect(screen.getByText('ER')).toBeInTheDocument()
    })
  })

  describe('SlaGauge component', () => {
    it('renders score text and benchmark comparison', () => {
      render(<SlaGauge score={94.2} lastMonthScore={85.8} />)
      expect(screen.getAllByText('94.2%').length).toBeGreaterThanOrEqual(1)
      expect(screen.getByText('85.8%')).toBeInTheDocument()
      expect(screen.getByText(/higher than corporate benchmark/i)).toBeInTheDocument()
    })

    describe('Notifications dropdown', () => {
      it('closes on an outside click but keeps inside actions and the bell toggle working', () => {
        const onOpenSimulator = vi.fn()
        render(<MemoryRouter><TopNavbar onOpenSimulator={onOpenSimulator} /></MemoryRouter>)

        const bell = screen.getByRole('button', { name: 'Notifications' })
        fireEvent.click(bell)
        expect(bell).toHaveAttribute('aria-expanded', 'true')

        fireEvent.click(screen.getByRole('button', { name: 'Mark all read' }))
        expect(markAllAsRead).toHaveBeenCalled()
        expect(screen.getByText('Live Notifications')).toBeInTheDocument()

        fireEvent.click(screen.getByRole('button', { name: 'Test Intake API' }))
        expect(onOpenSimulator).toHaveBeenCalled()
        expect(screen.queryByText('Live Notifications')).not.toBeInTheDocument()
        expect(bell).toHaveAttribute('aria-expanded', 'false')

        fireEvent.click(bell)
        expect(screen.getByText('Live Notifications')).toBeInTheDocument()
        fireEvent.click(bell)
        expect(screen.queryByText('Live Notifications')).not.toBeInTheDocument()
      })

      it('opens a meeting from its notification', () => {
        notificationState.items = [{
          id: 'n1', title: 'Meeting invitation', message: 'Please attend', type: 'info',
          link: '/meetings?meeting=m1', is_read: false, created_at: '2026-01-01',
        }]
        const Location = () => <span>{useLocation().pathname}</span>
        render(<MemoryRouter><TopNavbar onOpenSimulator={vi.fn()} /><Location /></MemoryRouter>)
        fireEvent.click(screen.getByRole('button', { name: 'Notifications' }))
        fireEvent.click(screen.getByRole('button', { name: /Meeting invitation/ }))
        expect(screen.getByText('/meetings')).toBeInTheDocument()
        expect(markAsRead).toHaveBeenCalledWith('n1')
        notificationState.items = []
      })
    })
  })
})

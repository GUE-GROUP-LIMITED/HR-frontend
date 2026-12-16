import React, { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Bell,
  Calendar,
  Send,
  UserCheck,
  ChevronDown,
  ExternalLink,
  CheckCircle2,
  AlertTriangle,
  Info,
} from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { useNotifications } from '@/contexts/NotificationContext'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { timeAgo } from '@/lib/utils'
import { UserRole } from '@/types'

interface TopNavbarProps {
  onOpenSimulator: () => void
}

export const TopNavbar: React.FC<TopNavbarProps> = ({ onOpenSimulator }) => {
  const navigate = useNavigate()
  const { currentUser, role, switchRole, allUsers, switchUser, isBackendMode } = useAuth()
  const { notifications, unreadCount, markAsRead, markAllAsRead } = useNotifications()
  const [showRoleMenu, setShowRoleMenu] = useState(false)
  const [showNotifications, setShowNotifications] = useState(false)
  const notificationsRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!showNotifications) return

    const handleOutsideClick = (event: MouseEvent) => {
      if (event.target instanceof Node && !notificationsRef.current?.contains(event.target)) {
        setShowNotifications(false)
      }
    }

    document.addEventListener('click', handleOutsideClick)
    return () => document.removeEventListener('click', handleOutsideClick)
  }, [showNotifications])

  return (
    <header className="h-16 bg-gue-paper/95 backdrop-blur-md border-t-[3px] border-t-gue-red border-b border-b-gue-cream sticky top-0 z-30 px-6 flex items-center justify-between">
      {/* Left: Breadcrumbs / Title */}
      <div className="flex items-center gap-3">
        <div className="h-2 w-2 rounded-full bg-gue-red animate-pulse"></div>
        <span className="text-xs font-semibold text-slate-400">GUE Group</span>
        <span className="text-slate-300">/</span>
        <h1 className="text-sm font-bold text-slate-800">GUE Group Operations Hub</h1>
      </div>

      {/* Right controls */}
      <div className="flex items-center gap-3">
        {isBackendMode ? (
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700 shadow-2xs">
            <UserCheck className="h-3.5 w-3.5 text-emerald-600" />
            <span>Signed in as</span>
            <span className="bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-md font-bold uppercase text-[10px]">
              {currentUser.name.trim().split(/\s+/)[0] || 'User'}
            </span>
          </div>
        ) : (
          <div className="relative">
            <button
              onClick={() => setShowRoleMenu(!showRoleMenu)}
              className="flex items-center gap-2 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 transition-all text-xs font-semibold text-slate-700 shadow-2xs"
            >
              <UserCheck className="h-3.5 w-3.5 text-emerald-600" />
              <span>Role:</span>
              <span className="bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-md font-bold uppercase text-[10px]">
                {role.replace('_', ' ')}
              </span>
              <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
            </button>

            {showRoleMenu && (
              <div className="absolute right-0 mt-2 w-72 max-h-[75vh] overflow-y-auto rounded-2xl bg-white border border-slate-200 shadow-floating p-2 z-50">
                <p className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Switch Test Persona & Role
                </p>
                <div className="space-y-1">
                  {allUsers.map((u) => (
                    <button
                      key={u.id}
                      onClick={() => {
                        switchUser(u.id)
                        setShowRoleMenu(false)
                      }}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs text-left transition-colors ${
                        currentUser.id === u.id
                          ? 'bg-emerald-50 text-emerald-900 font-semibold'
                          : 'hover:bg-slate-50 text-slate-700'
                      }`}
                    >
                      <Avatar src={u.avatar} fallback={u.name} size="sm" />
                      <div className="overflow-hidden flex-1">
                        <p className="truncate font-semibold">{u.name}</p>
                        <p className="text-[10px] text-slate-500">
                          {u.job_title || u.role.replace('_', ' ')}
                        </p>
                        {u.additional_roles?.map((additionalRole) => (
                          <p key={additionalRole} className="truncate text-[10px] text-emerald-700">
                            Additional demo role: {additionalRole}
                          </p>
                        ))}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Date display matching VertexLab style */}
        <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-xl border border-slate-200/70 bg-white text-xs font-medium text-slate-600">
          <Calendar className="h-3.5 w-3.5 text-slate-400" />
          <span>4 Nov 2026</span>
        </div>

        {/* Public Intake Simulator Button */}
        <Button
          variant="outline"
          size="sm"
          onClick={onOpenSimulator}
          className="hidden sm:flex items-center gap-1.5 border-gue-cream text-gue-navy hover:bg-white bg-white/50"
        >
          <Send className="h-3.5 w-3.5" />
          <span>Test Intake API</span>
        </Button>

        {/* Notification Bell */}
        <div className="relative" ref={notificationsRef}>
          <button
            onClick={() => setShowNotifications(!showNotifications)}
            className="relative p-2 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-600 transition-colors"
            title="Notifications"
            aria-label="Notifications"
            aria-expanded={showNotifications}
          >
            <Bell className="h-4 w-4" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 h-4 w-4 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center animate-pulse">
                {unreadCount}
              </span>
            )}
          </button>

          {/* Notifications Panel */}
          {showNotifications && (
            <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl bg-white border border-slate-200 shadow-floating p-4 z-50">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <h4 className="text-xs font-bold text-slate-900">Live Notifications</h4>
                  {unreadCount > 0 && (
                    <Badge variant="destructive" className="text-[10px] py-0 px-1.5">
                      {unreadCount} new
                    </Badge>
                  )}
                </div>
                {unreadCount > 0 && (
                  <button
                    onClick={markAllAsRead}
                    className="text-[11px] font-medium text-emerald-600 hover:underline"
                  >
                    Mark all read
                  </button>
                )}
              </div>

              <div className="max-h-80 overflow-y-auto mt-2 space-y-2 pr-1">
                {notifications.length === 0 ? (
                  <p className="text-xs text-slate-400 py-6 text-center">No notifications yet</p>
                ) : (
                  notifications.map((n) => (
                    <button
                      type="button"
                      key={n.id}
                      onClick={() => {
                        void markAsRead(n.id).catch((error) => console.error('Failed to mark notification read:', error))
                        if (n.link?.startsWith('/') && !n.link.startsWith('//')) {
                          navigate(n.link)
                          setShowNotifications(false)
                        }
                      }}
                      className={`w-full text-left p-2.5 rounded-xl border text-xs cursor-pointer transition-colors ${
                        n.is_read
                          ? 'bg-slate-50/60 border-slate-100 text-slate-600'
                          : 'bg-emerald-50/50 border-emerald-100 text-slate-900 font-medium'
                      }`}
                    >
                      <div className="flex items-start gap-2">
                        {n.type === 'urgent' ? (
                          <AlertTriangle className="h-4 w-4 text-rose-500 shrink-0 mt-0.5" />
                        ) : n.type === 'success' ? (
                          <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                        ) : (
                          <Info className="h-4 w-4 text-blue-500 shrink-0 mt-0.5" />
                        )}
                        <div className="flex-1">
                          <p className="font-bold text-xs">{n.title}</p>
                          <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                            {n.message}
                          </p>
                          <span className="text-[10px] text-slate-400 mt-1 block">
                            {timeAgo(n.created_at)}
                          </span>
                        </div>
                      </div>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  )
}


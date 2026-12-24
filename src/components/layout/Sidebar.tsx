import React from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  LayoutDashboard,
  Inbox,
  Users,
  Activity,
  Globe,
  Layers,
  ShieldCheck,
  FileText,
  Search,
  Sparkles,
  ChevronRight,
  LogOut,
  Send,
  SlidersHorizontal,
  Briefcase,
  Wallet,
  CalendarDays,
  ClipboardList,
  Store,
  Truck,
  ShoppingBag,
} from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { useNotifications } from '@/contexts/NotificationContext'
import { Avatar } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
import { api, OPERATIONS_BACKEND_ENABLED } from '@/services/api'
import { hasPermission } from '@/lib/access'

interface SidebarProps {
  onOpenSimulator: () => void
}

export const Sidebar: React.FC<SidebarProps> = ({ onOpenSimulator }) => {
  const { currentUser, role, logout, isBackendMode } = useAuth()
  const { unreadCount } = useNotifications()
  const navigate = useNavigate()
  const canAccessPayroll = hasPermission(currentUser, 'view_payroll')
  const canAccessStaff = hasPermission(currentUser, 'view_staff')
  const canAccessOperations = hasPermission(currentUser, 'view_operations')
  const canAccessMonitoring = hasPermission(currentUser, 'view_monitoring')
  const { data: posDashboard } = useQuery({
    queryKey: ['pos-dashboard', currentUser.id],
    queryFn: () => api.pos.dashboard(currentUser),
    enabled: !isBackendMode,
  })
  const canAccessPos = !isBackendMode && (posDashboard?.outlets.length ?? 0) > 0
  const { data: logisticsDashboard } = useQuery({
    queryKey: ['logistics-dashboard', currentUser.id],
    queryFn: () => api.logistics.dashboard(currentUser),
    enabled: !isBackendMode,
  })
  const canAccessLogistics = !isBackendMode && (logisticsDashboard?.outlets.length ?? 0) > 0
  const { data: webOrdersDashboard } = useQuery({
    queryKey: ['web-orders-dashboard', currentUser.id],
    queryFn: () => api.webOrders.dashboard(currentUser),
    enabled: !isBackendMode,
  })
  const canAccessWebOrders = !isBackendMode && (webOrdersDashboard?.outlets.length ?? 0) > 0
  const { data: websites } = useQuery({
    queryKey: ['websites'],
    queryFn: () => api.websites.list(),
  })

  return (
    <aside aria-label="Main sidebar" tabIndex={0} className="w-64 shrink-0 bg-white border-r border-gue-cream flex flex-col justify-between h-screen sticky top-0 z-40 select-none overflow-y-auto overscroll-contain">
      {/* Top Branding & Search */}
      <div className="p-5 pb-2">
        {/* Logo */}
        <div className="flex items-center gap-2 px-1 mb-6">
          <img src="/gue-logo.png" alt="" className="h-11 w-14 shrink-0 object-contain" />
          <div>
            <div className="flex items-center gap-1.5">
              <span className="font-extrabold text-xl tracking-tight text-gue-navy">GUE</span>
              <span className="font-bold text-xl text-gue-red">Group</span>
            </div>
            <p className="text-[9px] uppercase font-semibold tracking-wide text-slate-400 whitespace-nowrap">
              Operations Hub
            </p>
          </div>
        </div>

        {/* Search Bar matching inspo */}
        <div className="relative mb-6">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search hub..."
            onClick={() => navigate('/inbox')}
            className="w-full bg-slate-50 border border-slate-200/80 rounded-xl pl-9 pr-8 py-2 text-xs text-slate-700 placeholder:text-slate-400 focus:outline-none focus:border-gue-red focus:bg-white transition-all cursor-pointer"
            readOnly
          />
          <span className="absolute right-2.5 top-2.5 text-[10px] font-mono text-slate-400 bg-slate-200/60 px-1.5 py-0.5 rounded">
            ⌘F
          </span>
        </div>

        {/* Main Nav Section */}
        <div className="space-y-1">
          <p className="px-3 text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
            Main Menu
          </p>

          <NavLink
            to="/"
            end
            className={({ isActive }) =>
              cn(
                'flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all group',
                isActive
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              )
            }
          >
            {({ isActive }) => (
              <>
                <div className="flex items-center gap-3">
                  <LayoutDashboard
                    className={cn(
                      'h-4 w-4',
                      isActive ? 'text-white' : 'text-slate-400 group-hover:text-slate-700'
                    )}
                  />
                  <span>Executive Overview</span>
                </div>
              </>
            )}
          </NavLink>

          <NavLink
            to="/inbox"
            className={({ isActive }) =>
              cn(
                'flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all group',
                isActive
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              )
            }
          >
            {({ isActive }) => (
              <>
                <div className="flex items-center gap-3">
                  <Inbox
                    className={cn(
                      'h-4 w-4',
                      isActive ? 'text-white' : 'text-slate-400 group-hover:text-slate-700'
                    )}
                  />
                  <span>Unified Inbox</span>
                </div>
                {unreadCount > 0 && (
                  <span
                    className={cn(
                      'text-[10px] font-bold px-2 py-0.5 rounded-full',
                      isActive ? 'bg-emerald-500 text-white' : 'bg-emerald-100 text-emerald-800'
                    )}
                  >
                    {unreadCount}
                  </span>
                )}
              </>
            )}
          </NavLink>

          {/* Staff's personal responder view */}
          <NavLink
            to="/staff-dashboard"
            className={({ isActive }) =>
              cn(
                'flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all group',
                isActive
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              )
            }
          >
            {({ isActive }) => (
              <div className="flex items-center gap-3">
                <Users
                  className={cn(
                    'h-4 w-4',
                    isActive ? 'text-white' : 'text-slate-400 group-hover:text-slate-700'
                  )}
                />
                <span>My Responder Desk</span>
              </div>
            )}
          </NavLink>

          {!isBackendMode && <NavLink
              to="/meetings"
              className={({ isActive }) =>
                cn(
                  'flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all group',
                  isActive
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                )
              }
            >
              {({ isActive }) => (
                <div className="flex items-center gap-3">
                  <CalendarDays className={cn('h-4 w-4', isActive ? 'text-white' : 'text-slate-400')} />
                  <span>Meetings & Events</span>
                </div>
              )}
            </NavLink>}

          {canAccessOperations && (!isBackendMode || OPERATIONS_BACKEND_ENABLED) && (
              <NavLink
                to="/operations"
                className={({ isActive }) =>
                  cn(
                    'flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all group',
                    isActive
                      ? 'bg-slate-900 text-white shadow-sm'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  )
                }
              >
                {({ isActive }) => (
                  <div className="flex items-center gap-3">
                    <Briefcase className={cn('h-4 w-4', isActive ? 'text-white' : 'text-slate-400')} />
                    <span>Group Operations</span>
                  </div>
                )}
              </NavLink>
          )}

          {canAccessPayroll && !isBackendMode && (
              <NavLink
                to="/operations/payroll"
                className={({ isActive }) =>
                  cn(
                    'flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all group',
                    isActive
                      ? 'bg-slate-900 text-white shadow-sm'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  )
                }
              >
                {({ isActive }) => (
                  <div className="flex items-center gap-3">
                    <Wallet className={cn('h-4 w-4', isActive ? 'text-white' : 'text-slate-400')} />
                    <span>Payroll Vouchers</span>
                  </div>
                )}
              </NavLink>
          )}

          {canAccessPos && (
            <NavLink
              to="/pos"
              className={({ isActive }) =>
                cn(
                  'flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all group',
                  isActive
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                )
              }
            >
              {({ isActive }) => (
                <div className="flex items-center gap-3">
                  <Store className={cn('h-4 w-4', isActive ? 'text-white' : 'text-slate-400')} />
                  <span>Point of Sale</span>
                </div>
              )}
            </NavLink>
          )}

          {canAccessLogistics && (
            <NavLink
              to="/logistics"
              className={({ isActive }) =>
                cn(
                  'flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all group',
                  isActive
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                )
              }
            >
              {({ isActive }) => (
                <div className="flex items-center gap-3">
                  <Truck className={cn('h-4 w-4', isActive ? 'text-white' : 'text-slate-400')} />
                  <span>Logistics & Fulfillment</span>
                </div>
              )}
            </NavLink>
          )}

          {canAccessWebOrders && (
            <NavLink
              to="/web-orders"
              className={({ isActive }) =>
                cn(
                  'flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all group',
                  isActive
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                )
              }
            >
              {({ isActive }) => (
                <div className="flex items-center gap-3">
                  <ShoppingBag className={cn('h-4 w-4', isActive ? 'text-white' : 'text-slate-400')} />
                  <span>Web Orders</span>
                </div>
              )}
            </NavLink>
          )}

          {canAccessStaff && (
              <NavLink
                to="/staff-management"
                className={({ isActive }) =>
                  cn(
                    'flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all group',
                    isActive
                      ? 'bg-slate-900 text-white shadow-sm'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  )
                }
              >
                {({ isActive }) => (
                  <div className="flex items-center gap-3">
                    <Users
                      className={cn(
                        'h-4 w-4',
                        isActive ? 'text-white' : 'text-slate-400 group-hover:text-slate-700'
                      )}
                    />
                    <span>Staff Management</span>
                  </div>
                )}
              </NavLink>
          )}

          {!isBackendMode && (currentUser.role === 'hr' || currentUser.role === 'super_admin') && (
            <NavLink
              to="/recruitment"
              className={({ isActive }) =>
                cn(
                  'flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all group',
                  isActive
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                )
              }
            >
              {({ isActive }) => (
                <div className="flex items-center gap-3">
                  <ClipboardList className={cn('h-4 w-4', isActive ? 'text-white' : 'text-slate-400')} />
                  <span>Recruitment & Onboarding</span>
                </div>
              )}
            </NavLink>
          )}

          {canAccessMonitoring && (
              <NavLink
                to="/monitoring"
                className={({ isActive }) =>
                  cn(
                    'flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all group',
                    isActive
                      ? 'bg-slate-900 text-white shadow-sm'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  )
                }
              >
                {({ isActive }) => (
                  <div className="flex items-center gap-3">
                    <Activity
                      className={cn(
                        'h-4 w-4',
                        isActive ? 'text-white' : 'text-slate-400 group-hover:text-slate-700'
                      )}
                    />
                    <span>Response Monitoring</span>
                  </div>
                )}
              </NavLink>
          )}

          {/* Super Admin only section */}
          {role === 'super_admin' && (
            <div className="pt-3">
              <p className="px-3 text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                Super Admin
              </p>
              <NavLink
                to="/admin/websites"
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-3 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all group',
                    isActive
                      ? 'bg-slate-900 text-white shadow-sm'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  )
                }
              >
                <Globe className="h-4 w-4 text-slate-400" />
                <span>Websites & Site Keys</span>
              </NavLink>

              <NavLink
                to="/admin/categories"
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-3 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all group',
                    isActive
                      ? 'bg-slate-900 text-white shadow-sm'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  )
                }
              >
                <Layers className="h-4 w-4 text-slate-400" />
                <span>Categories & Routing</span>
              </NavLink>

              {isBackendMode && (
                <NavLink
                  to="/admin/users"
                  className={({ isActive }) =>
                    cn(
                      'flex items-center gap-3 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all group',
                      isActive
                        ? 'bg-slate-900 text-white shadow-sm'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    )
                  }
                >
                  <Users className="h-4 w-4 text-slate-400" />
                  <span>Users & Access</span>
                </NavLink>
              )}

              <NavLink
                to="/admin/audit-logs"
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-3 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all group',
                    isActive
                      ? 'bg-slate-900 text-white shadow-sm'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  )
                }
              >
                <ShieldCheck className="h-4 w-4 text-slate-400" />
                <span>Audit Logs</span>
              </NavLink>
            </div>
          )}
        </div>

        {/* Favorite Websites Quick Filter matching VertexLab Favorite list */}
        <div className="mt-5 pt-3 border-t border-slate-100">
          <p className="px-3 text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
            Company Portals
          </p>
          <div className="space-y-1">
            {websites?.map((website) => (
              <button
                key={website.id}
                onClick={() => navigate(`/inbox?website=${website.id}`)}
                className="w-full flex items-center justify-between px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-50 transition-colors text-left"
                title={website.domain}
              >
                <div className="flex items-center gap-2 truncate">
                  <span
                    className="h-2 w-2 rounded-full shrink-0"
                    style={{ backgroundColor: website.color || '#10B981' }}
                  />
                  <span className="truncate">{website.name}</span>
                </div>
                <ChevronRight className="h-3 w-3 text-slate-400 shrink-0" />
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Card & Profile */}
      <div className="p-4 pt-0">
        {/* Dark Upgrade/Simulator Card matching VertexLab design */}
        <div className="rounded-2xl bg-gradient-to-b from-slate-950 to-slate-900 p-4 text-white shadow-card mb-3 relative overflow-hidden group">
          <div className="absolute -right-4 -bottom-4 w-20 h-20 bg-emerald-500/10 rounded-full blur-xl group-hover:bg-emerald-500/20 transition-all" />
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-bold tracking-wider uppercase bg-emerald-500/20 text-emerald-400 px-2 py-0.5 rounded-md border border-emerald-500/30">
              API TESTER
            </span>
            <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
          </div>
          <h4 className="text-xs font-bold text-white mb-1">Public Intake Simulator</h4>
          <p className="text-[11px] text-slate-400 leading-tight mb-3">
            Simulate a contact form message from any registered website with X-Site-Key.
          </p>
          <button
            onClick={onOpenSimulator}
            className="w-full bg-white text-slate-900 hover:bg-slate-100 font-bold text-xs py-2 px-3 rounded-xl flex items-center justify-center gap-1.5 transition-all shadow-sm active:scale-98"
          >
            <Send className="h-3.5 w-3.5 text-emerald-600" />
            <span>Simulate Message</span>
          </button>
        </div>

        {/* User Card Pill */}
        <div className="flex items-center justify-between p-2 rounded-2xl bg-slate-50 border border-slate-200/80">
          <NavLink to="/profile" aria-label="My profile" className="flex min-w-0 items-center gap-2.5 overflow-hidden rounded-lg hover:bg-slate-100">
            <Avatar src={currentUser.avatar} fallback={currentUser.name} size="sm" />
            <div className="overflow-hidden">
              <p className="text-xs font-bold text-slate-900 truncate leading-none">
                {currentUser.name}
              </p>
              {!isBackendMode && (
                <p className="text-[10px] font-semibold text-emerald-700 capitalize mt-0.5">
                  {currentUser.role.replace('_', ' ')}
                </p>
              )}
              <p className="text-[10px] text-slate-500 mt-0.5">My profile</p>
            </div>
          </NavLink>
          <button
            onClick={logout}
            title="Reset / Logout"
            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </aside>
  )
}


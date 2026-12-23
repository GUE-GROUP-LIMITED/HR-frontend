import React, { useState, useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Search,
  Filter,
  Users,
  CheckSquare,
  Square,
  Globe,
  Tag,
  Clock,
  ArrowUpDown,
  RefreshCw,
  UserPlus,
  AlertTriangle,
  Mail,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Plus,
  Send,
} from 'lucide-react'
import { api } from '@/services/api'
import { useAuth } from '@/contexts/AuthContext'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Avatar } from '@/components/ui/avatar'
import { Dialog } from '@/components/ui/dialog'
import { MessageDetailDrawer } from '@/components/inbox/MessageDetailDrawer'
import { MessageStatus, Message } from '@/types'
import { getStatusConfig, timeAgo, formatDate } from '@/lib/utils'
import { GROUP_ENTITIES } from '@/services/operationsData'

const demoRequestDestinations = GROUP_ENTITIES.filter((entity) => entity.type !== 'holding')

export const InboxPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams()
  const { currentUser, isBackendMode } = useAuth()
  const queryClient = useQueryClient()

  // Filters state
  const [selectedWebsite, setSelectedWebsite] = useState<string>(
    searchParams.get('website') || 'all'
  )
  const [selectedStatus, setSelectedStatus] = useState<string>('all')
  const [selectedCategory, setSelectedCategory] = useState<string>('all')
  const [selectedAssignee, setSelectedAssignee] = useState<string>('all')
  const [selectedSource, setSelectedSource] = useState<'all' | 'public' | 'internal' | 'external'>('all')
  const [searchQuery, setSearchQuery] = useState<string>('')
  const [page, setPage] = useState<number>(1)
  const [internalRequestOpen, setInternalRequestOpen] = useState(false)
  const [externalRequestOpen, setExternalRequestOpen] = useState(false)
  const [externalOrganization, setExternalOrganization] = useState('UBA')
  const [customExternalOrganization, setCustomExternalOrganization] = useState('')
  const [externalContactName, setExternalContactName] = useState('')
  const [externalContactEmail, setExternalContactEmail] = useState('')
  const [externalRequestCategoryId, setExternalRequestCategoryId] = useState('')
  const [externalRequestSubject, setExternalRequestSubject] = useState('')
  const [externalRequestMessage, setExternalRequestMessage] = useState('')
  const [requestCategoryId, setRequestCategoryId] = useState('')
  const [requestTargetUnitId, setRequestTargetUnitId] = useState('')
  const [requestAssigneeId, setRequestAssigneeId] = useState('')
  const [requestSubject, setRequestSubject] = useState('')
  const [requestMessage, setRequestMessage] = useState('')

  // Drawer selection
  const [selectedMessageId, setSelectedMessageId] = useState<string | null>(
    searchParams.get('id') || null
  )

  // Multi-select bulk state
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [bulkAssigneeId, setBulkAssigneeId] = useState<string>('')

  // Sync url param
  useEffect(() => {
    const urlId = searchParams.get('id')
    if (urlId) setSelectedMessageId(urlId)
    const urlWeb = searchParams.get('website')
    if (urlWeb) setSelectedWebsite(urlWeb)
  }, [searchParams])

  // Queries
  const { data: messagesResponse, isLoading } = useQuery({
    queryKey: [
      'messages',
      {
        website_id: selectedWebsite,
        status: selectedStatus,
        category_id: selectedCategory,
        assigned_to: selectedAssignee,
        source_type: selectedSource,
        viewer_id: currentUser.id,
        q: searchQuery,
        page,
      },
    ],
    queryFn: () =>
      api.messages.list({
        website_id: selectedWebsite,
        status: selectedStatus as MessageStatus | 'all',
        category_id: selectedCategory,
        assigned_to: selectedAssignee,
        source_type: selectedSource === 'all' ? undefined : selectedSource,
        q: searchQuery,
        page,
        limit: 15,
      }, currentUser),
  })

  const { data: messageStats } = useQuery({
    queryKey: ['messages', 'stats', currentUser.id],
    queryFn: () => api.messages.stats(currentUser),
  })

  const { data: websites } = useQuery({
    queryKey: ['websites'],
    queryFn: () => api.websites.list(),
  })

  const { data: categories } = useQuery({
    queryKey: ['categories'],
    queryFn: () => api.categories.list(),
  })

  const requestCategories = useQuery({
    queryKey: ['request-categories'],
    queryFn: api.messages.requestCategories,
    enabled: isBackendMode,
  })

  const routing = useQuery({
    queryKey: ['request-routing'],
    queryFn: api.messages.requestRouting,
    enabled: isBackendMode,
  })

  const { data: staffList } = useQuery({
    queryKey: ['staff'],
    queryFn: () => api.staff.list({ is_active: true }),
  })

  const internalCategories = (isBackendMode ? requestCategories.data ?? [] : categories ?? []).filter(
    (category) => category.audience !== 'public' && category.audience !== 'external'
  )
  const externalCategories = (isBackendMode ? requestCategories.data ?? [] : categories ?? []).filter(
    (category) => category.audience !== 'public' && category.audience !== 'internal'
  )
  const requestDestinations = isBackendMode
    ? [
      ...(routing.data?.companies ?? []).map((company) => ({ id: `company:${company.id}`, name: company.name })),
      ...(routing.data?.units ?? []).map((unit) => ({ id: `unit:${unit.id}`, name: unit.name })),
    ]
    : demoRequestDestinations
  const requestingUnit = isBackendMode
    ? requestDestinations.find((entity) => entity.id === `unit:${currentUser.unit_id}`)
      ?? requestDestinations.find((entity) => entity.id === `company:${currentUser.company_id}`)
    :
    GROUP_ENTITIES.find((entity) => entity.id === currentUser.unit_id) ??
    GROUP_ENTITIES.find((entity) => entity.id === currentUser.company_id)
  const eligibleAssignees = (targetUnitId: string) => {
    if (isBackendMode) {
      const [kind, ...idParts] = targetUnitId.split(':')
      const id = idParts.join(':')
      const companyId = routing.data?.units.find((unit) => unit.id === id)?.company_id
      return (routing.data?.staff ?? []).filter((staff) =>
        kind === 'company'
          ? staff.company_id === id
          : kind === 'unit' && staff.unit_id === id && staff.company_id === companyId
      )
    }
    return (staffList ?? []).filter(
      (staff) =>
        staff.company_id === targetUnitId ||
        staff.unit_id === targetUnitId ||
        staff.access_scopes?.some(
          (scope) =>
            scope.companyId === targetUnitId ||
            scope.unitId === targetUnitId ||
            scope.companyId === '*'
        )
    )
  }
  const internalAssignees = eligibleAssignees(requestTargetUnitId)
  const getRequestDefaultAssignee = (targetUnitId: string, categoryId: string) => {
    const category = internalCategories.find((item) => item.id === categoryId)
    return eligibleAssignees(targetUnitId).find(
      (staff) => staff.id === category?.default_assignee_id
    )?.id ?? ''
  }

  const internalRequestMutation = useMutation({
    mutationFn: () =>
      api.messages.createInternalRequest(
        {
          category_id: requestCategoryId,
          target_unit_id: requestTargetUnitId,
          assignee_id: requestAssigneeId || undefined,
          subject: requestSubject.trim(),
          message: requestMessage.trim(),
        },
        currentUser
      ),
    onSuccess: () => {
      setInternalRequestOpen(false)
      setSelectedSource('internal')
      setSelectedWebsite('all')
      setSelectedStatus('all')
      setSelectedCategory('all')
      setSelectedAssignee('all')
      setSearchQuery('')
      setPage(1)
      setRequestSubject('')
      setRequestMessage('')
      queryClient.invalidateQueries({ queryKey: ['messages'] })
      queryClient.invalidateQueries({ queryKey: ['monitoring'] })
    },
  })

  const externalRequestMutation = useMutation({
    mutationFn: () =>
      api.messages.createExternalRequest(
        {
          category_id: externalRequestCategoryId,
          organization_name: externalOrganization === 'other'
            ? customExternalOrganization.trim()
            : externalOrganization,
          contact_name: externalContactName.trim() || undefined,
          contact_email: externalContactEmail.trim() || undefined,
          subject: externalRequestSubject.trim(),
          message: externalRequestMessage.trim(),
        },
        currentUser
      ),
    onSuccess: () => {
      setExternalRequestOpen(false)
      setSelectedSource('external')
      setSelectedWebsite('all')
      setSelectedStatus('all')
      setSelectedCategory('all')
      setSelectedAssignee('all')
      setSearchQuery('')
      setPage(1)
      setCustomExternalOrganization('')
      setExternalContactName('')
      setExternalContactEmail('')
      setExternalRequestSubject('')
      setExternalRequestMessage('')
      queryClient.invalidateQueries({ queryKey: ['messages'] })
    },
  })

  const openInternalRequest = () => {
    internalRequestMutation.reset()
    const defaultDestination =
      (isBackendMode
        ? [`unit:${currentUser.unit_id}`, `company:${currentUser.company_id}`]
        : [currentUser.unit_id, currentUser.company_id]).find((id) =>
        requestDestinations.some((entity) => entity.id === id)
      ) ?? requestDestinations[0]?.id ?? ''
    const defaultCategory = internalCategories[0]?.id ?? ''
    setRequestTargetUnitId(defaultDestination)
    setRequestCategoryId(defaultCategory)
    setRequestAssigneeId(getRequestDefaultAssignee(defaultDestination, defaultCategory))
    setInternalRequestOpen(true)
  }

  const openExternalRequest = () => {
    externalRequestMutation.reset()
    setExternalOrganization('UBA')
    setCustomExternalOrganization('')
    setExternalContactName('')
    setExternalContactEmail('')
    setExternalRequestCategoryId(
      externalCategories.find((category) => category.id === 'c18')?.id ??
      externalCategories[0]?.id ??
      ''
    )
    setExternalRequestOpen(true)
  }

  // Bulk assign mutation
  const bulkAssignMutation = useMutation({
    mutationFn: (staffId: string) =>
      api.messages.bulkAssign(selectedIds, staffId, {
        id: currentUser.id,
        name: currentUser.name,
      }),
    onSuccess: () => {
      setSelectedIds([])
      setBulkAssigneeId('')
      queryClient.invalidateQueries({ queryKey: ['messages'] })
    },
  })

  const messages = messagesResponse?.data || []
  const meta = messagesResponse?.meta

  const toggleSelectAll = () => {
    if (selectedIds.length === messages.length) {
      setSelectedIds([])
    } else {
      setSelectedIds(messages.map((m) => m.id))
    }
  }

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    )
  }

  return (
    <div className="space-y-5">
      {/* Page Title & Subtitle */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-extrabold text-slate-900 tracking-tight">
            Unified Contact Inbox
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Public inquiries, internal requests, and external follow-up tracking across the group.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Badge variant="outline" className="text-xs px-3 py-1 font-semibold">
            {meta?.total || messages.length} Total Messages
          </Badge>
          <>
              <Button
                onClick={openInternalRequest}
                disabled={!internalCategories.length || !requestDestinations.length
                  || (isBackendMode ? !routing.data?.staff.length : !staffList?.length)}
                className="gap-2"
              >
                <Plus className="h-4 w-4" />
                New Internal Request
              </Button>
              <Button
                onClick={openExternalRequest}
                disabled={!externalCategories.length}
                variant="outline"
                className="gap-2"
              >
                <ExternalLink className="h-4 w-4" />
                New External Request
              </Button>
          </>
        </div>
      </div>

      {isBackendMode && requestCategories.isError && (
        <p role="alert" className="text-xs text-rose-700">Unable to load request topics. Reload the page and try again.</p>
      )}
      {isBackendMode && routing.isError && (
        <p role="alert" className="text-xs text-rose-700">Unable to load request destinations. Reload the page and try again.</p>
      )}
      {isBackendMode && requestCategories.isSuccess && externalCategories.length === 0 && (
        <p className="text-xs text-slate-500">An administrator must configure an external request topic before records can be created.</p>
      )}

      {/* Filter and Search Bar */}
      <div className="p-4 rounded-3xl bg-white border border-slate-200/80 shadow-soft space-y-3">
        <div className="flex flex-col md:flex-row gap-3 items-center">
          {/* Search box */}
          <div className="relative flex-1 w-full">
            <Search className="absolute left-3.5 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              placeholder="Search sender, organization, subject, or message..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10 text-xs h-10 rounded-2xl bg-slate-50 border-slate-200"
            />
          </div>

          <div className="w-full md:w-40">
            <select
              aria-label="Message source"
              value={selectedSource}
              onChange={(e) => {
                setSelectedSource(e.target.value as 'all' | 'public' | 'internal' | 'external')
                setPage(1)
              }}
              className="w-full h-10 rounded-2xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 focus:outline-none focus:border-emerald-500"
            >
              <option value="all">All Sources</option>
              <option value="public">Public Website</option>
              <option value="internal">Internal Requests</option>
              <option value="external">External Requests</option>
            </select>
          </div>

          {/* Website selector */}
          <div className="w-full md:w-52">
            <select
              value={selectedWebsite}
              onChange={(e) => {
                setSelectedWebsite(e.target.value)
                setPage(1)
              }}
              className="w-full h-10 rounded-2xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 focus:outline-none focus:border-emerald-500"
            >
              <option value="all">All Websites ({websites?.length ?? 0})</option>
              {websites?.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </div>

          {/* Status selector */}
          <div className="w-full md:w-44">
            <select
              value={selectedStatus}
              onChange={(e) => {
                setSelectedStatus(e.target.value)
                setPage(1)
              }}
              className="w-full h-10 rounded-2xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 focus:outline-none focus:border-emerald-500 capitalize"
            >
              <option value="all">All Statuses</option>
              <option value="new">New</option>
              <option value="assigned">Assigned</option>
              <option value="in_progress">In Progress</option>
              <option value="resolved">Resolved</option>
              <option value="closed">Closed</option>
              <option value="spam">Spam</option>
            </select>
          </div>

          {/* Category selector */}
          <div className="w-full md:w-48">
            <select
              value={selectedCategory}
              onChange={(e) => {
                setSelectedCategory(e.target.value)
                setPage(1)
              }}
              className="w-full h-10 rounded-2xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 focus:outline-none focus:border-emerald-500"
            >
              <option value="all">All Categories</option>
              {categories?.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          {/* Assignee selector */}
          <div className="w-full md:w-44">
            <select
              value={selectedAssignee}
              onChange={(e) => {
                setSelectedAssignee(e.target.value)
                setPage(1)
              }}
              className="w-full h-10 rounded-2xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 focus:outline-none focus:border-emerald-500"
            >
              <option value="all">All Assignees</option>
              <option value="unassigned">Unassigned Only</option>
              {staffList?.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Bulk Action Bar (Visible when items selected) */}
        {selectedIds.length > 0 && (
          <div className="flex items-center justify-between p-3 rounded-2xl bg-emerald-50 border border-emerald-200 animate-in fade-in">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-emerald-900">
                {selectedIds.length} messages selected
              </span>
            </div>

            <div className="flex items-center gap-2">
              <select
                value={bulkAssigneeId}
                onChange={(e) => setBulkAssigneeId(e.target.value)}
                className="h-8 rounded-xl border border-emerald-300 bg-white px-2.5 text-xs font-medium text-slate-800"
              >
                <option value="">Select staff to assign...</option>
                {staffList?.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.department})
                  </option>
                ))}
              </select>

              <Button
                size="sm"
                disabled={!bulkAssigneeId || bulkAssignMutation.isPending}
                onClick={() => bulkAssignMutation.mutate(bulkAssigneeId)}
                className="h-8 text-xs font-bold"
              >
                Assign Selected
              </Button>

              <Button
                size="sm"
                variant="ghost"
                onClick={() => setSelectedIds([])}
                className="h-8 text-xs text-slate-500 hover:text-slate-700"
              >
                Cancel
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Messages List Table */}
      <div className="rounded-3xl bg-white border border-slate-200/80 shadow-soft overflow-hidden">
        {isLoading ? (
          <div className="py-16 flex items-center justify-center">
            <RefreshCw className="h-6 w-6 text-emerald-600 animate-spin" />
          </div>
        ) : messages.length === 0 ? (
          <div className="py-16 text-center">
            <Mail className="h-10 w-10 text-slate-300 mx-auto mb-2" />
            <h4 className="text-sm font-bold text-slate-700">No messages match criteria</h4>
            <p className="text-xs text-slate-400 mt-1">
              Try adjusting your website, category, or status filters.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/80 border-b border-slate-100 text-slate-400 uppercase tracking-wider font-bold text-[10px]">
                <tr>
                  <th className="py-3 px-4 w-10">
                    <button onClick={toggleSelectAll} className="p-0.5 rounded text-slate-400">
                      {selectedIds.length === messages.length && messages.length > 0 ? (
                        <CheckSquare className="h-4 w-4 text-emerald-600" />
                      ) : (
                        <Square className="h-4 w-4" />
                      )}
                    </button>
                  </th>
                  <th className="py-3 px-4">Source / Destination</th>
                  <th className="py-3 px-4">Sender & Subject</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Assignee</th>
                  <th className="py-3 px-4 text-right">Received</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {messages.map((msg) => {
                  const statusConfig = getStatusConfig(msg.status)
                  const isSelected = selectedIds.includes(msg.id)

                  return (
                    <tr
                      key={msg.id}
                      onClick={() => setSelectedMessageId(msg.id)}
                      className={`hover:bg-slate-50/80 cursor-pointer transition-colors ${
                        isSelected ? 'bg-emerald-50/30' : ''
                      }`}
                    >
                      {/* Checkbox */}
                      <td
                        className="py-3.5 px-4"
                        onClick={(e) => {
                          e.stopPropagation()
                          toggleSelect(msg.id)
                        }}
                      >
                        <button className="p-0.5 rounded text-slate-400 hover:text-emerald-600">
                          {isSelected ? (
                            <CheckSquare className="h-4 w-4 text-emerald-600" />
                          ) : (
                            <Square className="h-4 w-4" />
                          )}
                        </button>
                      </td>

                      {/* Website Badge */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className="inline-flex items-center px-2 py-0.5 rounded-lg text-[10px] font-bold border"
                          style={{
                            backgroundColor: msg.website.color ? `${msg.website.color}15` : '#F1F5F9',
                            color: msg.website.color || '#334155',
                            borderColor: msg.website.color ? `${msg.website.color}30` : '#E2E8F0',
                          }}
                        >
                          {msg.website.name}
                        </span>
                        {msg.source_type === 'internal' && (
                          <span className="mt-1 block text-[10px] text-slate-500">
                            {msg.source_unit_name || 'Staff'} to {msg.target_unit_name || 'Destination unit'}
                          </span>
                        )}
                        {msg.source_type === 'external' && (
                          <span className="mt-1 block text-[10px] text-slate-500">
                            {msg.source_unit_name || 'Staff'}
                            {msg.source_work_location ? ` · ${msg.source_work_location}` : ''}
                            {' to '}{msg.external_organization || 'External organization'}
                          </span>
                        )}
                      </td>

                      {/* Sender & Subject */}
                      <td className="py-3.5 px-4 max-w-xs sm:max-w-md">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-900 truncate">
                            {msg.sender_name}
                          </span>
                          <span className="text-[11px] text-slate-400 truncate">
                            &lt;{msg.sender_email}&gt;
                          </span>
                        </div>
                        <p className="font-semibold text-slate-700 truncate mt-0.5">
                          {msg.subject}
                        </p>
                        <p className="text-[11px] text-slate-400 line-clamp-1 mt-0.5">
                          {msg.body}
                        </p>
                      </td>

                      {/* Category */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <Badge variant="outline" className="text-[10px] font-semibold">
                          {msg.category.name}
                        </Badge>
                      </td>

                      {/* Status */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold border ${statusConfig.badge}`}
                          >
                            <span className={`h-1.5 w-1.5 rounded-full ${statusConfig.dot}`} />
                            {statusConfig.label}
                          </span>
                          {msg.is_overdue && (
                            <span
                              title="24h SLA Breached"
                              className="h-2 w-2 rounded-full bg-rose-500 animate-ping"
                            />
                          )}
                        </div>
                      </td>

                      {/* Assignee */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {msg.assigned_to ? (
                          <div className="flex items-center gap-2">
                            <Avatar
                              src={msg.assigned_to.avatar}
                              fallback={msg.assigned_to.name}
                              size="sm"
                            />
                            <span className="font-semibold text-slate-800">
                              {msg.assigned_to.name}
                            </span>
                          </div>
                        ) : (
                          <span className="text-slate-400 italic font-medium">Unassigned</span>
                        )}
                      </td>

                      {/* Received */}
                      <td className="py-3.5 px-4 text-right whitespace-nowrap text-slate-500">
                        <span className="font-semibold">{timeAgo(msg.created_at)}</span>
                        <span className="block text-[10px] text-slate-400">
                          {formatDate(msg.created_at)}
                        </span>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Footer pagination */}
        {meta && (meta.totalPages ?? 1) > 1 && (
          <div className="p-4 border-t border-slate-100 bg-slate-50/50 flex items-center justify-between text-xs text-slate-500">
            <span>
              Showing {messages.length} of {meta.total} records
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <span className="font-bold text-slate-700">
                Page {page} of {meta.totalPages ?? 1}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= (meta.totalPages ?? 1)}
                onClick={() => setPage((p) => p + 1)}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}
      </div>

      <Dialog
        open={internalRequestOpen}
        onClose={() => setInternalRequestOpen(false)}
        title="New Internal Request"
        description="Send a request from your unit to a named responder in another company, branch, or unit."
        maxWidth="xl"
      >
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault()
            internalRequestMutation.mutate()
          }}
        >
          <p className="rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
            Requesting unit: <span className="font-semibold">{requestingUnit?.name || 'GUE Group'}</span>
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Destination company, branch, or unit *
              </label>
              <select
                required
                value={requestTargetUnitId}
                onChange={(event) => {
                  const targetUnitId = event.target.value
                  setRequestTargetUnitId(targetUnitId)
                  setRequestAssigneeId(
                    getRequestDefaultAssignee(targetUnitId, requestCategoryId)
                  )
                }}
                className="w-full h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 focus:outline-none focus:border-emerald-500"
              >
                {requestDestinations.map((entity) => (
                  <option key={entity.id} value={entity.id}>{entity.name}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Topic *
              </label>
              <select
                required
                value={requestCategoryId}
                onChange={(event) => {
                  setRequestCategoryId(event.target.value)
                  setRequestAssigneeId(
                    getRequestDefaultAssignee(requestTargetUnitId, event.target.value)
                  )
                }}
                className="w-full h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 focus:outline-none focus:border-emerald-500"
              >
                {internalCategories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}{category.default_assignee_name
                      ? ` · Default: ${category.default_assignee_name}`
                      : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Assign to *
            </label>
            <select
              required={!isBackendMode}
              value={requestAssigneeId}
              onChange={(event) => setRequestAssigneeId(event.target.value)}
              className="w-full h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 focus:outline-none focus:border-emerald-500"
            >
              <option value="">Select a staff member...</option>
              {internalAssignees.map((staff) => (
                <option key={staff.id} value={staff.id}>
                  {staff.name}{staff.job_title ? ` · ${staff.job_title}` : ''}
                </option>
              ))}
            </select>
            {internalAssignees.length === 0 && (
              <p className="mt-1 text-[11px] text-rose-600">
                No active responder is available for this destination and topic.
              </p>
            )}
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Subject *
            </label>
            <Input
              required
              value={requestSubject}
              onChange={(event) => setRequestSubject(event.target.value)}
              placeholder="Briefly describe the request"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Request details *
            </label>
            <textarea
              required
              rows={5}
              value={requestMessage}
              onChange={(event) => setRequestMessage(event.target.value)}
              placeholder="Include the context and action needed."
              className="w-full rounded-xl border border-slate-200 bg-white p-3 text-xs text-slate-800 focus:outline-none focus:border-emerald-500"
            />
          </div>

          {internalRequestMutation.isError && (
            <p role="alert" className="text-xs text-rose-600">
              {internalRequestMutation.error instanceof Error
                ? internalRequestMutation.error.message
                : 'Could not submit the internal request.'}
            </p>
          )}

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setInternalRequestOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={
                internalRequestMutation.isPending ||
                !requestCategoryId ||
                !requestTargetUnitId ||
                (!isBackendMode && !requestAssigneeId)
              }
              className="gap-2"
            >
              <Send className="h-4 w-4" />
              {internalRequestMutation.isPending ? 'Sending...' : 'Send Request'}
            </Button>
          </div>
        </form>
      </Dialog>

      <Dialog
        open={externalRequestOpen}
        onClose={() => setExternalRequestOpen(false)}
        title="New External Organization Request"
        description="Create a follow-up record for an organization such as UBA. This does not send an email or contact the organization."
        maxWidth="xl"
      >
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault()
            externalRequestMutation.mutate()
          }}
        >
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            Tracking only: record that the organization needs follow-up, then update the status and internal notes after contact is made outside this app. {isBackendMode ? 'HR and Super Admin can view this record.' : 'Your scoped managers can view this record.'}
          </div>
          <p className="rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
            Requesting unit: <span className="font-semibold">{isBackendMode ? currentUser.unit_id || currentUser.company_id || 'Not specified' : requestingUnit?.name || 'GUE Group'}</span>
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                External organization *
              </label>
              <select
                required
                value={externalOrganization}
                onChange={(event) => setExternalOrganization(event.target.value)}
                className="w-full h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 focus:outline-none focus:border-emerald-500"
              >
                <option value="UBA">UBA</option>
                <option value="other">Other organization</option>
              </select>
            </div>
            {externalOrganization === 'other' && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Organization name *
                </label>
                <Input
                  required
                  value={customExternalOrganization}
                  onChange={(event) => setCustomExternalOrganization(event.target.value)}
                  placeholder="Enter organization name"
                />
              </div>
            )}
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Topic *
              </label>
              <select
                required
                value={externalRequestCategoryId}
                onChange={(event) => setExternalRequestCategoryId(event.target.value)}
                className="w-full h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 focus:outline-none focus:border-emerald-500"
              >
                {externalCategories.map((category) => (
                  <option key={category.id} value={category.id}>{category.name}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Contact name (optional)
              </label>
              <Input
                value={externalContactName}
                onChange={(event) => setExternalContactName(event.target.value)}
                placeholder="Organization contact"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Contact email (optional)
              </label>
              <Input
                type="email"
                value={externalContactEmail}
                onChange={(event) => setExternalContactEmail(event.target.value)}
                placeholder="contact@organization.com"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Subject *
            </label>
            <Input
              required
              value={externalRequestSubject}
              onChange={(event) => setExternalRequestSubject(event.target.value)}
              placeholder="For example: UBA agent terminal failure in Wannune"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Follow-up details *
            </label>
            <textarea
              required
              rows={5}
              value={externalRequestMessage}
              onChange={(event) => setExternalRequestMessage(event.target.value)}
              placeholder="Describe the issue, branch/location, and follow-up needed. Avoid including BVN, NIN, PIN, or other sensitive customer data."
              className="w-full rounded-xl border border-slate-200 bg-white p-3 text-xs text-slate-800 focus:outline-none focus:border-emerald-500"
            />
          </div>

          {externalRequestMutation.isError && (
            <p role="alert" className="text-xs text-rose-600">
              {externalRequestMutation.error instanceof Error
                ? externalRequestMutation.error.message
                : 'Could not create the external request record.'}
            </p>
          )}

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setExternalRequestOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={
                externalRequestMutation.isPending ||
                !externalRequestCategoryId ||
                (externalOrganization === 'other' && !customExternalOrganization.trim())
              }
              className="gap-2"
            >
              <Plus className="h-4 w-4" />
              {externalRequestMutation.isPending ? 'Saving...' : 'Create Tracking Record'}
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Message Detail Drawer */}
      <MessageDetailDrawer
        messageId={selectedMessageId}
        onClose={() => {
          setSelectedMessageId(null)
          searchParams.delete('id')
          setSearchParams(searchParams)
        }}
      />
    </div>
  )
}

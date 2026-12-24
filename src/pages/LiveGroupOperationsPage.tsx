import React, { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { api } from '@/services/api'
import { LiveOperationStatus, LiveOperationWorkItem } from '@/types/operations'

const statusLabels: Record<LiveOperationStatus, string> = {
  open: 'Open',
  in_progress: 'In progress',
  blocked: 'Blocked',
  completed: 'Completed',
  cancelled: 'Cancelled',
}

const emptyForm = { entityId: '', title: '', description: '', priority: 'medium' as const, dueAt: '' }

export const LiveGroupOperationsPage: React.FC = () => {
  const queryClient = useQueryClient()
  const [form, setForm] = useState(emptyForm)
  const [createOpen, setCreateOpen] = useState(false)
  const [formError, setFormError] = useState('')
  const [entityFilter, setEntityFilter] = useState('all')
  const [search, setSearch] = useState('')
  const entities = useQuery({ queryKey: ['operation-entities'], queryFn: api.operations.listEntities })
  const workItems = useQuery({ queryKey: ['live-operations'], queryFn: api.operations.list })
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['live-operations'] })

  const create = useMutation({
    mutationFn: () => api.operations.create({
      entity_id: form.entityId,
      title: form.title.trim(),
      description: form.description.trim() || null,
      priority: form.priority,
      due_at: form.dueAt ? new Date(`${form.dueAt}T00:00:00`).toISOString() : null,
    }),
    onSuccess: () => {
      setForm(emptyForm)
      setCreateOpen(false)
      void refresh()
    },
  })
  const update = useMutation({
    mutationFn: ({ id, status }: { id: string; status: LiveOperationStatus }) =>
      api.operations.updateStatus(id, status),
    onSuccess: () => { void refresh() },
    onError: () => { void refresh() },
  })

  const entityName = (id: string) => entities.data?.find((entity) => entity.id === id)?.name ?? id
  const items = useMemo(() => (workItems.data ?? []).filter((item) => {
    const query = search.trim().toLowerCase()
    return (entityFilter === 'all' || item.entity_id === entityFilter)
      && (!query || `${item.title} ${item.description ?? ''} ${entityName(item.entity_id)}`.toLowerCase().includes(query))
  }), [entities.data, entityFilter, search, workItems.data])

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-extrabold text-slate-900">Group Operations</h2>
          <p className="mt-1 text-sm text-slate-500">Manage work items across active operating entities.</p>
        </div>
        <Button onClick={() => { create.reset(); setFormError(''); setCreateOpen(true) }}
          disabled={entities.isLoading || entities.isError || !(entities.data?.some((entity) => entity.is_active !== false))}>
          Add work item
        </Button>
      </div>

      {(entities.isError || workItems.isError) && (
        <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-800">
          Unable to load the operations directory or work queue. Refresh to try again.
        </p>
      )}
      {update.isError && (
        <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-800">
          Unable to update the work item. It may have changed; reload the queue and try again.
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <label className="text-xs font-semibold text-slate-700">
          Filter by entity
          <select aria-label="Entity filter" value={entityFilter} onChange={(event) => setEntityFilter(event.target.value)}
            className="ml-2 h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs">
            <option value="all">All entities</option>
            {(entities.data ?? []).map((entity) => <option key={entity.id} value={entity.id}>{entity.name}</option>)}
          </select>
        </label>
        <input aria-label="Search work items" placeholder="Search work items..." value={search}
          onChange={(event) => setSearch(event.target.value)}
          className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs" />
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white">
        <h3 className="border-b border-slate-100 p-4 font-bold text-slate-900">Operational work queue</h3>
        {workItems.isLoading || entities.isLoading ? (
          <p className="p-6 text-sm text-slate-500">Loading work items...</p>
        ) : !workItems.isError && !entities.isError && items.length === 0 ? (
          <p className="p-6 text-sm text-slate-500">No work items match this filter.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {items.map((item) => (
              <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div>
                  <h4 className="font-bold text-slate-900">{item.title}</h4>
                  <p className="text-xs font-semibold text-slate-600">{entityName(item.entity_id)}</p>
                  {item.description && <p className="mt-1 text-xs text-slate-500">{item.description}</p>}
                  {item.due_at && <p className="mt-1 text-xs text-slate-500">Due {item.due_at.slice(0, 10)}</p>}
                </div>
                <select aria-label={`Update status for ${item.title}`} value={item.status}
                  disabled={update.isPending}
                  onChange={(event) => update.mutate({ id: item.id, status: event.target.value as LiveOperationStatus })}
                  className="h-9 rounded-xl border border-slate-200 bg-white px-2 text-xs">
                  {Object.entries(statusLabels).map(([value, label]) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        )}
      </section>

      <Dialog open={createOpen} onClose={() => setCreateOpen(false)} title="Add work item"
        description="Save a work item to the live operations queue.">
        <form className="space-y-4" onSubmit={(event) => {
          event.preventDefault()
          if (!form.entityId || !form.title.trim()) {
            setFormError('Select an entity and enter a work item title.')
            return
          }
          setFormError('')
          create.mutate()
        }}>
          <label className="block text-xs font-semibold text-slate-700">
            Entity
            <select required value={form.entityId}
              onChange={(event) => setForm((value) => ({ ...value, entityId: event.target.value }))}
              className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-white px-3">
              <option value="">Select an active entity</option>
              {(entities.data ?? []).filter((entity) => entity.is_active !== false).map((entity) => (
                <option key={entity.id} value={entity.id}>{entity.name}</option>
              ))}
            </select>
          </label>
          <label className="block text-xs font-semibold text-slate-700">
            Work item
            <input required maxLength={200} value={form.title}
              onChange={(event) => setForm((value) => ({ ...value, title: event.target.value }))}
              className="mt-1 h-10 w-full rounded-xl border border-slate-200 px-3" />
          </label>
          <label className="block text-xs font-semibold text-slate-700">
            Description
            <textarea maxLength={2000} rows={3} value={form.description}
              onChange={(event) => setForm((value) => ({ ...value, description: event.target.value }))}
              className="mt-1 w-full rounded-xl border border-slate-200 p-3" />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs font-semibold text-slate-700">
              Priority
              <select value={form.priority} onChange={(event) => setForm((value) => ({ ...value, priority: event.target.value as typeof value.priority }))}
                className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-white px-3">
                <option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option>
              </select>
            </label>
            <label className="block text-xs font-semibold text-slate-700">
              Due date
              <input type="date" value={form.dueAt}
                onChange={(event) => setForm((value) => ({ ...value, dueAt: event.target.value }))}
                className="mt-1 h-10 w-full rounded-xl border border-slate-200 px-3" />
            </label>
          </div>
          {create.isError && <p role="alert" className="text-xs text-rose-700">Unable to create the work item. Check the details and try again.</p>}
          {formError && <p role="alert" className="text-xs text-rose-700">{formError}</p>}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={create.isPending}>Create work item</Button>
          </div>
        </form>
      </Dialog>
    </div>
  )
}

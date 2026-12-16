import React, { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { api } from '@/services/api'
import { LiveOperationStatus, LiveOperationWorkItem } from '@/types/operations'

const statusLabels: Record<LiveOperationStatus, string> = {
  open: 'Planned',
  in_progress: 'In progress',
  needs_review: 'Needs review',
  blocked: 'Blocked',
  completed: 'Complete',
  cancelled: 'Cancelled',
}

const emptyForm = { entityId: '', title: '', workstream: '', summary: '', dueDate: '' }

export const LiveGroupOperationsPage: React.FC = () => {
  const queryClient = useQueryClient()
  const [form, setForm] = useState(emptyForm)
  const [createOpen, setCreateOpen] = useState(false)
  const [formError, setFormError] = useState('')
  const [entityFilter, setEntityFilter] = useState('all')
  const [search, setSearch] = useState('')
  const organization = useQuery({ queryKey: ['organization'], queryFn: api.organization.list })
  const workItems = useQuery({ queryKey: ['live-operations'], queryFn: api.operations.list })
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['live-operations'] })
  const create = useMutation({
    mutationFn: () => api.operations.create({
      entity_id: form.entityId,
      title: form.title.trim(),
      workstream: form.workstream.trim(),
      description: form.summary.trim(),
      due_at: form.dueDate || null,
    }),
    onSuccess: () => {
      setForm(emptyForm)
      setCreateOpen(false)
      void refresh()
    },
  })
  const update = useMutation({
    mutationFn: ({ item, status }: { item: LiveOperationWorkItem; status: LiveOperationStatus }) =>
      api.operations.updateStatus(item.id, status, item.status),
    onSuccess: () => { void refresh() },
    onError: () => { void refresh() },
  })

  const companies = organization.data?.companies ?? []
  const units = organization.data?.units ?? []
  const entities = [
    ...companies.map((company) => ({
      id: `company:${company.id}`, name: company.name, active: company.is_active, parentId: undefined,
    })),
    ...units.map((unit) => ({
      id: `unit:${unit.id}`,
      name: `${unit.name} · ${companies.find((company) => company.id === unit.company_id)?.name ?? unit.company_id}`,
      active: unit.is_active && companies.some((company) => company.id === unit.company_id && company.is_active),
      parentId: `company:${unit.company_id}`,
    })),
  ]
  const entityName = (id: string) => entities.find((entity) => entity.id === id)?.name ?? `Unlisted entity (${id})`
  const items = (workItems.data ?? []).filter((item) => {
    const query = search.trim().toLowerCase()
    return (entityFilter === 'all' || item.entity_id === entityFilter
      || entities.some((entity) => entity.id === item.entity_id && entity.parentId === entityFilter))
      && (!query || `${item.title} ${item.workstream ?? ''} ${item.description ?? ''} ${entityName(item.entity_id)}`
        .toLowerCase().includes(query))
  })

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-extrabold text-slate-900">Group Operations</h2>
          <p className="mt-1 text-sm text-slate-500">Manage the live company and unit work queue.</p>
        </div>
        <Button onClick={() => { create.reset(); setFormError(''); setCreateOpen(true) }} disabled={organization.isLoading || organization.isError}>
          Add work item
        </Button>
      </div>

      {(organization.isError || workItems.isError) && (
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
          Company or unit
          <select value={entityFilter} onChange={(event) => setEntityFilter(event.target.value)}
            className="ml-2 h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs">
            <option value="all">All companies and units</option>
            {entities.map((entity) => <option key={entity.id} value={entity.id}>{entity.name}</option>)}
          </select>
        </label>
        <input aria-label="Search work items" placeholder="Search work items..." value={search}
          onChange={(event) => setSearch(event.target.value)}
          className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs" />
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white">
        <h3 className="border-b border-slate-100 p-4 font-bold text-slate-900">Operational work queue</h3>
        {workItems.isLoading || organization.isLoading ? (
          <p className="p-6 text-sm text-slate-500">Loading work items...</p>
        ) : !workItems.isError && !organization.isError && items.length === 0 ? (
          <p className="p-6 text-sm text-slate-500">No work items match this filter.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {items.map((item) => (
              <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div>
                  <h4 className="font-bold text-slate-900">{item.title}</h4>
                  <p className="text-xs font-semibold text-slate-600">
                    {entityName(item.entity_id)}{item.workstream ? ` · ${item.workstream}` : ''}
                  </p>
                  {item.description && <p className="mt-1 text-xs text-slate-500">{item.description}</p>}
                  {item.due_at && <p className="mt-1 text-xs text-slate-500">Due {item.due_at.slice(0, 10)}</p>}
                </div>
                <select aria-label={`Update status for ${item.title}`} value={item.status}
                  disabled={update.isPending}
                  onChange={(event) => update.mutate({ item, status: event.target.value as LiveOperationStatus })}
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
          if (!form.entityId || !form.title.trim() || !form.workstream.trim() || !form.summary.trim()) {
            setFormError('Enter a company or unit, work item, workstream and summary.')
            return
          }
          setFormError('')
          create.mutate()
        }}>
          <label className="block text-xs font-semibold text-slate-700">
            Company or operating unit
            <select required value={form.entityId}
              onChange={(event) => setForm((value) => ({ ...value, entityId: event.target.value }))}
              className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-white px-3">
              <option value="">Select a company or unit</option>
              {entities.filter((entity) => entity.active).map((entity) => (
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
            Workstream
            <input required maxLength={120} value={form.workstream}
              onChange={(event) => setForm((value) => ({ ...value, workstream: event.target.value }))}
              className="mt-1 h-10 w-full rounded-xl border border-slate-200 px-3" />
          </label>
          <label className="block text-xs font-semibold text-slate-700">
            Summary
            <textarea required maxLength={2000} rows={3} value={form.summary}
              onChange={(event) => setForm((value) => ({ ...value, summary: event.target.value }))}
              className="mt-1 w-full rounded-xl border border-slate-200 p-3" />
          </label>
          <label className="block text-xs font-semibold text-slate-700">
            Due date
            <input type="date" value={form.dueDate}
              onChange={(event) => setForm((value) => ({ ...value, dueDate: event.target.value }))}
              className="mt-1 h-10 w-full rounded-xl border border-slate-200 px-3" />
          </label>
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

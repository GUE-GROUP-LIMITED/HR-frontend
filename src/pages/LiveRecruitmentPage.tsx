import React, { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { api } from '@/services/api'
import type { LiveRecruitmentOpening } from '@/types/recruitment'

export const LiveRecruitmentPage: React.FC = () => {
  const queryClient = useQueryClient()
  const [title, setTitle] = useState('')
  const [department, setDepartment] = useState('')
  const [companyId, setCompanyId] = useState('')
  const organization = useQuery({ queryKey: ['organization'], queryFn: api.organization.list })
  const openings = useQuery({ queryKey: ['live-recruitment-openings'], queryFn: api.recruitment.listOpenings })
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['live-recruitment-openings'] })
  const create = useMutation({
    mutationFn: () => api.recruitment.createOpening({
      title: title.trim(), department: department.trim(), company_id: companyId,
    }),
    onSuccess: () => {
      setTitle('')
      setDepartment('')
      setCompanyId('')
      void refresh()
    },
  })
  const update = useMutation({
    mutationFn: ({ opening, status }: { opening: LiveRecruitmentOpening; status: LiveRecruitmentOpening['status'] }) =>
      api.recruitment.updateOpeningStatus(opening.id, status, opening.status),
    onSettled: () => { void refresh() },
  })
  const companies = organization.data?.companies ?? []

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">Recruitment & Onboarding</h2>
        <p className="mt-1 text-sm text-slate-500">Manage live job openings across the group.</p>
      </div>
      <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-900">
        Candidate applications and onboarding are not yet available in live mode. Do not enter candidate details here.
      </p>
      {(organization.isError || openings.isError) && (
        <p role="alert" className="text-sm text-rose-700">Unable to load openings or companies. Reload and try again.</p>
      )}
      <form className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-2"
        onSubmit={(event) => { event.preventDefault(); create.mutate() }}>
        <label className="text-xs font-semibold text-slate-700">
          Job title
          <Input required maxLength={200} value={title} onChange={(event) => setTitle(event.target.value)} />
        </label>
        <label className="text-xs font-semibold text-slate-700">
          Department
          <Input required maxLength={120} value={department} onChange={(event) => setDepartment(event.target.value)} />
        </label>
        <label className="text-xs font-semibold text-slate-700">
          Company
          <select required value={companyId} onChange={(event) => setCompanyId(event.target.value)}
            className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs">
            <option value="">Select a company</option>
            {companies.filter((company) => company.is_active).map((company) => (
              <option key={company.id} value={company.id}>{company.name}</option>
            ))}
          </select>
        </label>
        <Button type="submit" className="self-end" disabled={create.isPending || !organization.isSuccess}>
          {create.isPending ? 'Saving...' : 'Create opening'}
        </Button>
        {create.isError && <p role="alert" className="text-xs text-rose-700">
          {create.error instanceof Error ? create.error.message : 'Unable to create the opening.'}
        </p>}
      </form>
      <section className="rounded-2xl border border-slate-200 bg-white">
        <h3 className="border-b border-slate-100 p-4 font-bold text-slate-900">Job openings</h3>
        {update.isError && <p role="alert" className="p-4 text-xs text-rose-700">
          {update.error instanceof Error ? update.error.message : 'Unable to update the opening.'}
        </p>}
        {openings.isLoading ? <p className="p-4 text-sm text-slate-500">Loading openings...</p>
          : openings.isSuccess && openings.data.length === 0
            ? <p className="p-4 text-sm text-slate-500">No openings yet.</p>
            : <div className="divide-y divide-slate-100">
              {openings.data?.map((opening) => (
                <div key={opening.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div>
                    <h4 className="font-bold text-slate-900">{opening.title}</h4>
                    <p className="text-xs text-slate-600">{opening.department} · {companies.find(
                      (company) => company.id === opening.companyId
                    )?.name ?? `Unlisted company (${opening.companyId})`}</p>
                  </div>
                  <select aria-label={`Status for ${opening.title}`} value={opening.status} disabled={update.isPending}
                    onChange={(event) => update.mutate({
                      opening, status: event.target.value as LiveRecruitmentOpening['status'],
                    })}
                    className="h-9 rounded-xl border border-slate-200 bg-white px-2 text-xs">
                    <option value="open">Open</option>
                    <option value="paused">Paused</option>
                  </select>
                </div>
              ))}
            </div>}
      </section>
    </div>
  )
}

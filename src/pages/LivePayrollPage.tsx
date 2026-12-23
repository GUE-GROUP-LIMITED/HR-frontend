import React, { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { api } from '@/services/api'
import { useAuth } from '@/contexts/AuthContext'
import type { LivePayrollLine, LivePayrollPeriod } from '@/types/operations'

const formatNaira = (amount: number) => new Intl.NumberFormat('en-NG', {
  style: 'currency', currency: 'NGN', maximumFractionDigits: 0,
}).format(amount)

export const LivePayrollPage: React.FC = () => {
  const { currentUser } = useAuth()
  const queryClient = useQueryClient()
  const now = new Date()
  const [period, setPeriod] = useState(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`)
  const [selectedId, setSelectedId] = useState('')
  const periods = useQuery({ queryKey: ['live-payroll-periods'], queryFn: api.payroll.listPeriods })
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['live-payroll-periods'] })
  const create = useMutation({
    mutationFn: () => api.payroll.createPeriod(period),
    onSuccess: (created) => {
      setSelectedId(created.id)
      void refresh()
    },
  })
  const update = useMutation({
    mutationFn: ({ periodId, lineId, values }: {
      periodId: string; lineId: string; values: Partial<Pick<LivePayrollLine, 'basic_salary' | 'deduction' | 'backlog' | 'allowance'>>
    }) => api.payroll.updateLine(periodId, lineId, values),
    onSuccess: () => { void refresh() },
  })
  const approve = useMutation({
    mutationFn: (periodId: string) => api.payroll.approvePeriod(periodId),
    onSuccess: () => { void refresh() },
  })

  const selected = useMemo(() => {
    const items = periods.data ?? []
    return items.find((item) => item.id === selectedId) ?? items[0]
  }, [periods.data, selectedId])
  const canApprove = currentUser.role === 'super_admin'
  const totals = (selected?.lines ?? []).reduce((sum, line) => ({
    basic: sum.basic + line.basic_salary,
    deductions: sum.deductions + line.deduction,
    backlog: sum.backlog + line.backlog,
    allowance: sum.allowance + line.allowance,
    net: sum.net + line.net_salary,
  }), { basic: 0, deductions: 0, backlog: 0, allowance: 0, net: 0 })

  const changeLine = (
    line: LivePayrollLine,
    field: 'basic_salary' | 'deduction' | 'backlog' | 'allowance',
    value: string
  ) => {
    if (!selected || selected.status === 'group_approved') return
    const amount = Math.max(0, Math.round(Number(value) || 0))
    update.mutate({ periodId: selected.id, lineId: line.id, values: { [field]: amount } })
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">Payroll</h2>
          <p className="mt-1 text-sm text-slate-500">Qualification-based monthly payroll with audited adjustments.</p>
        </div>
        <div className="flex items-center gap-2">
          <Input aria-label="Payroll month" type="month" value={period}
            onChange={(event) => setPeriod(event.target.value)} className="w-44" />
          <Button onClick={() => create.mutate()} disabled={create.isPending || !/^\d{4}-\d{2}$/.test(period)}>
            {create.isPending ? 'Creating...' : 'Create payroll period'}
          </Button>
        </div>
      </div>

      {(periods.isError || create.isError || update.isError || approve.isError) && (
        <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-800">
          Payroll action failed. Reload the period and try again.
        </p>
      )}
      {periods.isLoading ? <p className="text-sm text-slate-500">Loading payroll periods...</p> : (
        <div className="grid gap-4 lg:grid-cols-[220px_minmax(0,1fr)]">
          <aside className="rounded-2xl border border-slate-200 bg-white p-3">
            <h3 className="mb-2 text-xs font-bold text-slate-700">Periods</h3>
            {(periods.data ?? []).length === 0 ? <p className="text-xs text-slate-500">No periods yet.</p> :
              <div className="space-y-1">
                {(periods.data ?? []).map((item) => (
                  <button type="button" key={item.id} onClick={() => setSelectedId(item.id)}
                    className={`w-full rounded-xl px-3 py-2 text-left text-xs ${
                      selected?.id === item.id ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-50'
                    }`}>
                    <span className="block font-bold">{item.period}</span>
                    <span className="text-[10px]">{item.status === 'group_approved' ? 'Approved' : 'Draft'}</span>
                  </button>
                ))}
              </div>}
          </aside>

          {selected ? (
            <section className="rounded-2xl border border-slate-200 bg-white">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4">
                <div>
                  <h3 className="font-bold text-slate-900">{selected.period} payroll</h3>
                  <p className="text-xs text-slate-500">{selected.lines.length} staff · {selected.status === 'group_approved' ? 'Final approved' : 'Editable draft'}</p>
                </div>
                {canApprove && selected.status !== 'group_approved' && (
                  <Button variant="outline" disabled={approve.isPending || selected.lines.length === 0}
                    onClick={() => approve.mutate(selected.id)}>
                    {approve.isPending ? 'Approving...' : 'Give final approval'}
                  </Button>
                )}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 text-slate-500">
                    <tr>
                      {['Staff', 'Qualification', 'Basic', 'Deduction', 'Backlog', 'Allowance', 'Net'].map((header) => (
                        <th key={header} className="px-3 py-2 text-left font-semibold">{header}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {selected.lines.map((line) => (
                      <tr key={line.id} className="border-t border-slate-100">
                        <td className="px-3 py-3">
                          <span className="block font-bold text-slate-800">{line.staff_name}</span>
                          <span className="text-[10px] text-slate-400">{line.job_title || line.department || 'Staff'}</span>
                        </td>
                        <td className="px-3 py-3 text-slate-600">{line.qualification || 'Not stated / default ₦20k'}</td>
                        {(['basic_salary', 'deduction', 'backlog', 'allowance'] as const).map((field) => (
                          <td key={field} className="px-2 py-2">
                            {selected.status === 'group_approved' ? formatNaira(line[field]) :
                              <Input aria-label={`${line.staff_name} ${field}`}
                                type="number" min="0" step="1" value={line[field]}
                                onChange={(event) => changeLine(line, field, event.target.value)}
                                className="h-9 w-28 text-right" />}
                          </td>
                        ))}
                        <td className="px-3 py-3 font-bold text-slate-900">{formatNaira(line.net_salary)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="border-t border-slate-200 bg-slate-50 font-bold text-slate-900">
                    <tr>
                      <td colSpan={2} className="px-3 py-3">Totals</td>
                      <td className="px-3 py-3">{formatNaira(totals.basic)}</td>
                      <td className="px-3 py-3">{formatNaira(totals.deductions)}</td>
                      <td className="px-3 py-3">{formatNaira(totals.backlog)}</td>
                      <td className="px-3 py-3">{formatNaira(totals.allowance)}</td>
                      <td className="px-3 py-3">{formatNaira(totals.net)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </section>
          ) : <p className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500">Create a period to prepare payroll.</p>}
        </div>
      )}
    </div>
  )
}

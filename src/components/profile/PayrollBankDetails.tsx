import React, { useEffect, useState } from 'react'
import { api } from '@/services/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

type BankDetails = {
  bank_name: string
  account_holder: string
  account_last_four: string
}

export const PayrollBankDetails: React.FC = () => {
  const [details, setDetails] = useState<BankDetails | null>(null)
  const [bankName, setBankName] = useState('')
  const [accountHolder, setAccountHolder] = useState('')
  const [accountNumber, setAccountNumber] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    api.auth.getPayrollBankDetails().then((result) => {
      if (cancelled) return
      setDetails(result)
      setBankName(result?.bank_name ?? '')
      setAccountHolder(result?.account_holder ?? '')
    }).catch((err: unknown) => {
      if (!cancelled) setError(err instanceof Error ? err.message : 'Unable to load bank details')
    }).finally(() => {
      if (!cancelled) setLoading(false)
    })
    return () => { cancelled = true }
  }, [attempt])

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault()
    setMessage('')
    setError('')
    if (!bankName.trim() || !accountHolder.trim() || !/^[0-9]{6,34}$/.test(accountNumber) || !password) {
      setError('Enter the bank, account holder, a 6-34 digit account number, and your password.')
      return
    }
    setSaving(true)
    try {
      const updated = await api.auth.updatePayrollBankDetails({
        bank_name: bankName.trim(),
        account_holder: accountHolder.trim(),
        account_number: accountNumber,
        password,
      })
      setDetails(updated)
      setBankName(updated.bank_name)
      setAccountHolder(updated.account_holder)
      setAccountNumber('')
      setMessage('Bank details saved.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save bank details')
    } finally {
      setPassword('')
      setSaving(false)
    }
  }

  return (
    <section className="space-y-3 rounded-2xl border border-gue-cream bg-white p-6 shadow-card">
      <h3 className="text-sm font-bold text-gue-navy">Payroll bank details</h3>
      <p className="text-xs text-slate-500">
        These details are not yet connected to payroll processing. Use test data in the development environment.
      </p>
      {loading ? <p className="text-xs text-slate-500">Loading bank details...</p> : error && !details && !bankName ? (
        <div>
          <p role="alert" className="text-xs text-rose-700">{error}</p>
          <Button type="button" variant="outline" onClick={() => {
            setError('')
            setLoading(true)
            setAttempt((value) => value + 1)
          }}>Retry</Button>
        </div>
      ) : (
        <form onSubmit={handleSave} className="space-y-3">
          {details && <p className="text-xs text-slate-600">Current account ends in {details.account_last_four}.</p>}
          <label className="block text-xs font-semibold text-slate-700">
            Bank name
            <Input className="mt-1" value={bankName} onChange={(event) => setBankName(event.target.value)} required maxLength={120} />
          </label>
          <label className="block text-xs font-semibold text-slate-700">
            Account holder name
            <Input className="mt-1" value={accountHolder} onChange={(event) => setAccountHolder(event.target.value)} required maxLength={120} />
          </label>
          <label className="block text-xs font-semibold text-slate-700">
            {details ? 'New account number' : 'Account number'}
            <Input className="mt-1" type="password" inputMode="numeric" autoComplete="off" value={accountNumber} onChange={(event) => setAccountNumber(event.target.value)} required minLength={6} maxLength={34} />
          </label>
          <label className="block text-xs font-semibold text-slate-700">
            Confirm your password
            <Input className="mt-1" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
          </label>
          {message && <p role="status" className="text-xs text-emerald-700">{message}</p>}
          {error && <p role="alert" className="text-xs text-rose-700">{error}</p>}
          <Button type="submit" disabled={saving}>{saving ? 'Saving...' : 'Save bank details'}</Button>
        </form>
      )}
    </section>
  )
}

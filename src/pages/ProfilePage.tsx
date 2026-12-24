import React, { useState } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import { api } from '@/services/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

export const ProfilePage: React.FC = () => {
  const { currentUser, isBackendMode, updateProfile } = useAuth()
  const [name, setName] = useState(currentUser.name)
  const [phone, setPhone] = useState(currentUser.phone ?? '')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [sendingReset, setSendingReset] = useState(false)

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault()
    setMessage('')
    setError('')
    if (!name.trim() || name.trim().length > 120 || phone.length > 50) {
      setError('Enter a name of up to 120 characters and a phone number of up to 50 characters.')
      return
    }
    setSaving(true)
    try {
      await updateProfile({ name: name.trim(), phone: phone.trim() || null })
      setName(name.trim())
      setPhone(phone.trim())
      setMessage('Profile updated.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update profile')
    } finally {
      setSaving(false)
    }
  }

  const handlePasswordReset = async () => {
    setMessage('')
    setError('')
    setSendingReset(true)
    try {
      await api.auth.forgotPassword(currentUser.email)
      setMessage('If the account exists, a password reset email has been sent.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to request a password reset')
    } finally {
      setSendingReset(false)
    }
  }

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h2 className="text-xl font-bold text-gue-navy">My profile</h2>
        <p className="mt-1 text-sm text-slate-500">Update your contact details and manage your password.</p>
      </div>
      {isBackendMode ? (
        <section className="space-y-3 rounded-2xl border border-gue-cream bg-white p-6 shadow-card">
          <h3 className="text-sm font-bold text-gue-navy">Account details</h3>
          <dl className="grid gap-3 sm:grid-cols-2 text-xs">
            <div><dt className="font-semibold text-slate-500">Name</dt><dd className="mt-1 text-slate-900">{currentUser.name}</dd></div>
            <div><dt className="font-semibold text-slate-500">Email</dt><dd className="mt-1 text-slate-900">{currentUser.email}</dd></div>
            <div><dt className="font-semibold text-slate-500">Phone</dt><dd className="mt-1 text-slate-900">{currentUser.phone || 'Not provided'}</dd></div>
            <div><dt className="font-semibold text-slate-500">Department</dt><dd className="mt-1 text-slate-900">{currentUser.department || 'Not provided'}</dd></div>
          </dl>
          <p className="text-xs text-slate-500">Contact an administrator to update account details.</p>
        </section>
      ) : (
        <form onSubmit={handleSave} className="space-y-4 rounded-2xl border border-gue-cream bg-white p-6 shadow-card">
          <label className="block text-xs font-semibold text-slate-700">
            Display name
            <Input className="mt-1" value={name} onChange={(event) => setName(event.target.value)} required maxLength={120} />
          </label>
          <label className="block text-xs font-semibold text-slate-700">
            Phone number
            <Input className="mt-1" type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} maxLength={50} />
          </label>
          <div className="text-xs text-slate-500">Email: {currentUser.email}</div>
          <p className="text-xs text-slate-500">Contact an administrator to change your email or employment details.</p>
          <Button type="submit" disabled={saving}>{saving ? 'Saving...' : 'Save changes'}</Button>
        </form>
      )}
      <div className="space-y-3 rounded-2xl border border-gue-cream bg-white p-6 shadow-card">
        <h3 className="text-sm font-bold text-gue-navy">Password</h3>
        <p className="text-xs text-slate-500">
          {isBackendMode ? 'Request a secure password reset link at your account email.' : 'Password reset is available when connected to the backend.'}
        </p>
        <Button type="button" variant="outline" disabled={!isBackendMode || sendingReset} onClick={handlePasswordReset}>
          {sendingReset ? 'Sending...' : 'Send password reset link'}
        </Button>
      </div>
      {message && <p role="status" className="text-sm font-semibold text-emerald-700">{message}</p>}
      {error && <p role="alert" className="text-sm font-semibold text-rose-700">{error}</p>}
    </div>
  )
}

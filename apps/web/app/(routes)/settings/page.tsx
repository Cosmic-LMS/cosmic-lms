'use client'

import React, { useState, useEffect } from 'react'
import { useTranslations } from 'next-intl'
import { MainLayout } from '@/app/components/layout/MainLayout'
import { ViewState } from '@/app/types'
import { useRouter } from 'next/navigation'
import { Settings as SettingsIcon, ArrowLeft, Check, Loader2, Pencil, X } from 'lucide-react'
import { useProtectedPage } from '@/app/hooks/useProtectedPage'
import { useViewNavigation } from '@/app/hooks/useViewNavigation'
import Loader from '@/app/components/Loader'
import { updateProfileSettings, getProfileSettings, ProfileSaveError, type FieldValidationError } from '@/app/api/settings'
import { ImageUploadInput } from '@/app/components/ui/ImageUploadInput'
import { TimezoneSelect } from '@/app/components/ui/TimezoneSelect'
import { TelegramConnect } from './components/TelegramConnect'
import { PasswordSection } from './components/PasswordSection'

type SaveStatus = 'idle' | 'saving' | 'saved' | 'error'
type ProfileField = 'firstName' | 'lastName' | 'avatarUrl' | 'timezone'

export default function SettingsPage() {
  const t = useTranslations()
  const tSettings = useTranslations('settings')
  const router = useRouter()
  const view = ViewState.PROFILE
  const { userDetails, handleLogout, isLoading, canRender } = useProtectedPage()
  const { navigate } = useViewNavigation()

  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [avatarUrl, setAvatarUrl] = useState('')
  const [timezone, setTimezone] = useState('')
  const [originalTimezone, setOriginalTimezone] = useState('')
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle')
  const [saveError, setSaveError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<ProfileField, string>>>({})
  const [hasChanges, setHasChanges] = useState(false)
  const [isEditingAvatar, setIsEditingAvatar] = useState(false)
  // null while unknown; drives set-vs-change mode in the password section
  const [hasPassword, setHasPassword] = useState<boolean | null>(null)

  // Load timezone from profile; if unset, detect from the browser and persist it
  // silently so notification dates render in the user's local time from the start.
  useEffect(() => {
    if (!canRender) return
    let cancelled = false
    ;(async () => {
      try {
        const profile = await getProfileSettings()
        if (cancelled) return
        setHasPassword(profile.hasPassword ?? null)
        if (profile.timezone) {
          setTimezone(profile.timezone)
          setOriginalTimezone(profile.timezone)
        } else {
          const detected = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
          setTimezone(detected)
          setOriginalTimezone(detected)
          try {
            await updateProfileSettings({ timezone: detected })
          } catch {
            // best-effort; user can still save manually
          }
        }
      } catch {
        // ignore — timezone field just stays empty
      }
    })()
    return () => { cancelled = true }
  }, [canRender])

  // Scroll to anchor on load (e.g. #telegram-connect from notification)
  useEffect(() => {
    const hash = window.location.hash
    if (!hash) return
    const el = document.querySelector(hash)
    if (el) {
      setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: 'center' }), 300)
    }
  }, [canRender])

  // Initialize form with user data
  useEffect(() => {
    if (userDetails) {
      setFirstName(userDetails.firstName || '')
      setLastName(userDetails.lastName || '')
      setAvatarUrl(userDetails?.avatarUrl || '')
    }
  }, [userDetails])

  // Track changes
  useEffect(() => {
    if (userDetails) {
      const originalFirstName = userDetails.firstName || ''
      const originalLastName = userDetails.lastName || ''
      const originalAvatarUrl = userDetails?.avatarUrl || ''
      setHasChanges(
        firstName !== originalFirstName ||
        lastName !== originalLastName ||
        avatarUrl !== originalAvatarUrl ||
        timezone !== originalTimezone
      )
    }
  }, [firstName, lastName, avatarUrl, timezone, originalTimezone, userDetails])

  // Translate the API's per-field validation result into text for that field
  const describeFieldError = (field: ProfileField, error: FieldValidationError): string => {
    if (error.code === 'too_big' && error.max) return tSettings('account.errors.tooLong', { max: error.max })
    if (field === 'timezone') return tSettings('account.errors.timezoneInvalid')
    return tSettings('account.errors.invalid')
  }

  // Called from input handlers, so reading the current render's fieldErrors is safe
  const clearFieldError = (field: ProfileField) => {
    if (!fieldErrors[field]) return
    const next = { ...fieldErrors }
    delete next[field]
    setFieldErrors(next)
    if (Object.keys(next).length === 0) {
      setSaveStatus('idle')
      setSaveError(null)
    }
  }

  const handleSaveProfile = async () => {
    if (!hasChanges || saveStatus === 'saving') return

    setSaveStatus('saving')
    setSaveError(null)
    setFieldErrors({})
    try {
      await updateProfileSettings({
        firstName: firstName.trim() || null,
        lastName: lastName.trim() || null,
        avatarUrl: avatarUrl.trim() || null,
        ...(timezone.trim() && timezone !== originalTimezone ? { timezone: timezone.trim() } : {}),
      })
      setSaveStatus('saved')
      setHasChanges(false)
      // Reload page to refresh user data from API
      window.location.reload()
      setTimeout(() => setSaveStatus('idle'), 2000)
    } catch (error) {
      console.error('Failed to save profile:', error)
      const known: ProfileField[] = ['firstName', 'lastName', 'avatarUrl', 'timezone']
      const fields = error instanceof ProfileSaveError ? error.fields : {}
      const errors: Partial<Record<ProfileField, string>> = {}
      for (const field of known) {
        if (fields[field]) errors[field] = describeFieldError(field, fields[field])
      }
      setFieldErrors(errors)
      setSaveStatus('error')
      if (errors.avatarUrl && Object.keys(errors).length === 1) {
        // The avatar has no text input to hang the message on
        setSaveError(`${tSettings('account.avatar')}: ${errors.avatarUrl}`)
      } else if (Object.keys(errors).length > 0) {
        // Stays until the user edits the flagged field
        setSaveError(tSettings('account.errors.checkFields'))
      } else {
        setSaveError(tSettings('account.errors.generic'))
        setTimeout(() => setSaveStatus((status) => (status === 'error' ? 'idle' : status)), 5000)
      }
    }
  }

  if (isLoading) {
    return <Loader />
  }

  if (!canRender || !userDetails) {
    return null
  }

  return (
    <MainLayout
      currentView={view}
      onNavigate={navigate}
      userName={userDetails.firstName || userDetails.email}
      userEmail={userDetails.email}
      userRoles={userDetails.roles || []}
      avatarUrl={userDetails?.avatarUrl}
      onLogout={handleLogout}
    >
      <div className="max-w-2xl mx-auto space-y-8">
        {/* Header */}
        <div className="flex items-center gap-4">
          <button 
            onClick={() => router.push('/dashboard')}
            className="p-2 rounded-lg bg-[var(--cosmic-bg-card)]/50 border border-slate-800 hover:bg-slate-800 transition-colors"
          >
            <ArrowLeft className="w-5 h-5 text-slate-400" />
          </button>
          <div className="flex items-center gap-3">
            <SettingsIcon className="w-8 h-8 text-indigo-400" />
            <h1 className="text-3xl font-bold text-white">
              {t('common.settings')}
            </h1>
          </div>
        </div>

        {/* Settings Sections */}
        <div className="space-y-6">
          {/* Account Section */}
          <div className="bg-[var(--cosmic-bg-card)]/50 border border-slate-800 rounded-2xl p-6">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h2 className="text-xl font-bold text-white">{tSettings('account.title')}</h2>
                <p className="text-slate-400 text-sm mt-1">{tSettings('account.description')}</p>
              </div>
              {saveStatus !== 'idle' && (
                <span className={`text-sm flex items-center gap-1 ${
                  saveStatus === 'saving' ? 'text-slate-400' :
                  saveStatus === 'saved' ? 'text-green-400' :
                  'text-red-400'
                }`}>
                  {saveStatus === 'saving' && <Loader2 className="w-3 h-3 animate-spin" />}
                  {saveStatus === 'saved' && <Check className="w-3 h-3" />}
                  {saveStatus === 'saving' && tSettings('account.saving')}
                  {saveStatus === 'saved' && tSettings('account.saved')}
                  {saveStatus === 'error' && (saveError || tSettings('account.errors.generic'))}
                </span>
              )}
            </div>

            <div className="space-y-4">
              {/* Avatar + Name layout */}
              <div className="flex items-center gap-4">
                {/* Avatar with edit buttons below */}
                <div className="flex flex-col items-center gap-1">
                  <div className="w-16 h-16 rounded-full bg-gradient-to-tr from-cyan-400 to-blue-600 p-0.5 flex-shrink-0">
                    <div className="w-full h-full rounded-full bg-[var(--cosmic-bg-card)] overflow-hidden">
                      <img
                        src={avatarUrl || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(userDetails.firstName || userDetails.email)}`}
                        alt="Avatar"
                        className="w-full h-full object-cover"
                      />
                    </div>
                  </div>
                  {/* Action buttons */}
                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => setIsEditingAvatar(!isEditingAvatar)}
                      className={`p-1 transition-colors ${isEditingAvatar ? 'text-indigo-400' : 'text-slate-500 hover:text-indigo-400'}`}
                      title={tSettings('account.changeAvatar')}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    {avatarUrl && (
                      <button
                        type="button"
                        onClick={() => setAvatarUrl('')}
                        className="p-1 text-slate-500 hover:text-red-400 transition-colors"
                        title={tSettings('account.removeAvatar')}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* First Name and Last Name inputs */}
                <div className="flex-1 space-y-3">
                  <div>
                    <label htmlFor="firstName" className="block text-sm font-medium text-slate-300 mb-2">
                      {tSettings('account.firstName')}
                    </label>
                    <input
                      id="firstName"
                      type="text"
                      value={firstName}
                      onChange={(e) => { setFirstName(e.target.value); clearFieldError('firstName') }}
                      placeholder={tSettings('account.firstNamePlaceholder')}
                      maxLength={100}
                      aria-invalid={Boolean(fieldErrors.firstName)}
                      aria-describedby={fieldErrors.firstName ? 'firstName-error' : undefined}
                      className={`w-full px-3 py-2 bg-slate-800/50 border rounded-lg text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500 transition-all ${fieldErrors.firstName ? 'border-red-500/70' : 'border-slate-700'}`}
                    />
                    {fieldErrors.firstName && (
                      <p id="firstName-error" className="text-xs text-red-400 mt-1">{fieldErrors.firstName}</p>
                    )}
                  </div>
                  <div>
                    <label htmlFor="lastName" className="block text-sm font-medium text-slate-300 mb-2">
                      {tSettings('account.lastName')}
                    </label>
                    <input
                      id="lastName"
                      type="text"
                      value={lastName}
                      onChange={(e) => { setLastName(e.target.value); clearFieldError('lastName') }}
                      placeholder={tSettings('account.lastNamePlaceholder')}
                      maxLength={100}
                      aria-invalid={Boolean(fieldErrors.lastName)}
                      aria-describedby={fieldErrors.lastName ? 'lastName-error' : undefined}
                      className={`w-full px-3 py-2 bg-slate-800/50 border rounded-lg text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500 transition-all ${fieldErrors.lastName ? 'border-red-500/70' : 'border-slate-700'}`}
                    />
                    {fieldErrors.lastName && (
                      <p id="lastName-error" className="text-xs text-red-400 mt-1">{fieldErrors.lastName}</p>
                    )}
                  </div>
                </div>
              </div>

              {/* Upload panel */}
              {isEditingAvatar && (
                <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-slate-300">{tSettings('account.uploadAvatar')}</span>
                    <button
                      type="button"
                      onClick={() => setIsEditingAvatar(false)}
                      className="p-1 text-slate-400 hover:text-slate-300 transition-colors"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <ImageUploadInput
                    value={avatarUrl}
                    onChange={(url) => {
                      setAvatarUrl(url)
                      clearFieldError('avatarUrl')
                      if (url) setIsEditingAvatar(false)
                    }}
                    entityType="user"
                    entityId={userDetails.id}
                    field="avatarUrl"
                    showPreview={false}
                  />
                </div>
              )}

              {/* Email (read-only) */}
              <div>
                <label className="block text-sm font-medium text-slate-300 mb-2">
                  {tSettings('account.email')}
                </label>
                <input
                  type="email"
                  value={userDetails.email}
                  disabled
                  className="w-full px-4 py-2.5 bg-slate-800/30 border border-slate-700/50 rounded-lg text-slate-400 cursor-not-allowed"
                />
                <p className="text-xs text-slate-500 mt-1">{tSettings('account.emailChangeHint')}</p>
              </div>

              {/* Timezone */}
              <div>
                <label htmlFor="timezone" className="block text-sm font-medium text-slate-300 mb-2">
                  {tSettings('account.timezone')}
                </label>
                <TimezoneSelect
                  id="timezone"
                  value={timezone}
                  onChange={(value) => { setTimezone(value); clearFieldError('timezone') }}
                  placeholder={tSettings('account.timezonePlaceholder')}
                />
                {fieldErrors.timezone ? (
                  <p className="text-xs text-red-400 mt-1">{fieldErrors.timezone}</p>
                ) : (
                  <p className="text-xs text-slate-500 mt-1">{tSettings('account.timezoneHint')}</p>
                )}
              </div>

              {/* Save Button */}
              <div className="pt-4">
                <button
                  onClick={handleSaveProfile}
                  disabled={!hasChanges || saveStatus === 'saving'}
                  className={`px-6 py-2.5 rounded-lg font-medium transition-all ${
                    hasChanges && saveStatus !== 'saving'
                      ? 'bg-indigo-600 hover:bg-indigo-500 text-white'
                      : 'bg-slate-700 text-slate-400 cursor-not-allowed'
                  }`}
                >
                  {saveStatus === 'saving' ? (
                    <span className="flex items-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      {tSettings('account.saving')}
                    </span>
                  ) : (
                    tSettings('account.save')
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Password */}
          <PasswordSection hasPassword={hasPassword} email={userDetails.email} />

          {/* Telegram Connect */}
          <TelegramConnect />
        </div>
      </div>
    </MainLayout>
  )
}

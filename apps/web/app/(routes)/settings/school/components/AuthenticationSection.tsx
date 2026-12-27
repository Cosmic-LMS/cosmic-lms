'use client'

import React, { useState, useEffect } from 'react'
import { useTranslations } from 'next-intl'
import { Eye, EyeOff, Trash2, Copy, Check } from 'lucide-react'
import {
  getOAuthGoogleSettings,
  updateOAuthGoogleSettings,
  deleteOAuthGoogleSettings,
  type OAuthGoogleConfigResponse,
} from '@/app/api/settings'

export function AuthenticationSection() {
  const t = useTranslations('settings')

  const [isConfigured, setIsConfigured] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [showSecret, setShowSecret] = useState(false)
  const [copied, setCopied] = useState(false)

  const [form, setForm] = useState({
    clientId: '',
    clientSecret: '',
    enabled: true,
  })

  const [redirectUri, setRedirectUri] = useState('')

  useEffect(() => {
    loadSettings()
  }, [])

  const loadSettings = async () => {
    try {
      setIsLoading(true)
      const data: OAuthGoogleConfigResponse = await getOAuthGoogleSettings()
      if (data.redirectUri) {
        setRedirectUri(data.redirectUri)
      }
      if (data.configured && data.google) {
        setIsConfigured(true)
        setForm(prev => ({
          ...prev,
          clientId: data.google!.clientId,
          enabled: data.google!.enabled,
        }))
      }
    } catch {
      // Not configured yet
    } finally {
      setIsLoading(false)
    }
  }

  const handleSave = async () => {
    if (!form.clientId || (!isConfigured && !form.clientSecret)) {
      setStatus('error')
      setErrorMessage(t('school.oauth.google.requiredFields'))
      return
    }

    setIsSaving(true)
    setStatus('saving')
    setErrorMessage(null)

    try {
      // Only send clientSecret if it was changed
      const payload = form.clientSecret
        ? form
        : { clientId: form.clientId, enabled: form.enabled }
      await updateOAuthGoogleSettings(payload)
      setStatus('saved')
      setIsConfigured(true)
      setTimeout(() => setStatus('idle'), 2000)
    } catch (error) {
      setStatus('error')
      setErrorMessage(error instanceof Error ? error.message : 'Failed to save')
    } finally {
      setIsSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!confirm(t('school.oauth.google.deleteConfirm'))) return

    setIsDeleting(true)
    try {
      await deleteOAuthGoogleSettings()
      setIsConfigured(false)
      setForm({ clientId: '', clientSecret: '', enabled: true })
      setStatus('idle')
    } catch {
      setStatus('error')
      setErrorMessage('Failed to delete')
    } finally {
      setIsDeleting(false)
    }
  }

  const handleCopyRedirectUri = async () => {
    await navigator.clipboard.writeText(redirectUri)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  if (isLoading) {
    return (
      <div className="animate-pulse space-y-4">
        <div className="h-6 bg-slate-800 rounded w-1/3" />
        <div className="h-10 bg-slate-800 rounded" />
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* Status */}
      {status === 'saved' && (
        <p className="text-sm text-green-400">{t('school.oauth.google.saved')}</p>
      )}
      {status === 'error' && errorMessage && (
        <p className="text-sm text-red-400">{errorMessage}</p>
      )}

      {/* Google OAuth Form */}
      <div className="space-y-4">
        <h4 className="text-sm font-medium text-slate-300">{t('school.oauth.google.title')}</h4>

        {/* Redirect URI (read-only) */}
        <div>
          <label className="block text-sm text-slate-400 mb-1">
            {t('school.oauth.google.redirectUri')}
          </label>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={redirectUri}
              readOnly
              className="flex-1 bg-slate-800/50 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-300 font-mono"
            />
            <button
              onClick={handleCopyRedirectUri}
              className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition-colors"
              title="Copy"
            >
              {copied ? <Check className="w-4 h-4 text-green-400" /> : <Copy className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Client ID */}
        <div>
          <label className="block text-sm text-slate-400 mb-1">
            {t('school.oauth.google.clientId')}
          </label>
          <input
            type="text"
            value={form.clientId}
            onChange={(e) => setForm(prev => ({ ...prev, clientId: e.target.value }))}
            placeholder={t('school.oauth.google.clientIdPlaceholder')}
            className="w-full bg-slate-800/50 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
          />
        </div>

        {/* Client Secret */}
        <div>
          <label className="block text-sm text-slate-400 mb-1">
            {t('school.oauth.google.clientSecret')}
          </label>
          <div className="relative">
            <input
              type={showSecret ? 'text' : 'password'}
              value={form.clientSecret}
              onChange={(e) => setForm(prev => ({ ...prev, clientSecret: e.target.value }))}
              placeholder={isConfigured ? '••••••••••••' : t('school.oauth.google.clientSecretPlaceholder')}
              className="w-full bg-slate-800/50 border border-slate-700 rounded-lg px-3 py-2 pr-10 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowSecret(!showSecret)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
            >
              {showSecret ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Enabled Toggle */}
        <label className="flex items-center gap-3 cursor-pointer">
          <input
            type="checkbox"
            checked={form.enabled}
            onChange={(e) => setForm(prev => ({ ...prev, enabled: e.target.checked }))}
            className="w-4 h-4 rounded border-slate-600 bg-slate-800 text-indigo-500 focus:ring-indigo-500 focus:ring-offset-0"
          />
          <div>
            <span className="text-sm text-white">{t('school.oauth.google.enabled')}</span>
            <p className="text-xs text-slate-500">{t('school.oauth.google.enabledHint')}</p>
          </div>
        </label>

        {/* Help text */}
        <p className="text-xs text-slate-500">
          {t('school.oauth.google.help')}
        </p>

        {/* Actions */}
        <div className="flex items-center gap-3 pt-2">
          <button
            onClick={handleSave}
            disabled={isSaving}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-sm font-medium rounded-lg transition-colors"
          >
            {isSaving ? '...' : isConfigured ? t('school.oauth.google.update') : t('school.oauth.google.save')}
          </button>

          {isConfigured && (
            <button
              onClick={handleDelete}
              disabled={isDeleting}
              className="px-4 py-2 bg-red-900/30 hover:bg-red-900/50 text-red-400 text-sm font-medium rounded-lg transition-colors flex items-center gap-2"
            >
              <Trash2 className="w-4 h-4" />
              {t('school.oauth.google.delete')}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

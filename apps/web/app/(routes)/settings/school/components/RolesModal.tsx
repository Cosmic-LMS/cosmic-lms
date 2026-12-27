'use client'

import React, { useState, useEffect } from 'react'
import { useTranslations } from 'next-intl'
import { X, ShieldCheck, Shield, Loader2 } from 'lucide-react'
import { updateStaffRoles, StaffMember, UserRole } from '@/app/api/settings'

interface RolesModalProps {
  isOpen: boolean
  onClose: () => void
  member: StaffMember
  currentUserId?: string
  onUpdated: (member: StaffMember) => void
}

const roleConfig: { role: UserRole; icon: typeof ShieldCheck; color: string; activeColor: string }[] = [
  {
    role: 'admin',
    icon: ShieldCheck,
    color: 'text-slate-500 border-slate-700',
    activeColor: 'bg-purple-500/20 text-purple-300 border-purple-500/30',
  },
  {
    role: 'teacher',
    icon: Shield,
    color: 'text-slate-500 border-slate-700',
    activeColor: 'bg-blue-500/20 text-blue-300 border-blue-500/30',
  },
]

export function RolesModal({ isOpen, onClose, member, currentUserId, onUpdated }: RolesModalProps) {
  const t = useTranslations('settings')
  const [selectedRoles, setSelectedRoles] = useState<UserRole[]>([])
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const isCurrentUser = member.id === currentUserId

  useEffect(() => {
    if (isOpen) {
      setSelectedRoles([...member.roles])
      setError(null)
    }
  }, [isOpen, member])

  const handleToggle = (role: UserRole) => {
    setSelectedRoles(prev => {
      if (prev.includes(role)) {
        const next = prev.filter(r => r !== role)
        return next.length > 0 ? next : prev
      }
      return [...prev, role]
    })
  }

  const handleSave = async () => {
    setIsSaving(true)
    setError(null)
    try {
      const updated = await updateStaffRoles(member.id, selectedRoles)
      onUpdated({ ...updated, reviewCourseIds: member.reviewCourseIds })
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save')
    } finally {
      setIsSaving(false)
    }
  }

  const hasChanges = JSON.stringify([...selectedRoles].sort()) !== JSON.stringify([...member.roles].sort())

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div className="relative bg-slate-900 border border-slate-700 rounded-2xl shadow-xl w-full max-w-sm">
        <div className="flex items-center justify-between p-6 border-b border-slate-800">
          <div>
            <h3 className="text-lg font-semibold text-white">{t('school.team.rolesModal.title')}</h3>
            <p className="text-sm text-slate-400 mt-1">{member.firstName || member.email}</p>
          </div>
          <button onClick={onClose} className="p-2 rounded-lg hover:bg-slate-800 transition-colors">
            <X className="w-5 h-5 text-slate-400" />
          </button>
        </div>

        <div className="p-6 space-y-3">
          {error && (
            <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-red-300 text-sm">
              {error}
            </div>
          )}

          {roleConfig.map(({ role, icon: Icon, color, activeColor }) => {
            const active = selectedRoles.includes(role)
            const disabled = isCurrentUser && role === 'admin'

            return (
              <label
                key={role}
                className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-all ${
                  active ? activeColor : `bg-slate-800/50 ${color} hover:border-slate-600`
                } ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
              >
                <input
                  type="checkbox"
                  checked={active}
                  onChange={() => !disabled && handleToggle(role)}
                  disabled={disabled}
                  className="w-4 h-4 text-indigo-600 bg-slate-700 border-slate-600 rounded focus:ring-indigo-500"
                />
                <Icon className="w-4 h-4" />
                <div>
                  <div className="text-sm font-medium">{t(`school.team.role.${role}`)}</div>
                  <div className="text-xs text-slate-400">{t(`school.team.rolesInfo.${role}`)}</div>
                </div>
              </label>
            )
          })}
        </div>

        <div className="flex items-center justify-end gap-3 p-6 border-t border-slate-800">
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-300 hover:text-white transition-colors"
          >
            {t('school.team.rolesModal.cancel')}
          </button>
          <button
            onClick={handleSave}
            disabled={isSaving || !hasChanges}
            className="px-4 py-2 text-sm font-medium bg-indigo-600 text-white rounded-lg hover:bg-indigo-500 disabled:opacity-50 transition-colors"
          >
            {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : t('school.team.rolesModal.save')}
          </button>
        </div>
      </div>
    </div>
  )
}

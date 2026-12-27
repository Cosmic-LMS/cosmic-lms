'use client'

import React, { useState, useEffect, useCallback } from 'react'
import { useTranslations } from 'next-intl'
import { X, Search, Loader2, Shield, ShieldCheck, User } from 'lucide-react'
import { searchStudentsForStaff, createStaffFromStudent, StudentSearchResult, StaffMember, UserRole } from '@/app/api/settings'

interface AddStaffModalProps {
  isOpen: boolean
  onClose: () => void
  onAdded: (staff: StaffMember) => void
}

const roleIcons: Record<UserRole, React.ReactNode> = {
  admin: <ShieldCheck className="w-3.5 h-3.5" />,
  teacher: <Shield className="w-3.5 h-3.5" />,
  student: <User className="w-3.5 h-3.5" />,
}

const roleColors: Record<UserRole, { active: string; inactive: string }> = {
  admin: {
    active: 'bg-purple-500/20 text-purple-300 border-purple-500/30',
    inactive: 'bg-slate-800/50 text-slate-500 border-slate-700 hover:border-purple-500/50'
  },
  teacher: {
    active: 'bg-blue-500/20 text-blue-300 border-blue-500/30',
    inactive: 'bg-slate-800/50 text-slate-500 border-slate-700 hover:border-blue-500/50'
  },
  student: {
    active: 'bg-slate-500/20 text-slate-300 border-slate-500/30',
    inactive: 'bg-slate-800/50 text-slate-500 border-slate-700 hover:border-slate-500/50'
  },
}

export function AddStaffModal({ isOpen, onClose, onAdded }: AddStaffModalProps) {
  const t = useTranslations('settings')

  const [searchQuery, setSearchQuery] = useState('')
  const [students, setStudents] = useState<StudentSearchResult[]>([])
  const [isSearching, setIsSearching] = useState(false)
  const [selectedStudent, setSelectedStudent] = useState<StudentSearchResult | null>(null)
  const [selectedRoles, setSelectedRoles] = useState<UserRole[]>(['teacher'])
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Debounced search
  useEffect(() => {
    if (searchQuery.length < 2) {
      setStudents([])
      return
    }

    const timer = setTimeout(async () => {
      setIsSearching(true)
      try {
        const results = await searchStudentsForStaff(searchQuery)
        setStudents(results)
      } catch (err) {
        console.error('Search failed:', err)
      } finally {
        setIsSearching(false)
      }
    }, 300)

    return () => clearTimeout(timer)
  }, [searchQuery])

  // Reset state when modal closes
  useEffect(() => {
    if (!isOpen) {
      setSearchQuery('')
      setStudents([])
      setSelectedStudent(null)
      setSelectedRoles(['teacher'])
      setError(null)
    }
  }, [isOpen])

  const handleToggleRole = (role: UserRole) => {
    setSelectedRoles(prev => {
      if (prev.includes(role)) {
        const newRoles = prev.filter(r => r !== role)
        return newRoles.length > 0 ? newRoles : ['teacher']
      }
      return [...prev, role]
    })
  }

  const handleSubmit = async () => {
    if (!selectedStudent) return

    setIsSubmitting(true)
    setError(null)
    try {
      const newStaff = await createStaffFromStudent(selectedStudent.id, selectedRoles)
      onAdded(newStaff)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add staff member')
    } finally {
      setIsSubmitting(false)
    }
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/60" onClick={onClose} />

      {/* Modal */}
      <div className="relative bg-slate-900 rounded-2xl border border-slate-700 w-full max-w-md mx-4 shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-700">
          <h2 className="text-lg font-semibold text-white">{t('school.team.addModal.title')}</h2>
          <button
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5 text-slate-400" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-4">
          {/* Search */}
          <div>
            <label className="block text-sm font-medium text-slate-300 mb-2">
              {t('school.team.addModal.searchLabel')}
            </label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value)
                  setSelectedStudent(null)
                }}
                placeholder={t('school.team.addModal.searchPlaceholder')}
                className="w-full pl-10 pr-4 py-2.5 bg-slate-800 border border-slate-700 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
              />
              {isSearching && (
                <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 animate-spin" />
              )}
            </div>
          </div>

          {/* Search Results */}
          {students.length > 0 && !selectedStudent && (
            <div className="max-h-48 overflow-y-auto rounded-lg border border-slate-700 divide-y divide-slate-700">
              {students.map(student => (
                <button
                  key={student.id}
                  onClick={() => setSelectedStudent(student)}
                  className="w-full flex items-center gap-3 px-4 py-3 hover:bg-slate-800 transition-colors text-left"
                >
                  {student.avatarUrl ? (
                    <img src={student.avatarUrl} alt="" className="w-8 h-8 rounded-full object-cover" />
                  ) : (
                    <div className="w-8 h-8 rounded-full bg-slate-700 flex items-center justify-center">
                      <span className="text-sm font-medium text-slate-300">
                        {(student.firstName?.[0] ?? student.email[0] ?? '?').toUpperCase()}
                      </span>
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="font-medium text-white truncate">
                      {student.firstName && student.lastName
                        ? `${student.firstName} ${student.lastName}`
                        : student.firstName || student.email}
                    </div>
                    <div className="text-sm text-slate-400 truncate">{student.email}</div>
                  </div>
                </button>
              ))}
            </div>
          )}

          {/* No results */}
          {searchQuery.length >= 2 && !isSearching && students.length === 0 && !selectedStudent && (
            <div className="text-center py-4 text-slate-400 text-sm">
              {t('school.team.addModal.noResults')}
            </div>
          )}

          {/* Selected Student */}
          {selectedStudent && (
            <div className="p-4 bg-slate-800/50 rounded-lg border border-slate-700">
              <div className="flex items-center gap-3 mb-4">
                {selectedStudent.avatarUrl ? (
                  <img src={selectedStudent.avatarUrl} alt="" className="w-10 h-10 rounded-full object-cover" />
                ) : (
                  <div className="w-10 h-10 rounded-full bg-slate-700 flex items-center justify-center">
                    <span className="text-sm font-medium text-slate-300">
                      {(selectedStudent.firstName?.[0] ?? selectedStudent.email[0] ?? '?').toUpperCase()}
                    </span>
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="font-medium text-white">
                    {selectedStudent.firstName && selectedStudent.lastName
                      ? `${selectedStudent.firstName} ${selectedStudent.lastName}`
                      : selectedStudent.firstName || selectedStudent.email}
                  </div>
                  <div className="text-sm text-slate-400">{selectedStudent.email}</div>
                </div>
                <button
                  onClick={() => setSelectedStudent(null)}
                  className="p-1.5 rounded hover:bg-slate-700"
                >
                  <X className="w-4 h-4 text-slate-400" />
                </button>
              </div>

              {/* Role Selection */}
              <div>
                <label className="block text-sm font-medium text-slate-300 mb-2">
                  {t('school.team.addModal.rolesLabel')}
                </label>
                <div className="flex flex-wrap gap-2">
                  {(['teacher', 'admin'] as const).map(role => {
                    const isSelected = selectedRoles.includes(role)
                    return (
                      <button
                        key={role}
                        onClick={() => handleToggleRole(role)}
                        className={`
                          inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-medium border transition-all
                          ${isSelected ? roleColors[role].active : roleColors[role].inactive}
                        `}
                      >
                        {roleIcons[role]}
                        {t(`school.team.role.${role}`)}
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Error */}
          {error && (
            <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-red-300 text-sm">
              {error}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex justify-end gap-3 px-6 py-4 border-t border-slate-700">
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-300 hover:text-white transition-colors"
          >
            {t('school.team.addModal.cancel')}
          </button>
          <button
            onClick={handleSubmit}
            disabled={!selectedStudent || isSubmitting}
            className="px-4 py-2 text-sm font-medium bg-indigo-600 text-white rounded-lg hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center gap-2"
          >
            {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
            {t('school.team.addModal.add')}
          </button>
        </div>
      </div>
    </div>
  )
}

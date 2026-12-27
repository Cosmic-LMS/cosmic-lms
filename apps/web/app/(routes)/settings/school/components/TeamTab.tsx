'use client'

import React, { useState, useEffect, useCallback } from 'react'
import { useTranslations } from 'next-intl'
import { Loader2, Users, Shield, ShieldCheck, User, MoreVertical, UserX, Trash2, Plus, BookOpen } from 'lucide-react'
import { getTeamMembers, updateStaffStatus, deleteStaffMember, StaffMember, UserRole } from '@/app/api/settings'
import { AddStaffModal } from './AddStaffModal'
import { ReviewCoursesModal } from './ReviewCoursesModal'
import { RolesModal } from './RolesModal'

const roleIcons: Record<UserRole, React.ReactNode> = {
  admin: <ShieldCheck className="w-3.5 h-3.5" />,
  teacher: <Shield className="w-3.5 h-3.5" />,
  student: <User className="w-3.5 h-3.5" />,
}

const roleColors: Record<UserRole, string> = {
  admin: 'bg-purple-500/20 text-purple-300 border-purple-500/30',
  teacher: 'bg-blue-500/20 text-blue-300 border-blue-500/30',
  student: 'bg-slate-500/20 text-slate-300 border-slate-500/30',
}

interface TeamTabProps {
  currentUserId?: string
}

export function TeamTab({ currentUserId }: TeamTabProps) {
  const t = useTranslations('settings')

  const [staff, setStaff] = useState<StaffMember[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [savingId, setSavingId] = useState<string | null>(null)
  const [openMenuId, setOpenMenuId] = useState<string | null>(null)
  const [menuPos, setMenuPos] = useState<{ top: number; right: number } | null>(null)
  const [isAddModalOpen, setIsAddModalOpen] = useState(false)
  const [reviewCoursesMember, setReviewCoursesMember] = useState<StaffMember | null>(null)
  const [rolesMember, setRolesMember] = useState<StaffMember | null>(null)

  const loadStaff = useCallback(async () => {
    try {
      setIsLoading(true)
      setError(null)
      const data = await getTeamMembers()
      setStaff(data)
    } catch (err) {
      console.error('Failed to load team:', err)
      setError(err instanceof Error ? err.message : 'Failed to load team')
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    loadStaff()
  }, [loadStaff])

  // Close menu when clicking outside or scrolling
  useEffect(() => {
    const closeMenu = () => { setOpenMenuId(null); setMenuPos(null) }
    if (openMenuId) {
      document.addEventListener('click', closeMenu)
      window.addEventListener('scroll', closeMenu, true)
      return () => {
        document.removeEventListener('click', closeMenu)
        window.removeEventListener('scroll', closeMenu, true)
      }
    }
  }, [openMenuId])

  const handleToggleStatus = async (member: StaffMember) => {
    setSavingId(member.id)
    try {
      const updated = await updateStaffStatus(member.id, !member.isActive)
      setStaff(prev => prev.map(s => s.id === updated.id ? updated : s))
    } catch (err) {
      console.error('Failed to update status:', err)
      setError(err instanceof Error ? err.message : 'Failed to update status')
    } finally {
      setSavingId(null)
      setOpenMenuId(null)
    }
  }

  const handleDelete = async (member: StaffMember) => {
    if (!confirm(t('school.team.deleteConfirm', { name: member.firstName || member.email }))) {
      return
    }

    setSavingId(member.id)
    try {
      await deleteStaffMember(member.id)
      setStaff(prev => prev.filter(s => s.id !== member.id))
    } catch (err) {
      console.error('Failed to delete staff:', err)
      setError(err instanceof Error ? err.message : 'Failed to delete staff member')
    } finally {
      setSavingId(null)
      setOpenMenuId(null)
    }
  }

  const handleStaffAdded = (newStaff: StaffMember) => {
    setStaff(prev => [newStaff, ...prev])
  }

  const formatDate = (dateString: string | null) => {
    if (!dateString) return '-'
    return new Date(dateString).toLocaleDateString()
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="w-8 h-8 animate-spin text-indigo-400" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-indigo-500/10">
            <Users className="w-5 h-5 text-indigo-400" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-white">{t('school.team.title')}</h2>
            <p className="text-sm text-slate-400">{t('school.team.description')}</p>
          </div>
        </div>
        <button
          onClick={() => setIsAddModalOpen(true)}
          className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-500 transition-colors text-sm font-medium"
        >
          <Plus className="w-4 h-4" />
          {t('school.team.add')}
        </button>
      </div>

      {/* Error */}
      {error && (
        <div className="p-4 rounded-lg bg-red-500/10 border border-red-500/20 text-red-300 text-sm">
          {error}
        </div>
      )}

      {/* Staff List */}
      {staff.length === 0 ? (
        <div className="text-center py-12 bg-[var(--cosmic-bg-card)]/50 rounded-2xl border border-slate-800">
          <Users className="w-12 h-12 text-slate-600 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-slate-400">{t('school.team.empty')}</h3>
          <p className="text-sm text-slate-500 mt-1">{t('school.team.emptyDescription')}</p>
        </div>
      ) : (
        <div className="bg-[var(--cosmic-bg-card)]/50 rounded-2xl border border-slate-800 overflow-hidden">
          <table className="w-full">
            <thead>
              <tr className="border-b border-slate-800">
                <th className="text-left text-xs font-medium text-slate-400 uppercase tracking-wider px-6 py-4">
                  {t('school.team.member')}
                </th>
                <th className="text-left text-xs font-medium text-slate-400 uppercase tracking-wider px-6 py-4">
                  {t('school.team.roles')}
                </th>
                <th className="text-left text-xs font-medium text-slate-400 uppercase tracking-wider px-6 py-4">
                  {t('school.team.status')}
                </th>
                <th className="text-left text-xs font-medium text-slate-400 uppercase tracking-wider px-6 py-4">
                  {t('school.team.lastLogin')}
                </th>
                <th className="w-16 pl-2 pr-6 py-4"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {staff.map(member => {
                const isCurrentUser = member.id === currentUserId
                const isSaving = savingId === member.id

                return (
                  <tr key={member.id} className={`hover:bg-slate-800/30 ${!member.isActive ? 'opacity-50' : ''}`}>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        {member.avatarUrl ? (
                          <img
                            src={member.avatarUrl}
                            alt=""
                            className="w-10 h-10 rounded-full object-cover"
                          />
                        ) : (
                          <div className="w-10 h-10 rounded-full bg-slate-700 flex items-center justify-center">
                            <span className="text-sm font-medium text-slate-300">
                              {(member.firstName?.[0] ?? member.email[0] ?? '?').toUpperCase()}
                            </span>
                          </div>
                        )}
                        <div>
                          <div className="font-medium text-white">
                            {member.firstName && member.lastName
                              ? `${member.firstName} ${member.lastName}`
                              : member.firstName || member.email}
                            {isCurrentUser && (
                              <span className="ml-2 text-xs text-slate-500">({t('school.team.you')})</span>
                            )}
                          </div>
                          <div className="text-sm text-slate-400">{member.email}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex flex-wrap gap-2">
                        {(['admin', 'teacher'] as const).filter(role => member.roles.includes(role)).map(role => (
                            <span
                              key={role}
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${roleColors[role]}`}
                            >
                              {roleIcons[role]}
                              {t(`school.team.role.${role}`)}
                            </span>
                          ))}
                      </div>
                      {(member.roles.includes('teacher') || member.roles.includes('admin')) &&
                        member.reviewCourseIds && member.reviewCourseIds.length > 0 && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs bg-amber-500/15 text-amber-300 border border-amber-500/25 mt-1">
                          <BookOpen className="w-3 h-3" />
                          {t('school.team.reviewCourses.badge', { count: member.reviewCourseIds.length })}
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      <span className={`
                        inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium
                        ${member.isActive
                          ? 'bg-green-500/20 text-green-300'
                          : 'bg-red-500/20 text-red-300'
                        }
                      `}>
                        {member.isActive ? t('school.team.active') : t('school.team.inactive')}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-sm text-slate-400">
                      {formatDate(member.lastLoginAt)}
                    </td>
                    <td className="pl-2 pr-6 py-4">
                      {!isCurrentUser && (
                        <div>
                          <button
                            onClick={(e) => {
                              e.stopPropagation()
                              if (openMenuId === member.id) {
                                setOpenMenuId(null)
                                setMenuPos(null)
                              } else {
                                const rect = e.currentTarget.getBoundingClientRect()
                                setMenuPos({ top: rect.bottom + 4, right: window.innerWidth - rect.right })
                                setOpenMenuId(member.id)
                              }
                            }}
                            className="p-2 rounded-lg hover:bg-slate-800 transition-colors"
                          >
                            <MoreVertical className="w-4 h-4 text-slate-400" />
                          </button>

                          {openMenuId === member.id && menuPos && (
                            <div
                              className="fixed min-w-48 w-max bg-slate-800 rounded-lg shadow-lg border border-slate-700 py-1 z-50"
                              style={{ top: menuPos.top, right: menuPos.right }}
                            >
                              <button
                                onClick={() => {
                                  setRolesMember(member)
                                  setOpenMenuId(null)
                                }}
                                className="w-full flex items-center gap-2 px-4 py-2 text-sm text-slate-300 hover:bg-slate-700"
                              >
                                <Shield className="w-4 h-4" />
                                <span className="whitespace-nowrap">{t('school.team.manageRoles')}</span>
                              </button>
                              {(member.roles.includes('teacher') || member.roles.includes('admin')) && (
                                <button
                                  onClick={() => {
                                    setReviewCoursesMember(member)
                                    setOpenMenuId(null)
                                  }}
                                  className="w-full flex items-center gap-2 px-4 py-2 text-sm text-slate-300 hover:bg-slate-700"
                                >
                                  <BookOpen className="w-4 h-4" />
                                  {t('school.team.reviewCourses.menuItem')}
                                </button>
                              )}
                              <div className="border-t border-slate-700 my-1" />
                              <button
                                onClick={() => handleToggleStatus(member)}
                                disabled={isSaving}
                                className="w-full flex items-center gap-2 px-4 py-2 text-sm text-slate-300 hover:bg-slate-700"
                              >
                                <UserX className="w-4 h-4" />
                                {member.isActive ? t('school.team.deactivate') : t('school.team.activate')}
                              </button>
                              <button
                                onClick={() => handleDelete(member)}
                                disabled={isSaving}
                                className="w-full flex items-center gap-2 px-4 py-2 text-sm text-red-400 hover:bg-slate-700"
                              >
                                <Trash2 className="w-4 h-4" />
                                {t('school.team.delete')}
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Info */}
      <div className="bg-slate-800/30 border border-slate-700 rounded-xl p-4">
        <h4 className="text-sm font-medium text-slate-300 mb-2">{t('school.team.rolesInfo.title')}</h4>
        <ul className="space-y-2 text-sm text-slate-400">
          <li className="flex items-center gap-2">
            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs ${roleColors.admin}`}>
              {roleIcons.admin} {t('school.team.role.admin')}
            </span>
            <span>{t('school.team.rolesInfo.admin')}</span>
          </li>
          <li className="flex items-center gap-2">
            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs ${roleColors.teacher}`}>
              {roleIcons.teacher} {t('school.team.role.teacher')}
            </span>
            <span>{t('school.team.rolesInfo.teacher')}</span>
          </li>
        </ul>
      </div>

      {/* Add Staff Modal */}
      <AddStaffModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        onAdded={handleStaffAdded}
      />

      {/* Roles Modal */}
      {rolesMember && (
        <RolesModal
          isOpen={!!rolesMember}
          onClose={() => setRolesMember(null)}
          member={rolesMember}
          currentUserId={currentUserId}
          onUpdated={(updated) => {
            setStaff(prev => prev.map(s => s.id === updated.id ? updated : s))
            setRolesMember(null)
          }}
        />
      )}

      {/* Review Courses Modal */}
      {reviewCoursesMember && (
        <ReviewCoursesModal
          isOpen={!!reviewCoursesMember}
          onClose={() => setReviewCoursesMember(null)}
          member={reviewCoursesMember}
          onUpdated={(updated) => {
            setStaff(prev => prev.map(s => s.id === updated.id ? updated : s))
          }}
        />
      )}
    </div>
  )
}

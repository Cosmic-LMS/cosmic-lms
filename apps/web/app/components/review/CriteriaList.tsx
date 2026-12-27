'use client'

import React, { useState, useMemo, useEffect } from 'react'
import { useTranslations } from 'next-intl'
import { CriteriaCategory, Criteria } from '@/app/types'
import { Check, X, Minus, ChevronDown, AlertCircle } from 'lucide-react'

interface CriteriaListProps {
  projectCriterias: CriteriaCategory[] | null | undefined
  assignmentCriterias: CriteriaCategory[] | null | undefined
  onCriteriasChange: (criterias: CriteriaCategory[]) => void
  isDisabled: boolean
  viewedAs: 'reviewer' | 'student'
  onNoAccessAllChange?: (checked: boolean) => void
}

type CriteriaStatus = 'Success' | 'Fail' | 'Blocked' | ''

const statusStyles: Record<CriteriaStatus, string> = {
  Success: 'border-emerald-500/30 bg-emerald-500/10',
  Fail: 'border-rose-500/30 bg-rose-500/10',
  Blocked: 'border-amber-500/30 bg-amber-500/10',
  '': 'border-slate-700/50 bg-slate-800/30'
}

export default function CriteriaList({
  projectCriterias,
  assignmentCriterias,
  onCriteriasChange,
  isDisabled,
  viewedAs,
  onNoAccessAllChange
}: CriteriaListProps) {
  const t = useTranslations('assignments.criteria')
  const [expandedItems, setExpandedItems] = useState<Set<string>>(new Set())

  const getStatusLabel = (status: CriteriaStatus) => {
    switch (status) {
      case 'Success': return t('status.success')
      case 'Fail': return t('status.fail')
      case 'Blocked': return t('status.blocked')
      default: return t('status.unmarked')
    }
  }

  // Statuses stored as: { [category]: { [criteriaId]: status } }
  const [checkboxStates, setCheckboxStates] = useState<{ [category: string]: { [id: string]: CriteriaStatus } }>(() => {
    const states: { [category: string]: { [id: string]: CriteriaStatus } } = {}

    // Initialize from assignmentCriterias if available
    if (assignmentCriterias && assignmentCriterias.length > 0) {
      assignmentCriterias.forEach(cat => {
        if (!cat.category) return
        states[cat.category] = {}
        cat.criteria?.forEach(c => {
          if (c.id) {
            states[cat.category]![c.id] = (c.status || '') as CriteriaStatus
          }
        })
      })
    }
    // Fill in missing categories/criteria from projectCriterias with empty status
    if (projectCriterias && projectCriterias.length > 0) {
      projectCriterias.forEach(cat => {
        if (!cat.category) return
        if (!states[cat.category]) {
          states[cat.category] = {}
        }
        cat.criteria?.forEach(c => {
          if (c.id && states[cat.category]![c.id] === undefined) {
            states[cat.category]![c.id] = ''
          }
        })
      })
    }

    return states
  })

  // Convert checkboxStates to array format for parent (category + id + status only, no text)
  useEffect(() => {
    if (!projectCriterias || projectCriterias.length === 0) return

    const criteriasToSave: CriteriaCategory[] = projectCriterias.map(cat => ({
      category: cat.category,
      criteria: cat.criteria.map(c => ({
        id: c.id,
        status: checkboxStates[cat.category]?.[c.id] || ''
      })) as Criteria[]
    }))

    onCriteriasChange(criteriasToSave)
  }, [checkboxStates, projectCriterias, onCriteriasChange])

  const handleStatusChange = (category: string, criteriaId: string, newStatus: CriteriaStatus) => {
    setCheckboxStates(prev => ({
      ...prev,
      [category]: {
        ...prev[category],
        [criteriaId]: prev[category]?.[criteriaId] === newStatus ? '' : newStatus
      }
    }))
  }

  const handleNoAccessAll = (checked: boolean) => {
    if (!projectCriterias) return

    const newStates: { [category: string]: { [id: string]: CriteriaStatus } } = {}
    projectCriterias.forEach(cat => {
      if (!cat.category) return
      newStates[cat.category] = {}
      cat.criteria?.forEach(c => {
        if (c.id) {
          newStates[cat.category]![c.id] = checked ? 'Blocked' : ''
        }
      })
    })
    setCheckboxStates(newStates)
    onNoAccessAllChange?.(checked)
  }

  const toggleExpanded = (id: string) => {
    setExpandedItems(prev => {
      const next = new Set(prev)
      if (next.has(id)) {
        next.delete(id)
      } else {
        next.add(id)
      }
      return next
    })
  }

  // Count statistics
  const stats = useMemo(() => {
    let total = 0
    let success = 0
    let fail = 0
    let blocked = 0
    let unmarked = 0

    Object.values(checkboxStates).forEach(categoryStates => {
      Object.values(categoryStates).forEach(status => {
        total++
        if (status === 'Success') success++
        else if (status === 'Fail') fail++
        else if (status === 'Blocked') blocked++
        else unmarked++
      })
    })

    return { total, success, fail, blocked, unmarked }
  }, [checkboxStates])

  const allBlocked = stats.total > 0 && stats.blocked === stats.total

  // Use projectCriterias as the source of truth for display
  if (!projectCriterias || projectCriterias.length === 0) {
    return null
  }

  const renderToggleButton = (
    category: string,
    criteriaId: string,
    currentStatus: CriteriaStatus,
    targetStatus: CriteriaStatus,
    icon: React.ReactNode,
    label: string
  ) => {
    const isActive = currentStatus === targetStatus
    return (
      <button
        type="button"
        onClick={() => handleStatusChange(category, criteriaId, targetStatus)}
        disabled={isDisabled}
        className={`inline-flex h-9 w-9 items-center justify-center rounded-xl border transition-all duration-200 ${
          isActive
            ? 'border-white/40 bg-white/20 text-white'
            : 'border-slate-600 bg-slate-700/50 text-slate-400 hover:border-slate-500 hover:text-white'
        } ${isDisabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
        aria-label={label}
      >
        {icon}
      </button>
    )
  }

  return (
    <div className="bg-slate-800/50 border border-slate-700/50 rounded-xl p-6 space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-white">{t(viewedAs === 'student' ? 'titleStudent' : 'title')}</h2>
        <p className="text-slate-400 text-sm mt-1">
          {t(viewedAs === 'student' ? 'descriptionStudent' : 'description')}
        </p>
      </div>

      {/* Stats */}
      <div className="flex flex-wrap gap-3 text-sm">
        <span className="px-2 py-1 rounded bg-slate-700/50 text-slate-300">
          {t('total')}: {stats.total}
        </span>
        {stats.success > 0 && (
          <span className="px-2 py-1 rounded bg-emerald-500/20 text-emerald-400">
            ✓ {stats.success}
          </span>
        )}
        {stats.fail > 0 && (
          <span className="px-2 py-1 rounded bg-rose-500/20 text-rose-400">
            ✗ {stats.fail}
          </span>
        )}
        {stats.blocked > 0 && (
          <span className="px-2 py-1 rounded bg-amber-500/20 text-amber-400">
            − {stats.blocked}
          </span>
        )}
        {stats.unmarked > 0 && (
          <span className="px-2 py-1 rounded bg-slate-600/50 text-slate-400">
            ? {stats.unmarked}
          </span>
        )}
      </div>

      {/* No Access Checkbox (reviewer only) */}
      {viewedAs === 'reviewer' && (
        <div className="flex items-center gap-3 p-3 rounded-lg bg-slate-700/30 border border-slate-600/50">
          <input
            type="checkbox"
            id="no-access-all"
            checked={allBlocked}
            onChange={(e) => handleNoAccessAll(e.target.checked)}
            disabled={isDisabled}
            className="w-4 h-4 rounded border-slate-500 bg-slate-700 text-amber-500 focus:ring-amber-500 focus:ring-offset-0"
          />
          <label htmlFor="no-access-all" className="text-sm text-slate-300 cursor-pointer">
            {t('noAccessAll')}
          </label>
        </div>
      )}

      {/* Categories - iterate over projectCriterias for display */}
      <div className="space-y-3">
        {projectCriterias.map((category) => {
          // For student view, filter out criteria without status AND blocked criteria
          const visibleCriteria = viewedAs === 'student'
            ? category.criteria.filter(c => {
                const status = checkboxStates[category.category]?.[c.id]
                return status && status !== 'Blocked'
              })
            : category.criteria

          if (viewedAs === 'student' && visibleCriteria.length === 0) {
            return null
          }

          return (
            <div key={category.category} className="rounded-xl border border-white/10 bg-white/5 p-4 space-y-2">
              <div className="flex items-start justify-between gap-3">
                <h3 className="text-lg font-semibold text-white/90 min-w-0">{category.category}</h3>
                <span className="text-xs px-2 py-0.5 rounded-full bg-slate-700/50 text-slate-400 flex-shrink-0 mt-1">
                  {t('itemsCount', { count: visibleCriteria.length })}
                </span>
              </div>

              <ul className="space-y-1.5">
                {visibleCriteria.map((criteriaItem) => {
                  const status = checkboxStates[category.category]?.[criteriaItem.id] || '' as CriteriaStatus
                  const isExpanded = expandedItems.has(`${category.category}-${criteriaItem.id}`)
                  const hasAdditionalText = status && (
                    (status === 'Success' && criteriaItem.successText) ||
                    (status === 'Fail' && criteriaItem.failText)
                  )
                  const additionalText = status === 'Success' ? criteriaItem.successText :
                                         status === 'Fail' ? criteriaItem.failText : ''

                  return (
                    <li
                      key={criteriaItem.id}
                      className={`rounded-xl border p-2.5 transition-colors ${statusStyles[status]}`}
                    >
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex flex-col gap-0.5 text-left flex-1">
                          <div className="flex items-center gap-2">
                            <span className={`text-[0.65rem] uppercase tracking-[0.2em] ${
                              status === 'Success' ? 'text-emerald-300/80' :
                              status === 'Fail' ? 'text-rose-300/80' :
                              status === 'Blocked' ? 'text-amber-300/80' :
                              'text-white/50'
                            }`}>
                              {getStatusLabel(status)}
                            </span>
                            {hasAdditionalText && viewedAs === 'reviewer' && (
                              <button
                                onClick={() => toggleExpanded(`${category.category}-${criteriaItem.id}`)}
                                className="inline-flex items-center gap-1 text-slate-400 hover:text-white transition-colors"
                                title={t('whatStudentSees')}
                              >
                                <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isExpanded ? 'rotate-180' : ''}`} />
                              </button>
                            )}
                          </div>
                          {/* Reviewer sees original text from project, student sees successText/failText */}
                          {viewedAs === 'reviewer' ? (
                            <p className="text-sm text-white/90 leading-snug">
                              {criteriaItem.text || criteriaItem.successText || ''}
                            </p>
                          ) : (
                            <p className="text-sm text-white/90 leading-snug">
                              {status === 'Success' ? criteriaItem.successText :
                               status === 'Fail' ? criteriaItem.failText : ''}
                            </p>
                          )}
                        </div>

                        {viewedAs === 'reviewer' && (
                          <div className="mt-1.5 flex items-center gap-1.5 sm:mt-0 sm:ml-3">
                            {renderToggleButton(
                              category.category,
                              criteriaItem.id,
                              status,
                              'Success',
                              <Check className="w-4 h-4" />,
                              t('markSuccess')
                            )}
                            {renderToggleButton(
                              category.category,
                              criteriaItem.id,
                              status,
                              'Fail',
                              <X className="w-4 h-4" />,
                              t('markFail')
                            )}
                            {renderToggleButton(
                              category.category,
                              criteriaItem.id,
                              status,
                              'Blocked',
                              <Minus className="w-4 h-4" />,
                              t('markBlocked')
                            )}
                          </div>
                        )}
                      </div>

                      {/* Expanded text for reviewer */}
                      {isExpanded && hasAdditionalText && viewedAs === 'reviewer' && (
                        <div className="rounded-lg border border-white/10 bg-white/5 p-2.5 mt-2">
                          <p className="text-[0.65rem] uppercase tracking-[0.2em] text-white/50 mb-1.5">
                            {t('whatStudentSees')}
                          </p>
                          <p className="text-xs text-slate-300 leading-relaxed">{additionalText}</p>
                        </div>
                      )}
                    </li>
                  )
                })}
              </ul>
            </div>
          )
        })}
      </div>

      {/* Warning if not all marked - only for reviewer */}
      {viewedAs === 'reviewer' && stats.unmarked > 0 && (
        <div className="flex items-center gap-2 p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-400 text-sm">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{t('remainingToMark', { count: stats.unmarked })}</span>
        </div>
      )}

      {/* Student view - blocked count */}
      {viewedAs === 'student' && stats.blocked > 0 && (
        <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-sm">
          <p className="font-medium text-amber-400 mb-1">{t('accessRequired')}</p>
          <p className="text-slate-400">
            {t('accessRequiredDescription', { count: stats.blocked })}
          </p>
        </div>
      )}
    </div>
  )
}

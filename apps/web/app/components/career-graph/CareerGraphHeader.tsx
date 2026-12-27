'use client'

import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { ZoomIn, ZoomOut, Maximize2, Trash2, Pencil, X, ChevronDown } from 'lucide-react'
import { CareerGraphHeaderProps } from './types'
import { useTranslations } from 'next-intl'

export function CareerGraphHeader({
  professionId,
  professionName,
  professions,
  onProfessionChange,
  nodesCount,
  onZoomIn,
  onZoomOut,
  onReset,
  scale,
  isAdmin,
  onClear,
  isEditMode,
  onToggleEditMode,
  canEdit,
  isDragging,
}: CareerGraphHeaderProps) {
  const t = useTranslations('career')
  const [isDropdownOpen, setIsDropdownOpen] = useState(false)
  const showDropdown = professions && professions.length > 1 && onProfessionChange

  return (
    <>
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        className={`absolute left-0 right-0 top-0 flex items-center justify-between px-6 py-4 pointer-events-none select-none ${isDropdownOpen ? 'z-[100]' : 'z-20'}`}
      >
        {/* Title with optional profession selector */}
        <div className={`flex items-center gap-4 ${isDragging ? 'pointer-events-none' : 'pointer-events-auto'}`}>
          <div className="rounded-2xl border border-white/5 bg-[var(--cosmic-bg-card)]/40 px-5 py-3 shadow-2xl backdrop-blur-xl">
            <div className="flex items-center gap-3">
              {showDropdown ? (
                <div className="relative">
                  <button
                    onClick={() => setIsDropdownOpen(!isDropdownOpen)}
                    className="flex items-center gap-2 text-left transition-colors hover:opacity-80"
                  >
                    <div>
                      <h1 className="text-lg font-bold tracking-tight text-white">{professionName}</h1>
                      <p className="text-[10px] font-medium uppercase tracking-widest text-slate-500">{nodesCount} {t('lessons')}</p>
                    </div>
                    <ChevronDown
                      className={`h-4 w-4 text-slate-400 transition-transform ${isDropdownOpen ? 'rotate-180' : ''}`}
                    />
                  </button>
                  <AnimatePresence>
                    {isDropdownOpen && (
                      <motion.div
                        initial={{ opacity: 0, y: -10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -10 }}
                        className="absolute left-0 top-full z-[100] mt-2 min-w-[220px] rounded-xl border border-white/10 bg-[var(--cosmic-bg-card)]/95 py-2 shadow-2xl backdrop-blur-xl"
                      >
                        {professions.map((profession) => (
                          <button
                            key={profession.id}
                            onClick={() => {
                              onProfessionChange(profession.id)
                              setIsDropdownOpen(false)
                            }}
                            className={`w-full px-4 py-2 text-left text-sm transition-colors hover:bg-white/10 ${
                              professionId === profession.id
                                ? 'bg-indigo-500/20 text-indigo-300'
                                : 'text-slate-300'
                            }`}
                          >
                            {profession.title}
                          </button>
                        ))}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              ) : (
                <div>
                  <h1 className="text-lg font-bold tracking-tight text-white">{professionName}</h1>
                  <p className="text-[10px] font-medium uppercase tracking-widest text-slate-500">{nodesCount} {t('lessons')}</p>
                </div>
              )}
              {isEditMode && (
                <motion.span
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="rounded-full bg-indigo-500/20 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-indigo-400"
                >
                  {t('editor.editMode')}
                </motion.span>
              )}
            </div>
          </div>
        </div>

      {/* Controls */}
      <div className={`flex items-center gap-3 ${isDragging ? 'pointer-events-none' : 'pointer-events-auto'}`}>
        {/* Edit Mode Toggle */}
        {canEdit && (
          <motion.div
            className={`rounded-xl border p-1 shadow-lg backdrop-blur-md transition-colors ${
              isEditMode
                ? 'border-indigo-500/30 bg-indigo-500/10'
                : 'border-white/10 bg-[var(--cosmic-bg-card)]/60'
            }`}
            layout
          >
            <button
              onClick={onToggleEditMode}
              className={`group flex items-center gap-2 rounded-lg px-3 py-1.5 transition-all ${
                isEditMode
                  ? 'text-indigo-300 hover:bg-indigo-500/20'
                  : 'text-slate-400 hover:bg-white/10 hover:text-white'
              }`}
            >
              {isEditMode ? (
                <>
                  <X className="h-4 w-4 transition-transform group-hover:scale-110" />
                  <span className="text-xs font-semibold uppercase tracking-wider">{t('editor.exitEdit')}</span>
                </>
              ) : (
                <>
                  <Pencil className="h-4 w-4 transition-transform group-hover:scale-110" />
                  <span className="text-xs font-semibold uppercase tracking-wider">{t('editor.edit')}</span>
                </>
              )}
            </button>
          </motion.div>
        )}

        {/* Admin Clear Action */}
        {isAdmin && !isEditMode && (
          <div className="rounded-xl border border-red-500/20 bg-red-500/5 p-1 shadow-lg backdrop-blur-md">
            <button
              onClick={onClear}
              className="group flex items-center gap-2 rounded-lg px-3 py-1.5 text-red-400 transition-all hover:bg-red-500/20 hover:text-red-300"
              title={t('clearPath')}
            >
              <Trash2 className="h-4 w-4 transition-transform group-hover:scale-110" />
              <span className="text-xs font-semibold uppercase tracking-wider">{t('clearPath')}</span>
            </button>
          </div>
        )}

        {/* Zoom controls */}
        <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-[var(--cosmic-bg-card)]/60 p-1 shadow-lg backdrop-blur-xl">
          <button
            onClick={onZoomOut}
            className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
            title="Zoom out"
          >
            <ZoomOut className="h-4 w-4" />
          </button>

          <div className="min-w-[48px] text-center">
            <span className="text-xs font-bold tabular-nums text-slate-300">
              {Math.round(scale * 100)}%
            </span>
          </div>

          <button
            onClick={onZoomIn}
            className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
            title="Zoom in"
          >
            <ZoomIn className="h-4 w-4" />
          </button>

          <div className="mx-1 h-4 w-px bg-slate-700/50" />

          <button
            onClick={onReset}
            className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
            title="Reset view"
          >
            <Maximize2 className="h-4 w-4" />
          </button>
        </div>
      </div>
      </motion.div>

      {/* Click outside to close dropdown */}
      {isDropdownOpen && (
        <div
          className="fixed inset-0 z-[99]"
          onClick={() => setIsDropdownOpen(false)}
        />
      )}
    </>
  )
}

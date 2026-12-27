'use client'

import React, { useState, useCallback } from 'react'
import { useTranslations } from 'next-intl'
import {
  DndContext,
  DragEndEvent,
  PointerSensor,
  KeyboardSensor,
  closestCenter,
  useSensor,
  useSensors
} from '@dnd-kit/core'
import {
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  useSortable,
  arrayMove
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import {
  Plus,
  GripVertical,
  Trash2,
  ChevronDown,
  ChevronRight,
  Edit2,
  Check,
  X
} from 'lucide-react'
import { CriteriaCategory, Criteria } from '@/app/types'

// Generate unique ID
function generateId(): string {
  return `c-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`
}

interface CriteriaEditorProps {
  criterias: CriteriaCategory[]
  onChange: (criterias: CriteriaCategory[]) => void
}

export function CriteriaEditor({ criterias, onChange }: CriteriaEditorProps) {
  const t = useTranslations('settings')
  const [expandedCategories, setExpandedCategories] = useState<Set<number>>(new Set([0]))
  const [editingCategory, setEditingCategory] = useState<number | null>(null)
  const [editingCriteria, setEditingCriteria] = useState<string | null>(null)

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )

  const toggleCategory = (index: number) => {
    setExpandedCategories((prev) => {
      const next = new Set(prev)
      if (next.has(index)) {
        next.delete(index)
      } else {
        next.add(index)
      }
      return next
    })
  }

  const addCategory = () => {
    const newCategory: CriteriaCategory = {
      category: t('school.projects.criteria.newCategory'),
      criteria: []
    }
    onChange([...criterias, newCategory])
    setExpandedCategories((prev) => new Set([...prev, criterias.length]))
    setEditingCategory(criterias.length)
  }

  const updateCategoryName = (index: number, name: string) => {
    const existing = criterias[index]
    if (!existing) return
    const updated = [...criterias]
    updated[index] = { category: name, criteria: existing.criteria }
    onChange(updated)
  }

  const deleteCategory = (index: number) => {
    if (!confirm(t('school.projects.criteria.deleteCategoryConfirm'))) return
    const updated = criterias.filter((_, i) => i !== index)
    onChange(updated)
  }

  const addCriteria = (categoryIndex: number) => {
    const existing = criterias[categoryIndex]
    if (!existing) return
    const newCriteria: Criteria = {
      id: generateId(),
      text: '',
      successText: '',
      failText: ''
    }
    const updated = [...criterias]
    updated[categoryIndex] = {
      category: existing.category,
      criteria: [...existing.criteria, newCriteria]
    }
    onChange(updated)
    setEditingCriteria(newCriteria.id)
  }

  const updateCriteria = (categoryIndex: number, criteriaId: string, updates: Partial<Criteria>) => {
    const existing = criterias[categoryIndex]
    if (!existing) return
    const updated = [...criterias]
    updated[categoryIndex] = {
      category: existing.category,
      criteria: existing.criteria.map((c) =>
        c.id === criteriaId ? { ...c, ...updates } : c
      )
    }
    onChange(updated)
  }

  const deleteCriteria = (categoryIndex: number, criteriaId: string) => {
    const existing = criterias[categoryIndex]
    if (!existing) return
    const updated = [...criterias]
    updated[categoryIndex] = {
      category: existing.category,
      criteria: existing.criteria.filter((c) => c.id !== criteriaId)
    }
    onChange(updated)
  }

  const handleCategoryDragEnd = (event: DragEndEvent) => {
    const { active, over } = event
    if (over && active.id !== over.id) {
      const oldIndex = criterias.findIndex((_, i) => `category-${i}` === active.id)
      const newIndex = criterias.findIndex((_, i) => `category-${i}` === over.id)
      onChange(arrayMove(criterias, oldIndex, newIndex))
    }
  }

  const handleCriteriaDragEnd = useCallback(
    (categoryIndex: number) => (event: DragEndEvent) => {
      const { active, over } = event
      if (over && active.id !== over.id) {
        const category = criterias[categoryIndex]
        if (!category) return
        const oldIndex = category.criteria.findIndex((c) => c.id === active.id)
        const newIndex = category.criteria.findIndex((c) => c.id === over.id)
        const updated = [...criterias]
        updated[categoryIndex] = {
          category: category.category,
          criteria: arrayMove(category.criteria, oldIndex, newIndex)
        }
        onChange(updated)
      }
    },
    [criterias, onChange]
  )

  return (
    <div className="space-y-4">
      {/* Categories List */}
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={handleCategoryDragEnd}
      >
        <SortableContext
          items={criterias.map((_, i) => `category-${i}`)}
          strategy={verticalListSortingStrategy}
        >
          <div className="space-y-3">
            {criterias.map((category, categoryIndex) => (
              <SortableCategory
                key={`category-${categoryIndex}`}
                id={`category-${categoryIndex}`}
                category={category}
                categoryIndex={categoryIndex}
                isExpanded={expandedCategories.has(categoryIndex)}
                isEditing={editingCategory === categoryIndex}
                editingCriteria={editingCriteria}
                onToggle={() => toggleCategory(categoryIndex)}
                onStartEdit={() => setEditingCategory(categoryIndex)}
                onEndEdit={() => setEditingCategory(null)}
                onUpdateName={(name) => updateCategoryName(categoryIndex, name)}
                onDelete={() => deleteCategory(categoryIndex)}
                onAddCriteria={() => addCriteria(categoryIndex)}
                onUpdateCriteria={(id, updates) => updateCriteria(categoryIndex, id, updates)}
                onDeleteCriteria={(id) => deleteCriteria(categoryIndex, id)}
                onStartEditCriteria={(id) => setEditingCriteria(id)}
                onEndEditCriteria={() => setEditingCriteria(null)}
                onCriteriaDragEnd={handleCriteriaDragEnd(categoryIndex)}
                sensors={sensors}
                t={t}
              />
            ))}
          </div>
        </SortableContext>
      </DndContext>

      {/* Add Category Button */}
      <button
        type="button"
        onClick={addCategory}
        className="flex items-center gap-2 w-full px-4 py-3 border-2 border-dashed border-slate-700 hover:border-indigo-500/50 rounded-lg text-slate-400 hover:text-indigo-400 transition-colors"
      >
        <Plus className="w-4 h-4" />
        {t('school.projects.criteria.addCategory')}
      </button>

      {/* Empty State */}
      {criterias.length === 0 && (
        <div className="text-center py-8 text-slate-500 text-sm">
          {t('school.projects.criteria.empty')}
        </div>
      )}
    </div>
  )
}

// Sortable Category Component
interface SortableCategoryProps {
  id: string
  category: CriteriaCategory
  categoryIndex: number
  isExpanded: boolean
  isEditing: boolean
  editingCriteria: string | null
  onToggle: () => void
  onStartEdit: () => void
  onEndEdit: () => void
  onUpdateName: (name: string) => void
  onDelete: () => void
  onAddCriteria: () => void
  onUpdateCriteria: (id: string, updates: Partial<Criteria>) => void
  onDeleteCriteria: (id: string) => void
  onStartEditCriteria: (id: string) => void
  onEndEditCriteria: () => void
  onCriteriaDragEnd: (event: DragEndEvent) => void
  sensors: ReturnType<typeof useSensors>
  t: (key: string) => string
}

function SortableCategory({
  id,
  category,
  isExpanded,
  isEditing,
  editingCriteria,
  onToggle,
  onStartEdit,
  onEndEdit,
  onUpdateName,
  onDelete,
  onAddCriteria,
  onUpdateCriteria,
  onDeleteCriteria,
  onStartEditCriteria,
  onEndEditCriteria,
  onCriteriaDragEnd,
  sensors,
  t
}: SortableCategoryProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id })
  const [editValue, setEditValue] = useState(category.category)

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1
  }

  const handleSaveName = () => {
    onUpdateName(editValue.trim() || category.category)
    onEndEdit()
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      className="bg-slate-800/50 border border-slate-700 rounded-lg overflow-hidden"
    >
      {/* Category Header */}
      <div className="flex items-center gap-2 px-3 py-2 bg-slate-800/80">
        <button
          type="button"
          {...attributes}
          {...listeners}
          className="p-1 text-slate-500 hover:text-slate-300 cursor-grab"
        >
          <GripVertical className="w-4 h-4" />
        </button>

        <button type="button" onClick={onToggle} className="p-1 text-slate-400 hover:text-white">
          {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
        </button>

        {isEditing ? (
          <div className="flex-1 flex items-center gap-2">
            <input
              type="text"
              value={editValue}
              onChange={(e) => setEditValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSaveName()
                if (e.key === 'Escape') onEndEdit()
              }}
              autoFocus
              className="flex-1 bg-slate-700 border border-slate-600 rounded px-2 py-1 text-sm text-white focus:outline-none focus:border-indigo-500"
            />
            <button type="button" onClick={handleSaveName} className="p-1 text-emerald-400 hover:text-emerald-300">
              <Check className="w-4 h-4" />
            </button>
            <button type="button" onClick={onEndEdit} className="p-1 text-slate-400 hover:text-slate-300">
              <X className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <>
            <span className="flex-1 text-sm font-medium text-white">{category.category}</span>
            <span className="text-xs text-slate-500">
              {category.criteria?.length || 0} {t('school.projects.criteria.items')}
            </span>
            <button
              type="button"
              onClick={onStartEdit}
              className="p-1 text-slate-400 hover:text-indigo-400"
            >
              <Edit2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onDelete}
              className="p-1 text-slate-400 hover:text-red-400"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </>
        )}
      </div>

      {/* Criteria List */}
      {isExpanded && (
        <div className="p-3 space-y-2">
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onCriteriaDragEnd}>
            <SortableContext
              items={category.criteria?.map((c) => c.id) || []}
              strategy={verticalListSortingStrategy}
            >
              {category.criteria?.map((criteria) => (
                <SortableCriteria
                  key={criteria.id}
                  criteria={criteria}
                  isEditing={editingCriteria === criteria.id}
                  onStartEdit={() => onStartEditCriteria(criteria.id)}
                  onEndEdit={onEndEditCriteria}
                  onUpdate={(updates) => onUpdateCriteria(criteria.id, updates)}
                  onDelete={() => onDeleteCriteria(criteria.id)}
                  t={t}
                />
              ))}
            </SortableContext>
          </DndContext>

          {/* Add Criteria Button */}
          <button
            type="button"
            onClick={onAddCriteria}
            className="flex items-center gap-2 w-full px-3 py-2 border border-dashed border-slate-600 hover:border-indigo-500/50 rounded text-sm text-slate-400 hover:text-indigo-400 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            {t('school.projects.criteria.addCriteria')}
          </button>
        </div>
      )}
    </div>
  )
}

// Sortable Criteria Component
interface SortableCriteriaProps {
  criteria: Criteria
  isEditing: boolean
  onStartEdit: () => void
  onEndEdit: () => void
  onUpdate: (updates: Partial<Criteria>) => void
  onDelete: () => void
  t: (key: string) => string
}

function SortableCriteria({
  criteria,
  isEditing,
  onStartEdit,
  onEndEdit,
  onUpdate,
  onDelete,
  t
}: SortableCriteriaProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: criteria.id
  })

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1
  }

  if (isEditing) {
    return (
      <div
        ref={setNodeRef}
        style={style}
        className="bg-[var(--cosmic-bg-card)]/50 border border-indigo-500/30 rounded-lg p-3 space-y-3"
      >
        <div>
          <label className="block text-xs font-medium text-slate-400 mb-1">
            {t('school.projects.criteria.text')}
          </label>
          <textarea
            value={criteria.text}
            onChange={(e) => onUpdate({ text: e.target.value })}
            placeholder={t('school.projects.criteria.textPlaceholder')}
            rows={2}
            className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 resize-none"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-emerald-400 mb-1">
              {t('school.projects.criteria.successText')}
            </label>
            <input
              type="text"
              value={criteria.successText || ''}
              onChange={(e) => onUpdate({ successText: e.target.value })}
              placeholder={t('school.projects.criteria.successPlaceholder')}
              className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-red-400 mb-1">
              {t('school.projects.criteria.failText')}
            </label>
            <input
              type="text"
              value={criteria.failText || ''}
              onChange={(e) => onUpdate({ failText: e.target.value })}
              placeholder={t('school.projects.criteria.failPlaceholder')}
              className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-red-500"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={onEndEdit}
            className="flex items-center gap-1 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-sm rounded transition-colors"
          >
            <Check className="w-3.5 h-3.5" />
            {t('school.projects.criteria.done')}
          </button>
        </div>
      </div>
    )
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      className="flex items-start gap-2 bg-[var(--cosmic-bg-card)]/30 border border-slate-700/50 rounded-lg p-2 group hover:border-slate-600"
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        className="p-1 mt-0.5 text-slate-600 hover:text-slate-400 cursor-grab opacity-0 group-hover:opacity-100 transition-opacity"
      >
        <GripVertical className="w-3.5 h-3.5" />
      </button>

      <div className="flex-1 min-w-0">
        <p className="text-sm text-slate-300 truncate">
          {criteria.text || <span className="text-slate-500 italic">{t('school.projects.criteria.noText')}</span>}
        </p>
        {(criteria.successText || criteria.failText) && (
          <div className="flex gap-3 mt-1 text-xs">
            {criteria.successText && (
              <span className="text-emerald-500 truncate max-w-[120px]">+ {criteria.successText}</span>
            )}
            {criteria.failText && (
              <span className="text-red-500 truncate max-w-[120px]">- {criteria.failText}</span>
            )}
          </div>
        )}
      </div>

      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
        <button
          type="button"
          onClick={onStartEdit}
          className="p-1 text-slate-400 hover:text-indigo-400"
        >
          <Edit2 className="w-3.5 h-3.5" />
        </button>
        <button type="button" onClick={onDelete} className="p-1 text-slate-400 hover:text-red-400">
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  )
}

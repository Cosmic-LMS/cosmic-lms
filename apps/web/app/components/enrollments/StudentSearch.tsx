'use client'

import { useState, useEffect, useRef } from 'react'
import { Search, X, User } from 'lucide-react'
import { searchStudents, StudentSearchResult } from '@/app/api/enrollments'
import { useTranslations } from 'next-intl'

interface StudentSearchProps {
  onSelectStudent: (student: StudentSearchResult | null) => void
  selectedStudent: StudentSearchResult | null
}

export function StudentSearch({ onSelectStudent, selectedStudent }: StudentSearchProps) {
  const t = useTranslations('enrollments')
  const [searchQuery, setSearchQuery] = useState('')
  const [searchResults, setSearchResults] = useState<StudentSearchResult[]>([])
  const [isSearching, setIsSearching] = useState(false)
  const [showDropdown, setShowDropdown] = useState(false)
  const searchRef = useRef<HTMLDivElement>(null)

  // Debounced search
  useEffect(() => {
    if (!searchQuery || searchQuery.length < 2) {
      setSearchResults([])
      setShowDropdown(false)
      return
    }

    const timer = setTimeout(async () => {
      setIsSearching(true)
      try {
        const results = await searchStudents(searchQuery)
        setSearchResults(results)
        setShowDropdown(true)
      } catch (error) {
        console.error('Error searching students:', error)
        setSearchResults([])
      } finally {
        setIsSearching(false)
      }
    }, 300)

    return () => clearTimeout(timer)
  }, [searchQuery])

  // Click outside to close dropdown
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (searchRef.current && !searchRef.current.contains(event.target as Node)) {
        setShowDropdown(false)
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const handleSelectStudent = (student: StudentSearchResult) => {
    onSelectStudent(student)
    setSearchQuery('')
    setShowDropdown(false)
    setSearchResults([])
  }

  const handleClearSearch = () => {
    setSearchQuery('')
    setSearchResults([])
    setShowDropdown(false)
  }

  const getStudentDisplayName = (student: StudentSearchResult) => {
    if (student.firstName || student.lastName) {
      return `${student.firstName || ''} ${student.lastName || ''}`.trim()
    }
    return student.email
  }

  if (selectedStudent) {
    return (
      <div className="bg-[var(--cosmic-bg-card)]/50 border border-slate-700 rounded-lg p-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-indigo-600 rounded-full flex items-center justify-center">
            <User className="w-5 h-5 text-white" />
          </div>
          <div>
            <div className="text-sm font-medium text-white">
              {getStudentDisplayName(selectedStudent)}
            </div>
            <div className="text-xs text-slate-400">{selectedStudent.email}</div>
          </div>
        </div>
        <button
          onClick={() => onSelectStudent(null)}
          className="text-sm text-indigo-400 hover:text-indigo-300 transition-colors"
        >
          {t('changeStudent')}
        </button>
      </div>
    )
  }

  return (
    <div className="relative" ref={searchRef}>
      <div className="relative">
        <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-slate-400" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder={t('searchPlaceholder')}
          className="w-full bg-[var(--cosmic-bg-card)]/50 border border-slate-800 text-sm text-slate-200 rounded-lg pl-10 pr-10 py-3 focus:outline-none focus:border-indigo-500/50 focus:ring-1 focus:ring-indigo-500/50 transition-all"
        />
        {searchQuery && (
          <button
            onClick={handleClearSearch}
            className="absolute right-3 top-1/2 transform -translate-y-1/2 text-slate-400 hover:text-slate-200 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {showDropdown && searchResults.length > 0 && (
        <div className="absolute top-full left-0 right-0 mt-2 bg-[var(--cosmic-bg-card)] border border-slate-800 rounded-lg shadow-xl max-h-96 overflow-y-auto z-50">
          {searchResults.map((student) => (
            <button
              key={student.id}
              onClick={() => handleSelectStudent(student)}
              className="w-full flex items-center gap-3 px-4 py-3 hover:bg-slate-800/50 transition-colors text-left border-b border-slate-800 last:border-b-0"
            >
              <div className="w-10 h-10 bg-slate-800 rounded-full flex items-center justify-center flex-shrink-0">
                <User className="w-5 h-5 text-slate-400" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium text-white truncate">
                  {getStudentDisplayName(student)}
                </div>
                <div className="text-xs text-slate-400 truncate">{student.email}</div>
                <div className="text-xs text-slate-500 mt-0.5">
                  {student.enrollmentsCount} {student.enrollmentsCount === 1 ? 'курс' : 'курсов'}
                </div>
              </div>
            </button>
          ))}
        </div>
      )}

      {showDropdown && !isSearching && searchQuery.length >= 2 && searchResults.length === 0 && (
        <div className="absolute top-full left-0 right-0 mt-2 bg-[var(--cosmic-bg-card)] border border-slate-800 rounded-lg shadow-xl p-4 text-center text-sm text-slate-400 z-50">
          Студенты не найдены
        </div>
      )}
    </div>
  )
}

'use client';

import { useState, useEffect, useCallback } from 'react';

interface UseCourseContentStateProps {
  editMode: boolean;
  currentSectionIndex: number;
}

export function useCourseContentState({ editMode, currentSectionIndex }: UseCourseContentStateProps) {
  const [showAllLessons, setShowAllLessons] = useState(editMode);
  const [openSections, setOpenSections] = useState<number[]>([]);
  const [isInitialized, setIsInitialized] = useState(false);

  // Load state from localStorage on mount
  useEffect(() => {
    if (!editMode) {
      const savedShowAll = localStorage.getItem('courseContent.showAllLessons');
      if (savedShowAll !== null) {
        setShowAllLessons(savedShowAll === 'true');
      }
      const savedSections = localStorage.getItem('courseContent.openSections');
      if (savedSections) {
        try {
          setOpenSections(JSON.parse(savedSections));
        } catch {
          // ignore
        }
      }
    }
    setIsInitialized(true);
  }, [editMode]);

  // Save state to localStorage when it changes (only after initialization)
  useEffect(() => {
    if (isInitialized && !editMode) {
      localStorage.setItem('courseContent.showAllLessons', String(showAllLessons));
    }
  }, [showAllLessons, editMode, isInitialized]);

  useEffect(() => {
    if (isInitialized) {
      localStorage.setItem('courseContent.openSections', JSON.stringify(openSections));
    }
  }, [openSections, isInitialized]);

  const handleToggleAllLessons = useCallback(() => {
    const newValue = !showAllLessons;
    setShowAllLessons(newValue);
    // When opening, ensure current section is expanded
    if (newValue && currentSectionIndex >= 0 && !openSections.includes(currentSectionIndex)) {
      setOpenSections(prev => [...prev, currentSectionIndex]);
    }
  }, [showAllLessons, currentSectionIndex, openSections]);

  const toggleSection = useCallback((index: number) => {
    setOpenSections(prev =>
      prev.includes(index)
        ? prev.filter(i => i !== index)
        : [...prev, index]
    );
  }, []);

  return {
    showAllLessons,
    openSections,
    handleToggleAllLessons,
    toggleSection,
  };
}

'use client';

import React, { useState, useRef, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { ChevronDown, Check, Layers } from 'lucide-react';
import { Profession } from '@/app/types';

interface ProfessionSelectorProps {
  professions: Profession[];
  selectedId: number | null;
  onChange: (professionId: number | null) => void;
}

export const ProfessionSelector: React.FC<ProfessionSelectorProps> = ({
  professions,
  selectedId,
  onChange,
}) => {
  const t = useTranslations('dashboard');
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const selectedProfession = professions.find(p => p.id === selectedId);
  const displayLabel = selectedId === null
    ? t('allProfessions')
    : selectedProfession?.title ?? t('allProfessions');

  return (
    <div className="relative" ref={menuRef}>
      <button
        onClick={() => setIsOpen(!isOpen)}
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        className="flex items-center gap-2 px-3 py-1.5 text-sm bg-slate-800/50 border border-slate-700 rounded-lg hover:bg-slate-800 transition-colors text-slate-300"
      >
        <Layers className="w-4 h-4 text-slate-400" />
        <span className="truncate max-w-[200px]">{displayLabel}</span>
        <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && (
        <div
          role="listbox"
          className="absolute right-0 mt-1 w-56 bg-[var(--cosmic-bg-card)] border border-slate-800 rounded-lg shadow-xl z-50 py-1 max-h-64 overflow-y-auto"
        >
          <button
            role="option"
            aria-selected={selectedId === null}
            onClick={() => { onChange(null); setIsOpen(false); }}
            className={`w-full flex items-center gap-2 px-3 py-2 text-sm transition-colors ${
              selectedId === null
                ? 'bg-indigo-500/10 text-indigo-300'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            {selectedId === null && <Check className="w-4 h-4" />}
            <span className={`text-left ${selectedId === null ? '' : 'pl-6'}`}>{t('allProfessions')}</span>
          </button>

          {professions.map(profession => (
            <button
              key={profession.id}
              role="option"
              aria-selected={selectedId === profession.id}
              onClick={() => { onChange(profession.id); setIsOpen(false); }}
              className={`w-full flex items-center gap-2 px-3 py-2 text-sm transition-colors ${
                selectedId === profession.id
                  ? 'bg-indigo-500/10 text-indigo-300'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              {selectedId === profession.id && <Check className="w-4 h-4" />}
              <span className={`text-left ${selectedId === profession.id ? '' : 'pl-6'}`}>{profession.title}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

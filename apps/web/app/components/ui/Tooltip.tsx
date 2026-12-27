'use client'

import React from 'react'
import { HelpCircle } from 'lucide-react'

interface TooltipProps {
  text: string
  className?: string
}

/**
 * A hover-activated tooltip component with help icon
 * Shows informational text when user hovers over the help icon
 */
export const Tooltip: React.FC<TooltipProps> = ({ text, className = '' }) => (
  <div className={`group relative inline-flex ml-1.5 ${className}`}>
    <HelpCircle className="w-4 h-4 text-slate-500 hover:text-slate-400 cursor-help" />
    <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-xs text-slate-300 w-64 opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-200 z-50 shadow-xl pointer-events-none">
      {text}
      <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-slate-700" />
    </div>
  </div>
)

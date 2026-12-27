'use client'

import React from 'react'
import { useTranslations } from 'next-intl'
import { Settings, Blocks, FolderKanban, Database, Users, CreditCard, Sparkles } from 'lucide-react'

export type TabId = 'general' | 'modules' | 'projects' | 'databases' | 'team' | 'payments' | 'ai'

interface Tab {
  id: TabId
  labelKey: string
  icon: React.ReactNode
}

const baseTabs: Tab[] = [
  { id: 'general', labelKey: 'school.tabs.general', icon: <Settings className="w-4 h-4" /> },
  { id: 'modules', labelKey: 'school.tabs.modules', icon: <Blocks className="w-4 h-4" /> },
  { id: 'projects', labelKey: 'school.tabs.projects', icon: <FolderKanban className="w-4 h-4" /> },
  { id: 'team', labelKey: 'school.tabs.team', icon: <Users className="w-4 h-4" /> },
]

const databasesTab: Tab = {
  id: 'databases',
  labelKey: 'school.tabs.databases',
  icon: <Database className="w-4 h-4" />
}

const paymentsTab: Tab = {
  id: 'payments',
  labelKey: 'school.tabs.payments',
  icon: <CreditCard className="w-4 h-4" />
}

const aiTab: Tab = {
  id: 'ai',
  labelKey: 'school.tabs.ai',
  icon: <Sparkles className="w-4 h-4" />
}

interface SchoolTabsProps {
  activeTab: TabId
  onTabChange: (tab: TabId) => void
  showDatabasesTab?: boolean
  showProjectsTab?: boolean
  showPaymentsTab?: boolean
  showAiTab?: boolean
}

export function SchoolTabs({ activeTab, onTabChange, showDatabasesTab = false, showProjectsTab = true, showPaymentsTab = false, showAiTab = false }: SchoolTabsProps) {
  const t = useTranslations('settings')

  let tabs = showProjectsTab ? baseTabs : baseTabs.filter(tab => tab.id !== 'projects')
  if (showDatabasesTab) {
    tabs = [...tabs, databasesTab]
  }
  if (showPaymentsTab) {
    tabs = [...tabs, paymentsTab]
  }
  if (showAiTab) {
    tabs = [...tabs, aiTab]
  }

  return (
    <div className="border-b border-slate-800">
      <nav className="flex gap-1" aria-label="Tabs">
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id
          return (
            <button
              key={tab.id}
              onClick={() => onTabChange(tab.id)}
              className={`
                flex items-center gap-2 px-4 py-3 text-sm font-medium rounded-t-lg transition-colors
                ${isActive
                  ? 'text-indigo-400 bg-slate-800/50 border-b-2 border-indigo-500 -mb-px'
                  : 'text-slate-400 hover:text-slate-300 hover:bg-slate-800/30'
                }
              `}
            >
              {tab.icon}
              <span>{t(tab.labelKey)}</span>
            </button>
          )
        })}
      </nav>
    </div>
  )
}

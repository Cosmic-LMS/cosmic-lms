'use client'

import { ActivityHeatmap } from '@/app/components/profile/ActivityHeatmap'
import { ActivityResponse } from '@/app/api/courses'
import { StudentDetails } from '@/app/api/students'

interface ActivityTabProps {
  activityData: ActivityResponse | null
  recentActivity: StudentDetails['recentActivity']
  t: (key: string) => string
}

export function ActivityTab({ activityData, recentActivity, t }: ActivityTabProps) {
  const formatDate = (dateStr: string | null) => {
    if (!dateStr) return '-'
    return new Date(dateStr).toLocaleDateString()
  }

  return (
    <div className="space-y-6">
      {/* Activity Heatmap */}
      {activityData && (
        <div className="bg-[var(--cosmic-bg-card)]/50 border border-slate-800 rounded-lg p-6">
          <ActivityHeatmap activityData={activityData} />
        </div>
      )}

      {/* Recent Activity */}
      <div className="bg-[var(--cosmic-bg-card)]/50 border border-slate-800 rounded-lg overflow-hidden">
        <div className="p-4 border-b border-slate-800">
          <h3 className="font-medium text-white">{t('recentActivity')}</h3>
        </div>
        {recentActivity.length === 0 ? (
          <div className="text-center py-12 text-slate-400">
            {t('noActivity')}
          </div>
        ) : (
          <div className="divide-y divide-slate-800">
            {recentActivity.map((item, index) => (
              <div key={index} className="p-4 flex items-center gap-4">
                <div className={`w-2 h-2 rounded-full ${
                  item.action === 'completed' ? 'bg-green-400' : 'bg-blue-400'
                }`} />
                <div className="flex-1">
                  <span className="text-white">{item.lessonTitle}</span>
                  <span className="text-slate-400 text-sm ml-2">
                    {item.action === 'completed' ? t('completedLesson') : t('accessedLesson')}
                  </span>
                </div>
                <div className="text-sm text-slate-500">
                  {item.date ? formatDate(item.date) : '-'}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

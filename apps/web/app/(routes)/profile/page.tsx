'use client'

import { useTranslations } from 'next-intl'
import { ViewState } from '@/app/types'
import { MainLayout } from '@/app/components/layout/MainLayout'
import { Profile } from '@/app/components/profile/Profile'
import { useDashboardData } from '@/app/hooks/useDashboardData'
import { useViewNavigation } from '@/app/hooks/useViewNavigation'
import Loader from '@/app/components/Loader'
import { ProfileSkeleton, LoadErrorState } from '@/app/components/ui/LoadingState'

export default function ProfilePage() {
  const t = useTranslations('common')
  const { data, auth, retryLoad } = useDashboardData()
  const { navigate } = useViewNavigation()

  if (auth.isLoading) {
    return <Loader />
  }

  if (!auth.canRender || !auth.userDetails) {
    return null
  }

  return (
    <MainLayout
      currentView={ViewState.PROFILE}
      onNavigate={navigate}
      userName={auth.userDetails.firstName || auth.userDetails.email}
      userEmail={auth.userDetails.email}
      userRoles={auth.userDetails.roles || []}
      avatarUrl={auth.userDetails?.avatarUrl}
      onLogout={auth.handleLogout}
    >
      {data.loading ? (
        <ProfileSkeleton />
      ) : data.loadError ? (
        <LoadErrorState
          errorType={data.errorType}
          title={t('loadError')}
          description={t('loadErrorDescription')}
          retryLabel={t('retry')}
          onRetry={retryLoad}
        />
      ) : (
        <div className="animate-fade-in">
          <Profile
            courses={data.courses}
            activityData={data.activityData}
            userName={auth.userDetails.firstName || auth.userDetails.email}
            avatarUrl={auth.userDetails?.avatarUrl}
            totalCoursesCompleted={data.totalCoursesCompleted}
            totalLessonsCompleted={data.totalLessonsCompleted}
          />
        </div>
      )}
    </MainLayout>
  )
}

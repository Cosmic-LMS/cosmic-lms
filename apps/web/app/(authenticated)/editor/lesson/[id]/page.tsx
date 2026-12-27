'use client';

import { MainLayout } from '@/app/components/layout/MainLayout';
import { ViewState } from '@/app/types';
import { useProtectedPage } from '@/app/hooks/useProtectedPage';
import { useViewNavigation } from '@/app/hooks/useViewNavigation';
import Loader from '@/app/components/Loader';
import LessonEditor from './components/LessonEditor';
import { use } from 'react';

interface PageProps {
  params: Promise<{ id: string }>;
}

export default function LessonEditorPage({ params }: PageProps) {
  const { id } = use(params);
  const { userDetails, handleLogout, isLoading, canRender } = useProtectedPage({
    allowedRoles: ['admin', 'teacher'],
    redirectTo: '/login',
    unauthorizedRedirect: '/',
  });
  const { navigate } = useViewNavigation();

  if (isLoading) {
    return <Loader />;
  }

  if (!canRender || !userDetails) {
    return null;
  }

  return (
    <MainLayout
      currentView={ViewState.EDITOR}
      onNavigate={navigate}
      userName={userDetails.firstName || userDetails.email}
      userEmail={userDetails.email}
      userRoles={userDetails.roles || []}
      avatarUrl={userDetails?.avatarUrl}
      onLogout={handleLogout}
    >
      <LessonEditor lessonId={Number(id)} />
    </MainLayout>
  );
}

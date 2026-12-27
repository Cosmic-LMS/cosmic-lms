'use client';

import { useEffect, useMemo, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useSchoolSettings } from '@/app/contexts/SchoolSettingsContext';

export function TitleManager() {
  const pathname = usePathname();
  const { branding, isLoading: isBrandingLoading } = useSchoolSettings();

  const tCommon = useTranslations('common');
  const tAuthLogin = useTranslations('auth.login');
  const tAuthRegister = useTranslations('auth.register');
  const tDashboard = useTranslations('dashboard');
  const tLibrary = useTranslations('library');
  const tProfile = useTranslations('profile');
  const tEditor = useTranslations('editor');
  const tSettings = useTranslations('settings');
  const tAssignments = useTranslations('assignments');
  const tCareer = useTranslations('career');
  const tStudents = useTranslations('students');
  const tAnalytics = useTranslations('analytics');
  const tCertificates = useTranslations('certificates');

  const pageTitle = useMemo(() => {
    if (pathname === '/' || pathname === '/login') {
      return tAuthLogin('title');
    }

    if (pathname === '/register') {
      return tAuthRegister('title');
    }

    if (pathname === '/dashboard') {
      return tDashboard('title');
    }

    if (pathname === '/library') {
      return tLibrary('title');
    }

    if (pathname === '/profile') {
      return tProfile('title');
    }

    if (pathname === '/homework') {
      return tAssignments('homeworkPage.title');
    }

    if (pathname === '/homework/submit') {
      return tAssignments('submitPage.title');
    }

    if (pathname.startsWith('/homework/')) {
      return tAssignments('homeworkPage.title');
    }

    if (pathname === '/review') {
      return tAssignments('reviewPage.title');
    }

    if (pathname.startsWith('/review/')) {
      return tAssignments('reviewPage.title');
    }

    if (pathname.startsWith('/lesson/') || pathname.match(/^\/course\/[^/]+\/lesson\//)) {
      // Lesson pages set their own title via generateMetadata — don't override
      return null;
    }

    if (pathname === '/editor') {
      return tEditor('title');
    }

    if (pathname.startsWith('/editor/lesson/')) {
      return tEditor('editLesson');
    }

    if (pathname === '/settings') {
      return tCommon('settings');
    }

    if (pathname === '/settings/school') {
      return tSettings('school.title');
    }

    if (pathname === '/career') {
      return tCareer('title');
    }

    if (pathname === '/students') {
      return tStudents('title');
    }

    if (pathname.startsWith('/students/')) {
      return tStudents('profile.title');
    }

    if (pathname === '/analytics') {
      return tAnalytics('title');
    }

    if (pathname === '/certificates') {
      return tCertificates('title');
    }

    if (pathname.startsWith('/certificates/')) {
      return tCertificates('title');
    }

    if (pathname === '/settings/billing') {
      return tSettings('account.title');
    }

    return tCommon('appName');
  }, [
    pathname,
    tAuthLogin,
    tAuthRegister,
    tDashboard,
    tLibrary,
    tProfile,
    tEditor,
    tSettings,
    tAssignments,
    tCareer,
    tStudents,
    tAnalytics,
    tCertificates,
    tCommon,
  ]);

  // Store the desired title in a ref so observers can access it
  const desiredTitleRef = useRef<string | null>(null);

  // Watch for ANY changes in <head> that might affect title
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const checkAndFixTitle = () => {
      const desired = desiredTitleRef.current;
      if (desired && document.title !== desired) {
        document.title = desired;
      }
    };

    // Observe the entire <head> for any changes (including title element replacement)
    const observer = new MutationObserver(checkAndFixTitle);

    observer.observe(document.head, {
      childList: true,
      subtree: true,
      characterData: true,
    });

    // Also use requestAnimationFrame loop for a short period after pathname changes
    let frameId: number;
    let frameCount = 0;
    const maxFrames = 30; // ~500ms at 60fps

    const rafLoop = () => {
      checkAndFixTitle();
      frameCount++;
      if (frameCount < maxFrames) {
        frameId = requestAnimationFrame(rafLoop);
      }
    };

    frameId = requestAnimationFrame(rafLoop);

    return () => {
      observer.disconnect();
      cancelAnimationFrame(frameId);
    };
  }, [pathname]);

  useEffect(() => {
    // Don't update title while branding is loading to avoid showing default "CosmicLMS"
    if (isBrandingLoading) {
      return;
    }

    const schoolName = branding.schoolName?.trim() || 'CosmicLMS';
    const cleanedTitle = pageTitle?.trim();

    // Don't update if pageTitle is empty - this likely means translations aren't loaded yet
    // and we don't want to overwrite the server-rendered title
    if (!cleanedTitle) {
      desiredTitleRef.current = null;
      return;
    }

    const newTitle = `${cleanedTitle} — ${schoolName}`;
    desiredTitleRef.current = newTitle;

    // Set title immediately
    if (document.title !== newTitle) {
      document.title = newTitle;
    }
  }, [pageTitle, branding.schoolName, isBrandingLoading]);

  // Update favicon when schoolIcon changes
  useEffect(() => {
    if (typeof window === 'undefined') return;

    // Don't update favicon while branding is loading to avoid flickering to default
    if (isBrandingLoading) return;

    const updateFavicon = (iconUrl: string | null) => {
      // Find ALL favicon links and update them all to the same URL
      // This handles Next.js creating multiple favicon links
      const allFaviconLinks = document.querySelectorAll('link[rel="icon"], link[rel="shortcut icon"]');

      if (iconUrl) {
        // Update all existing favicon links to custom icon
        allFaviconLinks.forEach(link => {
          (link as HTMLLinkElement).href = iconUrl;
        });

        // If no favicon links exist, create one
        if (allFaviconLinks.length === 0) {
          const faviconLink = document.createElement('link');
          faviconLink.rel = 'icon';
          faviconLink.href = iconUrl;
          document.head.appendChild(faviconLink);
        }

        // Handle apple-touch-icon
        let appleTouchLink = document.querySelector('link[rel="apple-touch-icon"]') as HTMLLinkElement | null;
        if (appleTouchLink) {
          appleTouchLink.href = iconUrl;
        } else {
          appleTouchLink = document.createElement('link');
          appleTouchLink.rel = 'apple-touch-icon';
          appleTouchLink.href = iconUrl;
          document.head.appendChild(appleTouchLink);
        }

      }
      // If iconUrl is null, don't change anything - keep whatever favicon is currently set
    };

    updateFavicon(branding.schoolIcon);
  }, [branding.schoolIcon, isBrandingLoading]);

  return null;
}

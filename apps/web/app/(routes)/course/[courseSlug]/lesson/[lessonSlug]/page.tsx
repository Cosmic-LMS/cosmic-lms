import React from 'react';
import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { cookies } from 'next/headers';
import LessonView from '@/app/(routes)/lesson/[id]/components/LessonView';
import { resolveServerLesson, getServerLessonMeta, getPublicLessonMeta } from '@/app/lib/lesson.server';
import { getServerBranding } from '@/app/lib/branding.server';
import { withReturnUrl } from '@/app/lib/return-url';
import { getDemoRole } from '@/app/demo/server-cookie';
import { resolveDemoLesson } from '@/app/demo/server-lesson';

type Params = Promise<{ courseSlug: string; lessonSlug: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
    const { courseSlug, lessonSlug } = await params;

    const [resolved, branding, publicMeta] = await Promise.all([
        resolveServerLesson(courseSlug, lessonSlug),
        getServerBranding(),
        getPublicLessonMeta(courseSlug, lessonSlug),
    ]);

    // Try authenticated meta first, then fall back to public meta
    let lessonMeta = publicMeta;
    if (resolved) {
        const authMeta = await getServerLessonMeta(String(resolved.lessonId));
        if (authMeta) lessonMeta = authMeta;
    }

    if (!lessonMeta) {
        return {};
    }

    const title = lessonMeta.title;
    const description = lessonMeta.courseTitle
        ? `${lessonMeta.courseTitle} — ${branding.schoolName || 'CosmicLMS'}`
        : branding.schoolName || 'CosmicLMS';

    return {
        title,
        description,
        openGraph: {
            title: `${title} — ${branding.schoolName || 'CosmicLMS'}`,
            description,
            siteName: branding.schoolName || 'CosmicLMS',
        },
    };
}

export default async function SlugLessonPage({ params }: { params: Params }) {
    const { courseSlug, lessonSlug } = await params;

    const cookieStore = await cookies();
    const hasAuthToken = Boolean(cookieStore.get('auth_token')?.value);

    // A demo guest holds no token, and the slug can only be resolved from the
    // fixtures — the real API has never heard of this course.
    if (!hasAuthToken && (await getDemoRole())) {
        const demoLesson = resolveDemoLesson(courseSlug, lessonSlug);
        if (!demoLesson) notFound();
        return <LessonView lessonId={String(demoLesson.lessonId)} />;
    }

    if (!hasAuthToken) {
        redirect(withReturnUrl('/login', `/course/${courseSlug}/lesson/${lessonSlug}`));
    }

    const resolved = await resolveServerLesson(courseSlug, lessonSlug);

    if (!resolved) {
        notFound();
    }

    return <LessonView lessonId={String(resolved.lessonId)} />;
}

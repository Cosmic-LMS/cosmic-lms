import { redirect } from 'next/navigation';
import type { Metadata } from 'next';
import LessonView from './components/LessonView';
import { getServerLessonMeta, getServerLessonSlugs } from '@/app/lib/lesson.server';
import { getServerBranding } from '@/app/lib/branding.server';

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
    const resolvedParams = await params;
    const [lessonMeta, branding] = await Promise.all([
        getServerLessonMeta(resolvedParams.id),
        getServerBranding(),
    ]);

    return {
        title: lessonMeta?.title
            ? `${lessonMeta.title} — ${branding.schoolName}`
            : branding.schoolName,
    };
}

export default async function LessonPage({ params }: { params: Promise<{ id: string }> }) {
    const resolvedParams = await params;

    // Try to redirect to the new slug-based URL
    const slugs = await getServerLessonSlugs(resolvedParams.id);
    if (slugs) {
        redirect(`/course/${slugs.courseSlug}/lesson/${slugs.lessonSlug}`);
    }

    // Fallback: render directly if slug resolution fails (e.g. no auth cookie)
    return <LessonView lessonId={resolvedParams.id} />;
}

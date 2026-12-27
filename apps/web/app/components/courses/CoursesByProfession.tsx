import React, { useState, useMemo, useCallback } from 'react';
import { useTranslations } from 'next-intl';
import { Course } from '@/app/types';
import { CourseCard } from '../courses/CourseCard';
import { ChevronDown, ChevronUp, BookOpen } from 'lucide-react';
import { isCertificateEligible } from '@/app/utils/certificates';

interface CoursesByProfessionProps {
  courses: Course[];
  onStartCourse: (id: number) => void;
  onLockedCourseClick?: (course: Course) => void;
  showCollapseButtons?: boolean;
  maxCoursesPerProfession?: number;
  professionTitleSize?: 'lg' | 'xl' | '2xl';
  emptyMessage?: string;
  /** Custom empty state component to render when no courses */
  emptyStateComponent?: React.ReactNode;
  /** Threshold for "small" professions that will be combined in horizontal rows */
  smallProfessionThreshold?: number;
  /** Certificate generation */
  certificateSettings?: {
    enabled: boolean;
    minProgressPercent: number;
    allowStudentGeneration: boolean;
  };
  existingCertificates?: Set<number>;
  onGenerateCertificate?: (courseId: number) => void;
  generatingCertificateFor?: number | null;
}

interface ProfessionGroup {
  id: number;
  title: string;
  position: number;
  courses: Course[];
}

export const CoursesByProfession: React.FC<CoursesByProfessionProps> = ({
  courses,
  onStartCourse,
  onLockedCourseClick,
  showCollapseButtons = true,
  maxCoursesPerProfession,
  professionTitleSize = 'xl',
  emptyMessage,
  emptyStateComponent,
  smallProfessionThreshold = 2,
  certificateSettings,
  existingCertificates,
  onGenerateCertificate,
  generatingCertificateFor
}) => {
  const t = useTranslations();
  const [expandedProfessions, setExpandedProfessions] = useState<Set<number>>(new Set());

  const checkCertificateEligible = useCallback(
    (course: Course) => isCertificateEligible(course, certificateSettings),
    [certificateSettings]
  );

  // Group courses by profession
  const coursesByProfession = useMemo(() => {
    const grouped = courses.reduce((acc, course) => {
      const professionId = course.professionId;
      const professionTitle = course.profession?.title || 'Без категории';
      const professionPosition = course.profession?.position ?? 999;

      if (!acc[professionId]) {
        acc[professionId] = {
          id: professionId,
          title: professionTitle,
          position: professionPosition,
          courses: []
        };
      }
      acc[professionId].courses.push(course);
      return acc;
    }, {} as Record<number, ProfessionGroup>);

    // Sort by profession position
    return Object.values(grouped).sort((a, b) => a.position - b.position);
  }, [courses]);

  // Group professions into render chunks, preserving position order
  // Small professions that are consecutive are grouped together
  type RenderChunk =
    | { type: 'small'; professions: ProfessionGroup[] }
    | { type: 'large'; profession: ProfessionGroup };

  const renderChunks = useMemo(() => {
    const chunks: RenderChunk[] = [];
    let currentSmallGroup: ProfessionGroup[] = [];

    coursesByProfession.forEach(profession => {
      const isSmall = profession.courses.length <= smallProfessionThreshold;

      if (isSmall) {
        currentSmallGroup.push(profession);
      } else {
        // Flush accumulated small professions before large one
        if (currentSmallGroup.length > 0) {
          chunks.push({ type: 'small', professions: currentSmallGroup });
          currentSmallGroup = [];
        }
        chunks.push({ type: 'large', profession });
      }
    });

    // Don't forget remaining small professions at the end
    if (currentSmallGroup.length > 0) {
      chunks.push({ type: 'small', professions: currentSmallGroup });
    }

    return chunks;
  }, [coursesByProfession, smallProfessionThreshold]);

  const toggleProfession = (professionId: number) => {
    setExpandedProfessions(prev => {
      const next = new Set(prev);
      if (next.has(professionId)) {
        next.delete(professionId);
      } else {
        next.add(professionId);
      }
      return next;
    });
  };

  // Expand all by default on mount
  React.useEffect(() => {
    setExpandedProfessions(new Set(coursesByProfession.map(p => p.id)));
  }, [coursesByProfession]);

  const titleClasses = {
    lg: 'text-lg font-semibold text-slate-200',
    xl: 'text-xl font-bold text-white',
    '2xl': 'text-2xl font-bold text-white'
  };

  // Render a single profession section (for large professions)
  const renderProfessionSection = (profession: ProfessionGroup) => {
    const isExpanded = expandedProfessions.has(profession.id);
    const displayCourses = maxCoursesPerProfession
      ? profession.courses.slice(0, maxCoursesPerProfession)
      : profession.courses;

    return (
      <div key={profession.id} className="space-y-4">
        {/* Profession Header */}
        {showCollapseButtons ? (
          <button
            onClick={() => toggleProfession(profession.id)}
            className="w-full flex items-center justify-between group"
          >
            <div className="flex items-center gap-3">
              <BookOpen className="w-5 h-5 text-indigo-400" />
              <h2 className={`${titleClasses[professionTitleSize]} group-hover:text-indigo-400 transition-colors`}>
                {profession.title}
              </h2>
              <span className="text-sm text-slate-500 bg-slate-800/50 px-2 py-1 rounded-full">
                {profession.courses.length} {profession.courses.length === 1 ? 'курс' : 'курсов'}
              </span>
            </div>
            {isExpanded ? (
              <ChevronUp className="w-5 h-5 text-slate-400 group-hover:text-indigo-400 transition-colors" />
            ) : (
              <ChevronDown className="w-5 h-5 text-slate-400 group-hover:text-indigo-400 transition-colors" />
            )}
          </button>
        ) : (
          <div className="flex items-center gap-3">
            <BookOpen className="w-5 h-5 text-indigo-400" />
            <h3 className={titleClasses[professionTitleSize]}>{profession.title}</h3>
            <span className="text-xs text-slate-500 bg-slate-800/50 px-2 py-1 rounded-full">
              {profession.courses.length}
            </span>
          </div>
        )}

        {/* Courses Grid */}
        {(!showCollapseButtons || isExpanded) && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-6">
            {displayCourses
              .sort((a, b) => a.position - b.position)
              .map(course => (
                <CourseCard
                  key={course.id}
                  course={course}
                  onStart={onStartCourse}
                  onLockedClick={onLockedCourseClick}
                  certificateEligible={checkCertificateEligible(course)}
                  certificateExists={existingCertificates?.has(course.id)}
                  onGenerateCertificate={onGenerateCertificate}
                  isGeneratingCertificate={generatingCertificateFor === course.id}
                />
              ))}
          </div>
        )}
      </div>
    );
  };

  // Render small professions combined in horizontal rows
  const renderSmallProfessionsGrid = (professions: ProfessionGroup[]) => {
    // Flatten courses from all small professions while preserving profession order
    const allSmallCourses = professions.flatMap(profession =>
      profession.courses
        .sort((a, b) => a.position - b.position)
        .slice(0, maxCoursesPerProfession || profession.courses.length)
        .map(course => ({
          course,
          professionTitle: profession.title
        }))
    );

    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-6">
        {allSmallCourses.map(({ course, professionTitle }) => (
          <div key={course.id} className="space-y-3">
            {/* Profession label above card */}
            <div className="flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-indigo-400" />
              <span className={titleClasses[professionTitleSize]}>{professionTitle}</span>
            </div>
            <CourseCard
              course={course}
              onStart={onStartCourse}
              onLockedClick={onLockedCourseClick}
              certificateEligible={checkCertificateEligible(course)}
              certificateExists={existingCertificates?.has(course.id)}
              onGenerateCertificate={onGenerateCertificate}
              isGeneratingCertificate={generatingCertificateFor === course.id}
            />
          </div>
        ))}
      </div>
    );
  };

  return (
    <div className="space-y-8">
      {coursesByProfession.length > 0 ? (
        <>
          {renderChunks.map((chunk, index) =>
            chunk.type === 'small' ? (
              <div key={`small-${index}`}>
                {renderSmallProfessionsGrid(chunk.professions)}
              </div>
            ) : (
              renderProfessionSection(chunk.profession)
            )
          )}
        </>
      ) : emptyStateComponent ? (
        emptyStateComponent
      ) : (
        <div className="text-center py-12">
          <p className="text-slate-500 text-lg">{emptyMessage || t('common.noCoursesAvailable')}</p>
        </div>
      )}
    </div>
  );
};

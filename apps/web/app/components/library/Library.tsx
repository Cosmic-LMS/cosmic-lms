'use client';

import React, { useMemo, useCallback } from 'react';
import { useTranslations } from 'next-intl';
import { Course, Profession } from '@/app/types';
import { CourseCard } from '../courses/CourseCard';
import { BookOpen } from 'lucide-react';
import { isCertificateEligible, CertificateSettingsForEligibility } from '@/app/utils/certificates';

interface LibraryProps {
  courses: Course[];
  professions: Profession[];
  onStartCourse: (id: number) => void;
  onLockedCourseClick?: (course: Course) => void;
  /** Threshold for "small" professions that will be combined in horizontal rows */
  smallProfessionThreshold?: number;
  /** Certificate generation */
  certificateSettings?: {
    enabled: boolean;
    minProgressPercent: number;
    allowStudentGeneration: boolean;
  };
  existingCertificates?: Set<number>; // courseIds that already have certificates
  onGenerateCertificate?: (courseId: number) => void;
  generatingCertificateFor?: number | null;
}

interface ProfessionWithCourses {
  profession: Profession;
  courses: Course[];
}

export const Library: React.FC<LibraryProps> = ({
  courses,
  professions,
  onStartCourse,
  onLockedCourseClick,
  smallProfessionThreshold = 2,
  certificateSettings,
  existingCertificates,
  onGenerateCertificate,
  generatingCertificateFor
}) => {
  const t = useTranslations();

  const checkCertificateEligible = useCallback(
    (course: Course) => isCertificateEligible(course, certificateSettings),
    [certificateSettings]
  );

  // Group courses by profession and separate small/large
  const { smallProfessions, largeProfessions, otherCourses } = useMemo(() => {
    const grouped = new Map<number, Course[]>();
    const other: Course[] = [];

    courses.forEach(course => {
      if (course.professionId) {
        const list = grouped.get(course.professionId) || [];
        list.push(course);
        grouped.set(course.professionId, list);
      } else {
        other.push(course);
      }
    });

    const small: ProfessionWithCourses[] = [];
    const large: ProfessionWithCourses[] = [];

    // Professions are already sorted by position from API
    professions.forEach(profession => {
      const professionCourses = grouped.get(profession.id);
      if (!professionCourses || professionCourses.length === 0) return;

      // Sort courses by position
      const sortedCourses = [...professionCourses].sort((a, b) => a.position - b.position);

      if (professionCourses.length <= smallProfessionThreshold) {
        small.push({ profession, courses: sortedCourses });
      } else {
        large.push({ profession, courses: sortedCourses });
      }
    });

    return { smallProfessions: small, largeProfessions: large, otherCourses: other };
  }, [courses, professions, smallProfessionThreshold]);

  // Render small professions in a combined grid
  const renderSmallProfessionsRow = () => {
    if (smallProfessions.length === 0) return null;

    // Flatten all courses from small professions with their profession info
    const allSmallCourses = smallProfessions.flatMap(({ profession, courses: profCourses }) =>
      profCourses.map(course => ({ course, profession }))
    );

    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-6">
        {allSmallCourses.map(({ course, profession }) => (
          <div key={course.id} className="space-y-3">
            {/* Profession label above card */}
            <div className="flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-indigo-400" />
              <span className="text-lg font-semibold text-slate-200">{profession.title}</span>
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

  // Render a large profession section
  const renderLargeProfessionSection = ({ profession, courses: profCourses }: ProfessionWithCourses) => (
    <section key={profession.id} className="space-y-6">
      <div className="flex items-center gap-3 border-b border-slate-800/60 pb-4">
        <div className="p-2 rounded-lg bg-indigo-500/10 text-indigo-400">
          <BookOpen className="w-6 h-6" />
        </div>
        <div>
          <h2 className="text-2xl font-bold text-slate-100">{profession.title}</h2>
          <p className="text-slate-400 text-sm mt-1">{profession.description}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-6">
        {profCourses.map(course => (
          <CourseCard
            key={course.id}
            course={course}
            onStart={onStartCourse}
            certificateEligible={checkCertificateEligible(course)}
            certificateExists={existingCertificates?.has(course.id)}
            onGenerateCertificate={onGenerateCertificate}
            isGeneratingCertificate={generatingCertificateFor === course.id}
          />
        ))}
      </div>
    </section>
  );

  return (
    <div className="space-y-12 pb-20">
      {/* Header */}
      <div className="flex flex-col gap-4">
        <h1 className="text-3xl font-bold text-white tracking-tight">
          {t('library.title')}
        </h1>
        <p className="text-slate-400">{t('library.subtitle')}</p>
      </div>

      {/* Courses Grouped by Profession */}
      <div className="space-y-16">
        {/* Small professions combined in one grid */}
        {renderSmallProfessionsRow()}

        {/* Large professions as separate sections */}
        {largeProfessions.map(renderLargeProfessionSection)}

        {/* Other Courses (No Profession) */}
        {otherCourses.length > 0 && (
          <section className="space-y-6">
            <div className="flex items-center gap-3 border-b border-slate-800/60 pb-4">
              <div className="p-2 rounded-lg bg-slate-800 text-slate-400">
                <BookOpen className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-2xl font-bold text-slate-100">Other Courses</h2>
                <p className="text-slate-400 text-sm mt-1">Additional courses available</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-6">
              {otherCourses.map(course => (
                <CourseCard
                  key={course.id}
                  course={course}
                  onStart={onStartCourse}
                  certificateEligible={checkCertificateEligible(course)}
                  certificateExists={existingCertificates?.has(course.id)}
                  onGenerateCertificate={onGenerateCertificate}
                  isGeneratingCertificate={generatingCertificateFor === course.id}
                />
              ))}
            </div>
          </section>
        )}

        {courses.length === 0 && (
          <div className="text-center py-12">
            <p className="text-slate-500 text-lg">{t('library.noCoursesAvailable')}</p>
          </div>
        )}
      </div>
    </div>
  );
};

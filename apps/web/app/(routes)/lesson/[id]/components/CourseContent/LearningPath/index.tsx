'use client';

import { LessonRelationshipsData } from '@/app/api/lessons';
import { MainPathItem } from './MainPathItem';
import { SecondaryPathItem } from './SecondaryPathItem';
import { IncomingSecondaryItem } from './IncomingSecondaryItem';
import { CurrentLesson } from './CurrentLesson';

interface LearningPathProps {
  relationships: LessonRelationshipsData;
  currentLesson: {
    title: string;
    type: string;
    durationSec?: number;
  };
  getLessonHref: (lessonId: number) => string;
  courseId?: number;
}

export function LearningPath({
  relationships,
  currentLesson,
  getLessonHref,
  courseId,
}: LearningPathProps) {
  // Separate by type
  const incomingBranch = relationships.incoming.filter(r => r.relationshipType === 'branch');
  const incomingOptional = relationships.incoming.filter(r => r.relationshipType === 'optional');
  // Exclude lessons from incomingNext if they also appear as branch/optional
  const secondaryLessonIds = new Set([
    ...incomingBranch.map(r => r.lessonId),
    ...incomingOptional.map(r => r.lessonId),
  ]);
  const allIncomingNext = relationships.incoming.filter(
    r => r.relationshipType === 'next' && !secondaryLessonIds.has(r.lessonId)
  );
  // Split incoming next into same-course and cross-course
  const incomingNext = courseId
    ? allIncomingNext.filter(r => !r.courseId || r.courseId === courseId)
    : allIncomingNext;
  const crossCourseIncoming = courseId
    ? allIncomingNext.filter(r => r.courseId && r.courseId !== courseId)
    : [];

  const outgoingBranch = relationships.outgoing.filter(r => r.relationshipType === 'branch');
  const outgoingOptional = relationships.outgoing.filter(r => r.relationshipType === 'optional');
  // Exclude lessons from outgoingNext if they also appear as branch/optional
  const outgoingSecondaryIds = new Set([
    ...outgoingBranch.map(r => r.lessonId),
    ...outgoingOptional.map(r => r.lessonId),
  ]);
  const allOutgoingNext = relationships.outgoing.filter(
    r => r.relationshipType === 'next' && !outgoingSecondaryIds.has(r.lessonId)
  );
  // Split outgoing next into same-course and cross-course
  const outgoingNext = courseId
    ? allOutgoingNext.filter(r => !r.courseId || r.courseId === courseId)
    : allOutgoingNext;
  const crossCourseNext = courseId
    ? allOutgoingNext.filter(r => r.courseId && r.courseId !== courseId)
    : [];

  const hasIncomingMain = incomingNext.length > 0;
  const hasIncomingSecondary = incomingBranch.length > 0 || incomingOptional.length > 0 || crossCourseIncoming.length > 0;
  const hasIncoming = hasIncomingMain || hasIncomingSecondary;
  const hasOutgoingMain = outgoingNext.length > 0;
  const hasOutgoingSecondary = outgoingBranch.length > 0 || outgoingOptional.length > 0 || crossCourseNext.length > 0;
  const hasOutgoing = hasOutgoingMain || hasOutgoingSecondary;

  // Cross-course links can point at courses the student never bought. Send those
  // to the library (where the course can be purchased) instead of into a 403.
  const isLocked = (rel: { hasAccess?: boolean }) => rel.hasAccess === false;
  const hrefFor = (rel: { lessonId: number; hasAccess?: boolean }) =>
    isLocked(rel) ? '/library' : getLessonHref(rel.lessonId);

  const incomingType = incomingBranch.length > 0
    ? 'branch'
    : incomingOptional.length > 0
      ? 'optional'
      : crossCourseIncoming.length > 0
        ? 'nextCourse'
        : hasIncomingMain
          ? 'next'
          : undefined;

  return (
    <div className="space-y-0.5">
      {/* Incoming (previous) main path */}
      {incomingNext.map((rel, idx) => (
        <MainPathItem
          key={`in-${rel.lessonId}`}
          lesson={rel}
          href={hrefFor(rel)}
          locked={isLocked(rel)}
          showTopLine={idx > 0}
          showBottomLine={true}
        />
      ))}

      {/* Incoming secondary (this lesson is a branch/optional FROM parent) */}
      {incomingBranch.map((rel) => (
        <IncomingSecondaryItem
          key={`in-branch-${rel.lessonId}`}
          lesson={rel}
          href={hrefFor(rel)}
          locked={isLocked(rel)}
          type="branch"
        />
      ))}
      {incomingOptional.map((rel) => (
        <IncomingSecondaryItem
          key={`in-optional-${rel.lessonId}`}
          lesson={rel}
          href={hrefFor(rel)}
          locked={isLocked(rel)}
          type="optional"
        />
      ))}
      {/* Incoming cross-course next */}
      {crossCourseIncoming.map((rel) => (
        <IncomingSecondaryItem
          key={`in-crosscourse-${rel.lessonId}`}
          lesson={rel}
          href={hrefFor(rel)}
          locked={isLocked(rel)}
          type="nextCourse"
          courseTitle={rel.courseTitle}
        />
      ))}

      {/* Current lesson */}
      <CurrentLesson
        title={currentLesson.title}
        type={currentLesson.type}
        durationSec={currentLesson.durationSec}
        hasIncoming={hasIncoming}
        hasOutgoing={hasOutgoing}
        incomingType={incomingType}
      />

      {/* Secondary paths (branch/optional/crossCourse) - shown BEFORE main next */}
      {hasOutgoingSecondary && (
        <div className="space-y-0.5">
          {outgoingBranch.map((rel, idx) => {
            const isLastBranch = idx === outgoingBranch.length - 1;
            const isLast = isLastBranch && outgoingOptional.length === 0 && crossCourseNext.length === 0 && !hasOutgoingMain;
            return (
              <SecondaryPathItem
                key={`out-branch-${rel.lessonId}`}
                lesson={rel}
                href={hrefFor(rel)}
                locked={isLocked(rel)}
                type="branch"
                isLast={isLast}
              />
            );
          })}
          {outgoingOptional.map((rel, idx) => {
            const isLastOptional = idx === outgoingOptional.length - 1;
            const isLast = isLastOptional && crossCourseNext.length === 0 && !hasOutgoingMain;
            return (
              <SecondaryPathItem
                key={`out-optional-${rel.lessonId}`}
                lesson={rel}
                href={hrefFor(rel)}
                locked={isLocked(rel)}
                type="optional"
                isLast={isLast}
              />
            );
          })}
          {crossCourseNext.map((rel, idx) => {
            const isLastCross = idx === crossCourseNext.length - 1;
            const isLast = isLastCross && !hasOutgoingMain;
            return (
              <SecondaryPathItem
                key={`out-crosscourse-${rel.lessonId}`}
                lesson={rel}
                href={hrefFor(rel)}
                locked={isLocked(rel)}
                type="nextCourse"
                isLast={isLast}
                courseTitle={rel.courseTitle}
              />
            );
          })}
        </div>
      )}

      {/* Outgoing main path (next) - shown AFTER secondary */}
      {outgoingNext.map((rel, idx) => (
        <MainPathItem
          key={`out-next-${rel.lessonId}`}
          lesson={rel}
          href={hrefFor(rel)}
          locked={isLocked(rel)}
          showTopLine={true}
          showBottomLine={idx < outgoingNext.length - 1}
        />
      ))}
    </div>
  );
}

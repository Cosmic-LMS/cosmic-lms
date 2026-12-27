import { RelatedLesson } from '@/app/api/lessons';

export type PathType = 'branch' | 'optional' | 'nextCourse';

export interface PathItemConfig {
  lineColor: string;
  dotColor: string;
  textColor: string;
  labelColor: string;
  iconColor: string;
  label: string;
}

export const PATH_CONFIGS: Record<PathType, PathItemConfig> = {
  branch: {
    lineColor: 'bg-amber-500',
    dotColor: 'bg-amber-500',
    textColor: 'text-slate-300 group-hover:text-white',
    labelColor: 'text-amber-500/80',
    iconColor: 'text-amber-500',
    label: 'deepDive',
  },
  optional: {
    lineColor: 'bg-emerald-500',
    dotColor: 'bg-emerald-500',
    textColor: 'text-slate-400 group-hover:text-slate-200',
    labelColor: 'text-emerald-500/70',
    iconColor: 'text-emerald-500/80',
    label: 'bonus',
  },
  nextCourse: {
    lineColor: 'bg-violet-500',
    dotColor: 'bg-violet-500',
    textColor: 'text-slate-300 group-hover:text-white',
    labelColor: 'text-violet-500/80',
    iconColor: 'text-violet-500',
    label: 'nextCourse',
  },
};

export const INCOMING_PATH_CONFIGS: Record<PathType, PathItemConfig> = {
  branch: {
    ...PATH_CONFIGS.branch,
    label: 'fromDeepDive',
  },
  optional: {
    ...PATH_CONFIGS.optional,
    label: 'fromBonus',
  },
  nextCourse: {
    ...PATH_CONFIGS.nextCourse,
    label: 'fromNextCourse',
  },
};

export interface MainPathItemProps {
  lesson: RelatedLesson;
  href: string;
  showTopLine?: boolean;
  showBottomLine?: boolean;
  /** Lesson belongs to a course the user has no access to — link points to the library. */
  locked?: boolean;
}

export interface SecondaryPathItemProps {
  lesson: RelatedLesson;
  href: string;
  type: PathType;
  isLast?: boolean;
  courseTitle?: string;
  locked?: boolean;
}

export interface IncomingSecondaryItemProps {
  lesson: RelatedLesson;
  href: string;
  type: PathType;
  courseTitle?: string;
  locked?: boolean;
}

export interface CurrentLessonProps {
  title: string;
  type: string;
  durationSec?: number;
  hasIncoming: boolean;
  hasOutgoing: boolean;
  incomingType?: 'next' | 'branch' | 'optional' | 'nextCourse';
}

export interface User {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  roles: string[];
  createdAt: string;
  lastLoginAt?: string;
  isActive: boolean;
}

export interface Profession {
  id: number;
  slug: string;
  title: string;
  description: string;
  position: number;
  isActive: boolean;
  iconPath?: string;
}

export interface GlossaryTerm {
  id: string;
  professionId: number;
  slug: string;
  title: string;
  shortDefinition: string;
  content: unknown | null;
  linkedCourseIds: number[];
  isActive?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface Course {
  id: number;
  professionId: number;
  title: string;
  description: string;
  position: number;
  isActive: boolean;
  isPublic?: boolean;
  logoUrl?: string;
  slug: string;
  metadata?: Record<string, unknown>;
  progress?: number;
  totalDuration?: string;
  studentsEnrolled?: number;
  profession?: {
    id: number;
    title: string;
    slug: string;
    position?: number;
  };
  resumeLessonId?: number;
  resumeLessonSlug?: string;
  isEnrolled?: boolean;
  lastAccessedAt?: string;
  lessonsCount?: number;
  completedLessonsCount?: number;
  sectionsCount?: number;
  firstLessonId?: number | null;
  firstLessonSlug?: string | null;
}

export interface Section {
  id: number;
  courseId: number;
  title: string;
  position: number;
  isActive: boolean;
}

export interface Lesson {
  id: number;
  sectionId: number;
  title: string;
  slug?: string;
  type: string;
  videoUrl?: string;
  durationSec?: number;
  position: number;
  isActive: boolean;
  isCompleted?: boolean;
}

export interface UserProgress {
  id: number;
  userId: string;
  lessonId: number;
  isCompleted: boolean;
  completedAt?: string;
  timeSpentSec?: number;
  customInfo?: Record<string, unknown> | null;
}

export interface Enrollment {
  id: number;
  userId: string;
  courseId: number;
  enrolledAt: string;
  completedAt?: string;
  progress: number;
  resumeLessonId?: number;
  resumeLessonSlug?: string;
  lastAccessedAt?: string;
  lessonsCount?: number;
  completedLessonsCount?: number;
  sectionsCount?: number;
}


export interface ContentBlock {
  id: string;
  lessonId: number;
  type: string;
  content: any;
  mediaUrl?: string;
  position: number;
  isActive: boolean;
  sharing?: {
    name?: string;
    sourceId?: string;
    sourceName?: string;
  } | null;
}

export enum ViewState {
  DASHBOARD = 'DASHBOARD',
  LIBRARY = 'LIBRARY',
  MY_COURSES = 'MY_COURSES',
  PROFILE = 'PROFILE',
  COURSE_PLAYER = 'COURSE_PLAYER',
  SETTINGS = 'SETTINGS',
  EDITOR = 'EDITOR',
  SCHOOL_SETTINGS = 'SCHOOL_SETTINGS'
}

export interface FeatureFlag {
  id: string;
  key: string;
  enabled: boolean;
  description?: string;
  createdAt: string;
  updatedAt: string;
}

// Homework System Types

// Критерий проверки
export interface Criteria {
  id: string;
  text: string;
  successText?: string;
  failText?: string;
  status?: 'Success' | 'Fail' | 'Blocked' | '';
}

// Категория критериев
export interface CriteriaCategory {
  category: string;
  criteria: Criteria[];
}

export interface Project {
  id: number;
  courseId: number;
  title: string;
  description?: string;
  criterias?: CriteriaCategory[]; // Критерии проверки проекта
  passThreshold: number; // 0-100 percent
  position: number;
  isActive: boolean;
  aiCheckEnabled?: boolean;
  aiPrompt?: string;
  aiContext?: string;
  course?: {
    id: number;
    title: string;
  };
}

export type AssignmentStatus = 'prechecked' | 'waiting' | 'on_review' | 'rework' | 'passed' | 'failed';

export interface Assignment {
  id: string;
  studentId: string;
  projectId: number;
  reviewerId?: string;
  content: string;
  aiFeedback?: string;
  criterias?: CriteriaCategory[]; // Состояние критериев проверки
  status: AssignmentStatus;
  score?: number; // 0-100 percent
  reviewerComment?: string;
  submittedAt: string;
  reviewedAt?: string;
  lastAttemptAt?: string; // Дата последней попытки
  attemptCount?: number; // Количество попыток
  // Enriched fields from API
  projectTitle?: string;
  projectDescription?: string;
  projectCriterias?: CriteriaCategory[]; // Критерии из проекта (шаблон)
  courseId?: number;
  courseTitle?: string;
  passThreshold?: number;
  maxAttempts?: number; // Эффективный лимит попыток (project.maxAttempts + extraAttempts)
  studentName?: string;
  studentEmail?: string;
  reviewerName?: string;
  attempts?: Attempt[];
  // AI pre-check conversation restore (prechecked status only)
  precheckMessages?: { content: string; aiFeedback?: string }[];
  precheckRemaining?: number;
  // Unsent review by the current reviewer — reviewer-only, never sent to students
  draft?: ReviewDraft | null;
  hasDraft?: boolean; // queue list only
}

// The reviewer's own unsent review, restored when they reopen the work
export interface ReviewDraft {
  score?: number | null;
  comment?: string | null;
  criterias?: CriteriaCategory[] | null;
  updatedAt: string;
  authorId: string;
}

export interface Attempt {
  id: string;
  assignmentId: string;
  content: string;
  aiFeedback?: string;
  criterias?: CriteriaCategory[]; // Состояние критериев на момент попытки
  score?: number;
  reviewerComment?: string;
  submittedAt: string;
  reviewedAt?: string;
  kind?: 'precheck' | 'submission';
}

// External Database Types (for SQL Tasks)
export interface ExternalDatabase {
  id: string;
  name: string;
  slug: string;
  description?: string;
  host: string;
  port: number;
  databaseName: string;
  username: string;
  sslMode: 'disable' | 'prefer' | 'require';
  schemaImageUrl?: string;
  schemaPdfUrl?: string;
  maxQueryTime: number;
  maxRows: number;
  isActive: boolean;
  lastTestedAt?: string;
  lastTestSuccess?: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface ExternalDatabaseForm {
  name: string;
  description?: string;
  host: string;
  port: number;
  databaseName: string;
  username: string;
  password?: string;
  sslMode: 'disable' | 'prefer' | 'require';
  schemaImageUrl?: string;
  schemaPdfUrl?: string;
  maxQueryTime: number;
  maxRows: number;
}

export interface ParsedDatabaseUrl {
  host: string;
  port: number;
  databaseName: string;
  username: string;
  password: string;
  sslMode: 'disable' | 'prefer' | 'require';
}

export interface ConnectionTestResult {
  success: boolean;
  message: string;
  latencyMs?: number;
  serverVersion?: string;
}

export interface SqlQueryResult {
  success: boolean;
  rows?: Record<string, unknown>[];
  rowCount?: number;
  fields?: { name: string; dataType: string }[];
  executionTimeMs?: number;
  truncated?: boolean;
  maxRows?: number;
  error?: string;
  /** Set to 'db_unavailable' when the course database itself is unreachable */
  errorCode?: string;
  validation?: {
    isCorrect: boolean;
    message?: string;
  };
}

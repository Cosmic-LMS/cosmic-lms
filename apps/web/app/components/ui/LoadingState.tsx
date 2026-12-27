'use client';

import React from 'react';

interface LoadingStateProps {
  message?: string;
  className?: string;
}

/**
 * Full page loading spinner
 */
export function LoadingSpinner({ message, className = '' }: LoadingStateProps) {
  return (
    <div className={`flex flex-col items-center justify-center p-8 ${className}`}>
      <div className="w-10 h-10 border-3 border-indigo-500/30 border-t-indigo-500 rounded-full animate-spin" />
      {message && (
        <p className="mt-4 text-slate-400 text-sm">{message}</p>
      )}
    </div>
  );
}

/**
 * Skeleton loader for cards
 */
export function CardSkeleton({ className = '' }: { className?: string }) {
  return (
    <div className={`animate-pulse rounded-xl bg-slate-800/50 border border-slate-700/50 p-6 ${className}`}>
      <div className="flex items-center gap-4 mb-4">
        <div className="w-12 h-12 bg-slate-700 rounded-lg" />
        <div className="flex-1">
          <div className="h-4 bg-slate-700 rounded w-3/4 mb-2" />
          <div className="h-3 bg-slate-700/50 rounded w-1/2" />
        </div>
      </div>
      <div className="space-y-2">
        <div className="h-3 bg-slate-700/50 rounded w-full" />
        <div className="h-3 bg-slate-700/50 rounded w-5/6" />
      </div>
    </div>
  );
}

/**
 * Skeleton loader for list items
 */
export function ListSkeleton({ count = 3, className = '' }: { count?: number; className?: string }) {
  return (
    <div className={`space-y-3 ${className}`}>
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="animate-pulse flex items-center gap-3 p-3 rounded-lg bg-slate-800/30">
          <div className="w-8 h-8 bg-slate-700 rounded" />
          <div className="flex-1">
            <div className="h-3 bg-slate-700 rounded w-2/3 mb-1" />
            <div className="h-2 bg-slate-700/50 rounded w-1/3" />
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * Skeleton loader for tables
 */
export function TableSkeleton({ rows = 5, cols = 4, className = '' }: { rows?: number; cols?: number; className?: string }) {
  return (
    <div className={`animate-pulse ${className}`}>
      {/* Header */}
      <div className="flex gap-4 p-3 border-b border-slate-700/50">
        {Array.from({ length: cols }).map((_, i) => (
          <div key={i} className="flex-1 h-4 bg-slate-700 rounded" />
        ))}
      </div>
      {/* Rows */}
      {Array.from({ length: rows }).map((_, rowIndex) => (
        <div key={rowIndex} className="flex gap-4 p-3 border-b border-slate-800/50">
          {Array.from({ length: cols }).map((_, colIndex) => (
            <div key={colIndex} className="flex-1 h-3 bg-slate-700/50 rounded" />
          ))}
        </div>
      ))}
    </div>
  );
}

/**
 * Full page loading state
 */
export function PageLoading({ message = 'Loading...' }: LoadingStateProps) {
  return (
    <div className="min-h-[50vh] flex items-center justify-center">
      <LoadingSpinner message={message} />
    </div>
  );
}

/**
 * Inline loading indicator
 */
export function InlineLoading({ message = 'Loading...' }: LoadingStateProps) {
  return (
    <div className="flex items-center gap-2 text-slate-400 text-sm">
      <div className="w-4 h-4 border-2 border-slate-500/30 border-t-slate-500 rounded-full animate-spin" />
      <span>{message}</span>
    </div>
  );
}

/**
 * Library page skeleton loader
 */
export function LibrarySkeleton() {
  return (
    <div className="space-y-12 pb-20 animate-pulse">
      {/* Header */}
      <div className="flex flex-col gap-4">
        <div className="h-9 bg-slate-700 rounded w-48" />
        <div className="h-5 bg-slate-700/50 rounded w-72" />
      </div>

      {/* Course Grid */}
      <div className="space-y-16">
        {/* First section - small professions */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-6">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="space-y-3">
              <div className="flex items-center gap-2">
                <div className="w-5 h-5 bg-indigo-400/30 rounded" />
                <div className="h-5 bg-slate-700/50 rounded w-32" />
              </div>
              <CardSkeleton />
            </div>
          ))}
        </div>

        {/* Large profession section */}
        <section className="space-y-6">
          <div className="flex items-center gap-3 border-b border-slate-800/60 pb-4">
            <div className="p-2 rounded-lg bg-indigo-500/10">
              <div className="w-6 h-6 bg-indigo-400/30 rounded" />
            </div>
            <div>
              <div className="h-7 bg-slate-700 rounded w-48 mb-2" />
              <div className="h-4 bg-slate-700/50 rounded w-64" />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-6">
            {Array.from({ length: 4 }).map((_, i) => (
              <CardSkeleton key={i} />
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

/**
 * Profile page skeleton loader
 */
export function ProfileSkeleton() {
  return (
    <div className="max-w-5xl mx-auto space-y-8 animate-pulse">
      {/* Profile Header */}
      <div className="bg-[var(--cosmic-bg-card)]/50 border border-slate-800 rounded-2xl p-8 flex flex-col md:flex-row items-center gap-8">
        <div className="w-24 h-24 rounded-full bg-gradient-to-tr from-cyan-400/30 to-blue-600/30 p-1">
          <div className="w-full h-full rounded-full bg-slate-800" />
        </div>
        <div className="text-center md:text-left flex-1">
          <div className="h-7 bg-slate-700 rounded w-48" />
        </div>
      </div>

      {/* Stats Overview */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {Array.from({ length: 2 }).map((_, i) => (
          <div key={i} className="bg-[var(--cosmic-bg-card)]/50 border border-slate-800 p-5 rounded-xl">
            <div className="flex items-center gap-3 mb-2">
              <div className="p-2 bg-slate-700/30 rounded-lg">
                <div className="w-5 h-5 bg-slate-700/50 rounded" />
              </div>
              <div className="h-4 bg-slate-700/50 rounded w-32" />
            </div>
            <div className="h-8 bg-slate-700 rounded w-12 ml-1" />
          </div>
        ))}
      </div>

      {/* Learning Heatmap */}
      <div>
        <div className="h-5 bg-slate-700 rounded w-40 mb-4" />
        <div className="bg-[var(--cosmic-bg-card)]/50 border border-slate-800 rounded-xl p-6">
          <div className="h-32 bg-slate-800/50 rounded" />
        </div>
      </div>

      {/* Course Progress */}
      <div>
        <div className="h-5 bg-slate-700 rounded w-36 mb-4" />
        <div className="bg-[var(--cosmic-bg-card)]/50 border border-slate-800 rounded-xl p-6 space-y-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="flex items-center gap-4">
              <div className="w-24 rounded-lg bg-slate-800" style={{ aspectRatio: '16/9' }} />
              <div className="flex-1 min-w-0">
                <div className="h-4 bg-slate-700/50 rounded w-48 mb-2" />
                <div className="flex items-center gap-2">
                  <div className="flex-1 bg-slate-800 rounded-full h-1.5" />
                  <div className="h-3 bg-slate-700/50 rounded w-8" />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/**
 * Dashboard skeleton loader - matches real Dashboard layout
 */
export function DashboardSkeleton() {
  return (
    <div className="space-y-10 animate-pulse">
      {/* Welcome Section */}
      <div className="flex flex-col gap-1">
        <div className="h-9 bg-slate-700 rounded w-64 mb-1" />
        <div className="h-5 bg-slate-700/50 rounded w-48" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left Column: Hero */}
        <div className="lg:col-span-2 space-y-8">
          {/* Hero: Active Course Skeleton */}
          <div className="relative bg-[var(--cosmic-bg-card)] rounded-2xl border border-slate-800 p-6 sm:p-8">
            <div className="flex flex-col sm:flex-row gap-6 items-start sm:items-center justify-between">
              <div className="space-y-4 flex-1">
                {/* Badge */}
                <div className="h-6 bg-indigo-500/10 rounded-full w-28" />
                {/* Title & Description */}
                <div>
                  <div className="h-8 bg-slate-700 rounded w-3/4 mb-2" />
                  <div className="h-4 bg-slate-700/50 rounded w-full mb-1" />
                  <div className="h-4 bg-slate-700/50 rounded w-2/3" />
                </div>
                {/* Course Stats */}
                <div className="flex gap-6">
                  <div className="h-5 bg-slate-700/50 rounded w-24" />
                  <div className="h-5 bg-slate-700/50 rounded w-20" />
                </div>
                {/* Progress Bar */}
                <div className="space-y-2 max-w-md">
                  <div className="flex justify-between">
                    <div className="h-3 bg-slate-700/50 rounded w-16" />
                    <div className="h-3 bg-slate-700/50 rounded w-10" />
                  </div>
                  <div className="w-full bg-slate-800 rounded-full h-2">
                    <div className="bg-slate-700 h-2 rounded-full w-1/3" />
                  </div>
                </div>
                {/* Button */}
                <div className="pt-2">
                  <div className="h-12 bg-indigo-500/20 rounded-xl w-48" />
                </div>
              </div>
              {/* Thumbnail */}
              <div className="hidden sm:block w-48 h-32 rounded-lg bg-slate-800 border border-slate-700/50" />
            </div>
          </div>
        </div>

        {/* Right Column: Learning Progress */}
        <div className="space-y-5">
          {/* Progress Bar Card */}
          <div className="bg-[var(--cosmic-bg-card)]/80 border border-slate-800 rounded-xl p-4">
            <div className="flex items-center justify-between mb-3">
              <div>
                <div className="h-4 bg-slate-700/50 rounded w-28 mb-1" />
                <div className="h-6 bg-slate-700 rounded w-12" />
              </div>
              <div className="h-3 bg-slate-700/50 rounded w-24" />
            </div>
            {/* Progress bar */}
            <div className="h-3 bg-slate-800 rounded-full overflow-hidden mb-2" />
            {/* Legend */}
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1">
                <div className="w-2 h-2 rounded-full bg-slate-700" />
                <div className="h-2 bg-slate-700/50 rounded w-16" />
              </div>
              <div className="flex items-center gap-1">
                <div className="w-2 h-2 rounded-full bg-slate-700" />
                <div className="h-2 bg-slate-700/50 rounded w-16" />
              </div>
              <div className="flex items-center gap-1">
                <div className="w-2 h-2 rounded-full bg-slate-700" />
                <div className="h-2 bg-slate-700/50 rounded w-14" />
              </div>
            </div>
          </div>

          {/* Stats Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {Array.from({ length: 2 }).map((_, i) => (
              <div key={i} className="bg-[var(--cosmic-bg-card)]/60 border border-slate-800 rounded-xl p-3 flex flex-col gap-2">
                <div className="w-7 h-7 rounded-lg bg-slate-700/50" />
                <div>
                  <div className="h-3 bg-slate-700/50 rounded w-20 mb-2" />
                  <div className="h-7 bg-slate-700 rounded w-16 mb-1" />
                  <div className="h-3 bg-slate-700/50 rounded w-24" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* My Courses Section */}
      <div className="space-y-8">
        <div className="flex items-center justify-between">
          <div className="h-6 bg-slate-700 rounded w-32" />
          <div className="h-4 bg-slate-700/50 rounded w-20" />
        </div>

        {/* Course Cards Grid */}
        <div className="space-y-6">
          <div>
            <div className="h-5 bg-slate-700/50 rounded w-40 mb-4" />
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <CardSkeleton key={i} />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Lesson content skeleton loader
 */
export function LessonSkeleton() {
  return (
    <div className="space-y-6 animate-pulse">
      {/* Title */}
      <div className="h-8 bg-slate-700 rounded w-2/3" />

      {/* Content blocks */}
      <div className="space-y-4">
        <div className="h-4 bg-slate-700/50 rounded w-full" />
        <div className="h-4 bg-slate-700/50 rounded w-5/6" />
        <div className="h-4 bg-slate-700/50 rounded w-4/5" />
      </div>

      {/* Video placeholder */}
      <div className="aspect-video bg-slate-800/50 rounded-xl border border-slate-700/50" />

      {/* More content */}
      <div className="space-y-4">
        <div className="h-4 bg-slate-700/50 rounded w-full" />
        <div className="h-4 bg-slate-700/50 rounded w-3/4" />
      </div>
    </div>
  );
}

/**
 * Students list page skeleton loader
 */
export function StudentsPageSkeleton() {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 animate-pulse">
      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center gap-3 mb-2">
          <div className="w-10 h-10 bg-indigo-600/30 rounded-lg" />
          <div className="h-8 bg-slate-700 rounded w-64" />
        </div>
        <div className="h-4 bg-slate-700/50 rounded w-80" />
      </div>

      {/* Search */}
      <div className="mb-6">
        <div className="h-10 bg-[var(--cosmic-bg-card)]/50 border border-slate-700 rounded-lg w-full max-w-md" />
      </div>

      {/* Stats */}
      <div className="h-4 bg-slate-700/50 rounded w-40 mb-4" />

      {/* Table */}
      <div className="bg-[var(--cosmic-bg-card)]/50 border border-slate-800 rounded-lg overflow-hidden">
        {/* Header */}
        <div className="bg-slate-800/50 px-4 py-3 flex gap-4">
          <div className="w-6 h-6 bg-slate-700 rounded" />
          <div className="flex-1 h-4 bg-slate-700 rounded" />
          <div className="flex-1 h-4 bg-slate-700 rounded" />
          <div className="w-20 h-4 bg-slate-700 rounded" />
          <div className="w-16 h-4 bg-slate-700 rounded" />
          <div className="w-16 h-4 bg-slate-700 rounded" />
          <div className="w-32 h-4 bg-slate-700 rounded" />
          <div className="w-16 h-4 bg-slate-700 rounded" />
        </div>
        {/* Rows */}
        {Array.from({ length: 10 }).map((_, i) => (
          <div key={i} className="px-4 py-3 flex items-center gap-4 border-t border-slate-800">
            <div className="w-6 h-6 bg-slate-700/50 rounded" />
            <div className="flex items-center gap-3 flex-1">
              <div className="w-8 h-8 bg-slate-700 rounded-full" />
              <div className="h-4 bg-slate-700/50 rounded w-32" />
            </div>
            <div className="flex-1 h-4 bg-slate-700/50 rounded w-40" />
            <div className="w-20 h-6 bg-slate-700/30 rounded-full" />
            <div className="w-16 h-4 bg-slate-700/50 rounded" />
            <div className="w-16 h-4 bg-slate-700/50 rounded" />
            <div className="w-32 h-4 bg-slate-700/50 rounded" />
            <div className="w-8 h-8 bg-slate-700/30 rounded" />
          </div>
        ))}
      </div>

      {/* Pagination */}
      <div className="flex items-center justify-between mt-6">
        <div className="h-4 bg-slate-700/50 rounded w-40" />
        <div className="flex items-center gap-2">
          <div className="h-10 bg-slate-800 rounded-lg w-24" />
          <div className="h-6 bg-slate-700/50 rounded w-16" />
          <div className="h-10 bg-slate-800 rounded-lg w-24" />
        </div>
      </div>
    </div>
  );
}

/**
 * Student profile page skeleton loader
 */
export function StudentProfileSkeleton() {
  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 animate-pulse">
      {/* Back button */}
      <div className="h-5 bg-slate-700/50 rounded w-20 mb-6" />

      {/* Header Card */}
      <div className="bg-[var(--cosmic-bg-card)]/50 border border-slate-800 rounded-lg p-6 mb-6">
        <div className="flex items-start gap-6">
          {/* Avatar */}
          <div className="w-20 h-20 bg-slate-700 rounded-full" />
          {/* Info */}
          <div className="flex-1">
            <div className="flex items-center gap-3 mb-2">
              <div className="h-8 bg-slate-700 rounded w-48" />
              <div className="h-6 bg-slate-700/30 rounded-full w-20" />
            </div>
            <div className="flex items-center gap-4">
              <div className="h-4 bg-slate-700/50 rounded w-48" />
              <div className="h-4 bg-slate-700/50 rounded w-40" />
            </div>
          </div>
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mb-6">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="bg-[var(--cosmic-bg-card)]/50 border border-slate-800 rounded-lg p-4">
            <div className="flex items-center gap-2 mb-2">
              <div className="w-4 h-4 bg-slate-700/50 rounded" />
              <div className="h-3 bg-slate-700/50 rounded w-24" />
            </div>
            <div className="h-8 bg-slate-700 rounded w-12" />
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className="border-b border-slate-800 mb-6">
        <div className="flex gap-6">
          <div className="h-4 bg-slate-700 rounded w-24 pb-3" />
          <div className="h-4 bg-slate-700/50 rounded w-24 pb-3" />
        </div>
      </div>

      {/* Enrollments List */}
      <div className="bg-[var(--cosmic-bg-card)]/50 border border-slate-800 rounded-lg overflow-hidden">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="p-4 flex items-center justify-between border-b border-slate-800 last:border-0">
            <div className="flex-1">
              <div className="flex items-center gap-3 mb-2">
                <div className="h-5 bg-slate-700 rounded w-48" />
                <div className="h-5 bg-slate-700/30 rounded-full w-16" />
              </div>
              <div className="h-3 bg-slate-700/50 rounded w-32" />
            </div>
            <div className="flex items-center gap-4">
              <div className="w-32">
                <div className="flex justify-between mb-1">
                  <div className="h-3 bg-slate-700/50 rounded w-16" />
                  <div className="h-3 bg-slate-700/50 rounded w-8" />
                </div>
                <div className="h-2 bg-slate-700 rounded-full" />
              </div>
              <div className="w-8 h-8 bg-slate-700/30 rounded" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Analytics page skeleton loader
 */
export function AnalyticsPageSkeleton() {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 animate-pulse">
      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center gap-3 mb-2">
          <div className="w-10 h-10 bg-indigo-600/30 rounded-lg" />
          <div className="h-8 bg-slate-700 rounded w-48" />
        </div>
        <div className="h-4 bg-slate-700/50 rounded w-64" />
      </div>

      {/* Overview Cards - 4 columns */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="bg-[var(--cosmic-bg-card)]/50 border border-slate-800 rounded-lg p-6">
            <div className="flex items-center gap-2 mb-2">
              <div className="w-4 h-4 bg-slate-700/50 rounded" />
              <div className="h-3 bg-slate-700/50 rounded w-24" />
            </div>
            <div className="h-9 bg-slate-700 rounded w-16" />
            {i === 1 && <div className="h-3 bg-slate-700/50 rounded w-20 mt-1" />}
          </div>
        ))}
      </div>

      {/* Trends - 3 columns */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="bg-[var(--cosmic-bg-card)]/50 border border-slate-800 rounded-lg p-6">
            <div className="flex items-center gap-2 mb-2">
              <div className="w-4 h-4 bg-slate-700/50 rounded" />
              <div className="h-3 bg-slate-700/50 rounded w-32" />
            </div>
            <div className="h-8 bg-slate-700 rounded w-12" />
          </div>
        ))}
      </div>

      {/* Two columns: Segments & Needs Attention */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
        {/* Segments */}
        <div className="bg-[var(--cosmic-bg-card)]/50 border border-slate-800 rounded-lg p-6">
          <div className="h-5 bg-slate-700 rounded w-32 mb-4" />
          <div className="space-y-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-3 h-3 bg-slate-700 rounded-full" />
                  <div className="h-4 bg-slate-700/50 rounded w-28" />
                </div>
                <div className="h-4 bg-slate-700 rounded w-8" />
              </div>
            ))}
          </div>
        </div>

        {/* Needs Attention */}
        <div className="bg-[var(--cosmic-bg-card)]/50 border border-slate-800 rounded-lg p-6">
          <div className="flex items-center gap-2 mb-4">
            <div className="w-5 h-5 bg-yellow-400/30 rounded" />
            <div className="h-5 bg-slate-700 rounded w-40" />
          </div>
          <div className="space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="flex items-center justify-between p-3 bg-slate-800/50 rounded-lg">
                <div className="flex-1">
                  <div className="h-4 bg-slate-700/50 rounded w-32 mb-1" />
                  <div className="h-3 bg-slate-700/30 rounded w-40" />
                </div>
                <div className="flex items-center gap-3">
                  <div className="w-16 h-1.5 bg-slate-700 rounded-full" />
                  <div className="h-3 bg-slate-700/50 rounded w-8" />
                  <div className="h-3 bg-slate-700/50 rounded w-16" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Course Stats Table */}
      <div className="bg-[var(--cosmic-bg-card)]/50 border border-slate-800 rounded-lg overflow-hidden">
        <div className="p-6 border-b border-slate-800">
          <div className="h-5 bg-slate-700 rounded w-40" />
        </div>
        {/* Header */}
        <div className="bg-slate-800/50 px-6 py-3 flex gap-4">
          <div className="flex-1 h-4 bg-slate-700 rounded" />
          <div className="w-20 h-4 bg-slate-700 rounded" />
          <div className="w-20 h-4 bg-slate-700 rounded" />
          <div className="w-20 h-4 bg-slate-700 rounded" />
          <div className="w-24 h-4 bg-slate-700 rounded" />
        </div>
        {/* Rows */}
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="px-6 py-4 flex items-center gap-4 border-t border-slate-800">
            <div className="flex-1 h-4 bg-slate-700/50 rounded w-48" />
            <div className="w-20 h-4 bg-slate-700/50 rounded" />
            <div className="w-20 h-4 bg-slate-700/50 rounded" />
            <div className="w-20 h-4 bg-slate-700/50 rounded" />
            <div className="w-24 flex items-center gap-2">
              <div className="w-16 h-2 bg-slate-700 rounded-full" />
              <div className="h-4 bg-slate-700/50 rounded w-8" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Error state for failed data loading with detailed error type display
 */
export function LoadErrorState({
  errorType,
  title,
  description,
  retryLabel,
  onRetry,
}: {
  errorType?: string | null
  title: string
  description: string
  retryLabel: string
  onRetry: () => void
}) {
  return (
    <div className="flex flex-col items-center justify-center py-20 text-center">
      <div className="w-16 h-16 rounded-full bg-red-500/10 border border-red-500/20 flex items-center justify-center mb-4">
        <svg className="w-8 h-8 text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4.5c-.77-.833-2.694-.833-3.464 0L3.34 16.5c-.77.833.192 2.5 1.732 2.5z" />
        </svg>
      </div>
      <h3 className="text-lg font-semibold text-white mb-2">{title}</h3>
      <p className="text-slate-400 max-w-md mb-4">{description}</p>
      {errorType && (
        <p className="text-xs text-slate-500 mb-4 font-mono bg-slate-800/50 px-3 py-1.5 rounded-lg">
          {{
            timeout: 'ERR_TIMEOUT',
            cors: 'ERR_CORS',
            network: 'ERR_NETWORK',
            server: 'ERR_SERVER',
          }[errorType] ?? `ERR_UNKNOWN — ${errorType}`}
        </p>
      )}
      <div className="flex items-center gap-3">
        <button
          onClick={onRetry}
          className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-500 transition-colors"
        >
          {retryLabel}
        </button>
      </div>
    </div>
  )
}

export default LoadingSpinner;

'use client';

/**
 * Placeholder for the lesson sidebar shown while course-structure is still
 * loading. Mirrors CourseContent's layout (title + progress line + a list of
 * lesson rows) so swapping in the real content doesn't shift the panel.
 */
export const CourseContentSkeleton: React.FC = () => {
  return (
    <div className="space-y-4 animate-pulse" aria-hidden="true">
      {/* Header */}
      <div className="flex flex-col gap-2">
        <div className="h-5 w-2/3 rounded bg-white/10" />
        <div className="h-3 w-1/3 rounded bg-white/5" />
      </div>

      {/* Lesson rows */}
      <div className="space-y-2 pt-1">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="flex items-center gap-3">
            <div className="h-4 w-4 flex-shrink-0 rounded-full bg-white/10" />
            <div
              className="h-4 rounded bg-white/10"
              style={{ width: `${70 - (i % 3) * 12}%` }}
            />
          </div>
        ))}
      </div>
    </div>
  );
};

export default CourseContentSkeleton;

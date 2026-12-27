"use client";

import React, { useState, useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { Search, X, BookOpen, Lock } from "lucide-react";
import { UserMenu } from "./UserMenu";
import { NotificationsPopover } from "./NotificationsPopover";
import { MomentumIndicator } from "./MomentumIndicator";
import { search, SearchResult } from "@/app/api/search";

interface TopBarProps {
  userName: string;
  userEmail?: string;
  userRoles: string[];
  avatarUrl?: string | null;
  onLogout?: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  userName,
  userEmail,
  userRoles,
  avatarUrl,
  onLogout,
}) => {
  const t = useTranslations();
  const router = useRouter();

  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SearchResult | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [showResults, setShowResults] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);
  const searchTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Debounced search
  useEffect(() => {
    if (searchTimeoutRef.current) {
      clearTimeout(searchTimeoutRef.current);
    }

    if (searchQuery.trim().length < 2) {
      setSearchResults(null);
      setShowResults(false);
      return;
    }

    setIsSearching(true);
    searchTimeoutRef.current = setTimeout(async () => {
      const results = await search(searchQuery);
      setSearchResults(results);
      setShowResults(true);
      setIsSearching(false);
    }, 300);

    return () => {
      if (searchTimeoutRef.current) {
        clearTimeout(searchTimeoutRef.current);
      }
    };
  }, [searchQuery]);

  // Close search results on click outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        searchRef.current &&
        !searchRef.current.contains(event.target as Node)
      ) {
        setShowResults(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleResultClick = (
    type: "course" | "lesson",
    id: number,
    hasAccess: boolean,
    courseSlug?: string,
    lessonSlug?: string,
  ) => {
    if (!hasAccess) {
      return;
    }
    setShowResults(false);
    setSearchQuery("");
    if (type === "lesson") {
      if (courseSlug && lessonSlug) {
        router.push(`/course/${courseSlug}/lesson/${lessonSlug}`);
      } else {
        router.push(`/lesson/${id}`);
      }
    }
  };

  const clearSearch = () => {
    setSearchQuery("");
    setSearchResults(null);
    setShowResults(false);
  };

  return (
    <header className="h-16 border-b border-slate-800/60 bg-[var(--cosmic-bg)]/50 backdrop-blur-sm flex items-center justify-between px-6 sticky top-0 z-30">
      <div className="flex items-center w-full max-w-md" ref={searchRef}>
        <div className="relative w-full hidden md:block">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onFocus={() => searchResults && setShowResults(true)}
            placeholder={t("library.searchPlaceholder")}
            className="w-full bg-[var(--cosmic-bg-card)]/50 border border-slate-800 text-sm text-slate-200 rounded-lg pl-10 pr-10 py-2 focus:outline-none focus:border-indigo-500/50 focus:ring-1 focus:ring-indigo-500/50 transition-all"
          />
          {searchQuery && (
            <button
              onClick={clearSearch}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          )}

          {/* Search Results Dropdown */}
          {showResults && searchResults && (
            <div className="absolute top-full left-0 right-0 mt-2 bg-[var(--cosmic-bg-card)] border border-slate-700 rounded-lg shadow-xl overflow-hidden z-50 max-h-96 overflow-y-auto">
              {isSearching ? (
                <div className="p-4 text-center text-slate-400 text-sm">
                  {t("common.loading")}
                </div>
              ) : (
                <>
                  {searchResults.courses.length === 0 &&
                  searchResults.lessons.length === 0 ? (
                    <div className="p-4 text-center text-slate-400 text-sm">
                      {t("library.noSearchResults")}
                    </div>
                  ) : (
                    <>
                      {/* Courses */}
                      {searchResults.courses.length > 0 && (
                        <div>
                          <div className="px-3 py-2 text-xs font-semibold text-slate-500 uppercase bg-slate-800/50">
                            {t("common.courses")}
                          </div>
                          {searchResults.courses.map((course) => (
                            <button
                              key={`course-${course.id}`}
                              onClick={() =>
                                handleResultClick(
                                  "course",
                                  course.id,
                                  course.hasAccess
                                )
                              }
                              className={`w-full px-4 py-3 text-left transition-colors flex items-center gap-3 ${
                                course.hasAccess
                                  ? "hover:bg-slate-800"
                                  : "opacity-60 cursor-not-allowed"
                              }`}
                            >
                              {course.hasAccess ? (
                                <BookOpen className="w-4 h-4 text-indigo-400 flex-shrink-0" />
                              ) : (
                                <Lock className="w-4 h-4 text-slate-500 flex-shrink-0" />
                              )}
                              <div className="min-w-0 flex-1">
                                <div className="text-sm text-slate-200 truncate">
                                  {course.title}
                                </div>
                                {course.description && (
                                  <div className="text-xs text-slate-500 truncate">
                                    {course.description}
                                  </div>
                                )}
                              </div>
                              {!course.hasAccess && (
                                <span className="text-xs text-slate-500 flex-shrink-0">
                                  {t("common.locked")}
                                </span>
                              )}
                            </button>
                          ))}
                        </div>
                      )}

                      {/* Lessons */}
                      {searchResults.lessons.length > 0 && (
                        <div>
                          <div className="px-3 py-2 text-xs font-semibold text-slate-500 uppercase bg-slate-800/50">
                            {t("common.lessons")}
                          </div>
                          {searchResults.lessons.map((lesson) => (
                            <button
                              key={`lesson-${lesson.id}`}
                              onClick={() =>
                                handleResultClick(
                                  "lesson",
                                  lesson.id,
                                  lesson.hasAccess,
                                  lesson.section?.course?.slug,
                                  lesson.slug,
                                )
                              }
                              className={`w-full px-4 py-3 text-left transition-colors flex items-center gap-3 ${
                                lesson.hasAccess
                                  ? "hover:bg-slate-800"
                                  : "opacity-60 cursor-not-allowed"
                              }`}
                            >
                              {lesson.hasAccess ? (
                                <BookOpen className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                              ) : (
                                <Lock className="w-4 h-4 text-slate-500 flex-shrink-0" />
                              )}
                              <div className="min-w-0 flex-1">
                                <div className="text-sm text-slate-200 truncate">
                                  {lesson.title}
                                </div>
                                <div className="text-xs text-slate-500 truncate">
                                  {lesson.section.course.title} →{" "}
                                  {lesson.section.title}
                                </div>
                              </div>
                              {!lesson.hasAccess && (
                                <span className="text-xs text-slate-500 flex-shrink-0">
                                  {t("common.locked")}
                                </span>
                              )}
                            </button>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center space-x-4 md:space-x-6">
        {/* Momentum indicator */}
        <div className="hidden md:block">
          <MomentumIndicator />
        </div>

        {/* Notifications - hidden on mobile, shown in mobile header instead */}
        <div className="hidden md:block">
          <NotificationsPopover />
        </div>

        {/* User Menu */}
        <div className="hidden md:block">
          <UserMenu
            userName={userName}
            userEmail={userEmail}
            userRoles={userRoles}
            avatarUrl={avatarUrl}
            onLogout={onLogout}
          />
        </div>
      </div>
    </header>
  );
};

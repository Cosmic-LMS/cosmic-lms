"use client";

import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ChevronDown,
  ChevronRight,
  Loader2,
  X,
  Plus,
} from "lucide-react";
import { getAvailableLessons, AvailableCourse } from "@/app/api/career-graph";
import { useTranslations } from "next-intl";

export interface LessonToAdd {
  lessonId: number;
  title: string;
  moduleId: number;
  sectionId: number;
}

export interface CreateLessonRequest {
  sectionId: number;
  courseId: number;
}

interface ContextMenuProps {
  professionId: number;
  position: { x: number; y: number };
  onAddLesson: (lesson: LessonToAdd) => void;
  onClose: () => void;
  onCreateLesson?: (request: CreateLessonRequest) => void;
}

export function ContextMenu({
  professionId,
  position,
  onAddLesson,
  onClose,
  onCreateLesson,
}: ContextMenuProps) {
  const t = useTranslations("career.editor");
  const [courses, setCourses] = useState<AvailableCourse[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [expandedCourses, setExpandedCourses] = useState<Set<number>>(new Set());
  const [expandedSections, setExpandedSections] = useState<Set<number>>(new Set());
  const menuRef = useRef<HTMLDivElement>(null);

  // Load lessons on mount
  useEffect(() => {
    const loadAvailableLessons = async () => {
      const result = await getAvailableLessons(professionId);
      if (result) {
        setCourses(result.courses);
      }
      setIsLoading(false);
    };
    loadAvailableLessons();
  }, [professionId]);

  // Close on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [onClose]);

  // Close on escape
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, [onClose]);

  const toggleCourse = (courseId: number) => {
    setExpandedCourses((prev) => {
      const next = new Set(prev);
      if (next.has(courseId)) {
        next.delete(courseId);
      } else {
        next.add(courseId);
      }
      return next;
    });
  };

  const toggleSection = (sectionId: number) => {
    setExpandedSections((prev) => {
      const next = new Set(prev);
      if (next.has(sectionId)) {
        next.delete(sectionId);
      } else {
        next.add(sectionId);
      }
      return next;
    });
  };

  const handleSelectLesson = (lesson: LessonToAdd) => {
    onAddLesson(lesson);
    onClose();
  };

  // Adjust position to keep menu in viewport
  const adjustedPosition = {
    x: Math.min(position.x, window.innerWidth - 300),
    y: Math.min(position.y, window.innerHeight - 400),
  };

  return (
    <motion.div
      ref={menuRef}
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.95 }}
      transition={{ duration: 0.1 }}
      className="fixed z-50"
      style={{ left: adjustedPosition.x, top: adjustedPosition.y }}
    >
      <div className="max-h-[400px] w-72 overflow-y-auto rounded-xl border border-white/10 bg-[var(--cosmic-bg-card)]/95 shadow-xl backdrop-blur-md">
          <div className="sticky top-0 flex items-center justify-between border-b border-white/10 bg-[var(--cosmic-bg-card)]/95 px-4 py-3">
            <p className="text-sm font-medium text-white">{t("availableLessons")}</p>
            <button
              onClick={onClose}
              className="rounded-lg p-1 text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {isLoading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-indigo-400" />
            </div>
          ) : (
            <div className="p-2">
              {courses.map((course) => (
                <div key={course.id} className="mb-1">
                  <button
                    onClick={() => toggleCourse(course.id)}
                    className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm font-medium text-slate-200 transition-colors hover:bg-white/5"
                  >
                    {expandedCourses.has(course.id) ? (
                      <ChevronDown className="h-4 w-4 text-slate-500" />
                    ) : (
                      <ChevronRight className="h-4 w-4 text-slate-500" />
                    )}
                    {course.title}
                  </button>

                  <AnimatePresence>
                    {expandedCourses.has(course.id) && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        className="overflow-hidden pl-4"
                      >
                        {course.sections.map((section) => (
                          <div key={section.id} className="mb-1">
                            <button
                              onClick={() => toggleSection(section.id)}
                              className="flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left text-xs text-slate-400 transition-colors hover:bg-white/5 hover:text-slate-300"
                            >
                              {expandedSections.has(section.id) ? (
                                <ChevronDown className="h-3 w-3" />
                              ) : (
                                <ChevronRight className="h-3 w-3" />
                              )}
                              {section.title}
                            </button>

                            <AnimatePresence>
                              {expandedSections.has(section.id) && (
                                <motion.div
                                  initial={{ height: 0, opacity: 0 }}
                                  animate={{ height: "auto", opacity: 1 }}
                                  exit={{ height: 0, opacity: 0 }}
                                  className="overflow-hidden pl-4"
                                >
                                  {section.lessons.map((lesson) => (
                                    <button
                                      key={lesson.id}
                                      onClick={() =>
                                        !lesson.inGraph && handleSelectLesson({
                                          lessonId: lesson.id,
                                          title: lesson.title,
                                          moduleId: course.id,
                                          sectionId: section.id,
                                        })
                                      }
                                      disabled={lesson.inGraph}
                                      className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-colors ${
                                        lesson.inGraph
                                          ? "cursor-not-allowed text-slate-600"
                                          : "text-slate-300 hover:bg-indigo-500/20 hover:text-white"
                                      }`}
                                    >
                                      <span
                                        className={`h-1.5 w-1.5 rounded-full ${
                                          lesson.inGraph ? "bg-green-500" : "bg-slate-600"
                                        }`}
                                      />
                                      {lesson.title}
                                      {lesson.inGraph && (
                                        <span className="ml-auto text-[10px] text-green-500">
                                          {t("inGraph")}
                                        </span>
                                      )}
                                    </button>
                                  ))}
                                  {onCreateLesson && (
                                    <button
                                      onClick={() => onCreateLesson({ sectionId: section.id, courseId: course.id })}
                                      className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs text-indigo-400 transition-colors hover:bg-indigo-500/20 hover:text-indigo-300"
                                    >
                                      <Plus className="h-3 w-3" />
                                      {t("addLesson")}
                                    </button>
                                  )}
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </div>
                        ))}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              ))}
            </div>
          )}
        </div>
    </motion.div>
  );
}

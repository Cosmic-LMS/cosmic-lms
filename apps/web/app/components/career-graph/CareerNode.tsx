"use client";

import { useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useTranslations } from "next-intl";
import { CareerPathNode } from "./types";
import { BookOpen, CheckCircle, Lock, Plus, Move, Trash2 } from "lucide-react";

interface CareerNodeProps {
  node: CareerPathNode;
  index: number;
  isCurrentLesson: boolean;
  isHovered: boolean;
  lessonTitle: string;
  onHover: (nodeId: number | null) => void;
  onClick: (lessonId: number) => void;
  isLocked: boolean;
  isInactive?: boolean;
  isHidden?: boolean;
  // Edit mode props
  isEditMode?: boolean;
  isSelected?: boolean;
  isDragging?: boolean;
  isCreatingConnection?: boolean;
  isConnectionSource?: boolean;
  onDragStart?: (nodeId: number, e: React.MouseEvent) => void;
  onConnectionClick?: (lessonId: number, e: React.MouseEvent) => void;
  onDelete?: (nodeId: number) => void;
}

export function CareerNode({
  node,
  index,
  isCurrentLesson,
  isHovered,
  lessonTitle,
  onHover,
  onClick,
  isLocked,
  isInactive = false,
  isHidden = false,
  isEditMode = false,
  isSelected = false,
  isDragging = false,
  isCreatingConnection = false,
  isConnectionSource = false,
  onDragStart,
  onConnectionClick,
  onDelete,
}: CareerNodeProps) {
  const t = useTranslations("career");
  const isCompleted = node.completed;
  const hasMounted = useRef(false);

  useEffect(() => {
    hasMounted.current = true;
  }, []);

  const handleMouseDown = (e: React.MouseEvent) => {
    if (isEditMode && onDragStart) {
      onDragStart(node.id, e);
    }
  };

  const handleClick = (e: React.MouseEvent) => {
    if (isEditMode) {
      // If we're creating a connection, clicking on target node completes it
      if (isCreatingConnection && !isConnectionSource && onConnectionClick) {
        e.stopPropagation();
        onConnectionClick(node.lessonId, e);
      }
      // Otherwise, clicking is handled by onDragStart
      return;
    }
    if (!isLocked) {
      onClick(node.lessonId);
    }
  };

  const handleConnectionButtonClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    onConnectionClick?.(node.lessonId, e);
  };

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.5, y: 20 }}
      animate={{
        opacity: isHidden ? 0 : 1,
        scale: isHidden ? 0 : isDragging ? 1.1 : 1,
        y: 0,
      }}
      transition={hasMounted.current
        ? { duration: 0.2, ease: "easeOut" }
        : { delay: 0.3 + index * 0.04, duration: 0.5, ease: [0.25, 0.46, 0.45, 0.94] }
      }
      className="absolute"
      style={{
        left: node.xPosition - 40,
        top: node.yPosition - 40,
        // Lift hovered/selected/dragging nodes above others
        zIndex: isDragging ? 100 : isSelected ? 70 : isHovered ? 60 : 10,
        pointerEvents: isHidden ? "none" : "auto",
      }}
      onMouseEnter={() => onHover(node.id)}
      onMouseLeave={() => onHover(null)}
    >
      <motion.div
        className={`
          relative flex h-20 w-20 items-center justify-center
          transition-all duration-200
          ${isLocked ? "opacity-50 blur-[1px]" : ""}
          ${isInactive ? "opacity-40" : ""}
          ${isEditMode ? "cursor-move" : isLocked ? "cursor-not-allowed" : "cursor-pointer"}
          ${isSelected ? "ring-2 ring-indigo-400 ring-offset-2 ring-offset-slate-900 rounded-full" : ""}
          ${isConnectionSource ? "ring-2 ring-cyan-400 ring-offset-2 ring-offset-slate-900 rounded-full" : ""}
        `}
        whileHover={{ scale: isLocked && !isEditMode ? 1 : 1.1 }}
        whileTap={{ scale: isLocked && !isEditMode ? 1 : 0.95 }}
        onMouseDown={handleMouseDown}
        onClick={handleClick}
      >
        {/* Node SVG */}
        <svg
          width="80"
          height="80"
          viewBox="0 0 80 80"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          {isCurrentLesson ? (
            // Half-filled state for the last completed node
            <>
              <circle
                cx="40"
                cy="40"
                r="36"
                className="fill-[var(--career-node-ring)]"
                stroke="#704FFF"
                strokeWidth="3"
              />
              <circle
                cx="40"
                cy="40"
                r="28"
                className="fill-[var(--career-node-ring)]"
                stroke="#704FFF"
                strokeWidth="2.5"
              />
              <path
                d="M40 12C55.464 12 68 24.536 68 40C68 55.464 55.464 68 40 68V12Z"
                fill="#704FFF"
              />
              <circle cx="40" cy="40" r="10" fill="#704FFF" />
            </>
          ) : isCompleted ? (
            // Completed node - purple filled
            <>
              <circle
                cx="40"
                cy="40"
                r="36"
                className="fill-[var(--career-node-ring)]"
                stroke="#704FFF"
                strokeWidth="3"
              />
              <circle cx="40" cy="40" r="28" fill="#704FFF" />
            </>
          ) : (
            // Incomplete node - gray
            <>
              <circle
                cx="40"
                cy="40"
                r="36"
                className="fill-[var(--career-node-ring)] stroke-[var(--career-node-locked-stroke)]"
                strokeWidth="3"
              />
              <circle cx="40" cy="40" r="28" className="fill-[var(--career-node-locked)]" />
            </>
          )}
        </svg>

        {/* Icon inside node */}
        <div className="absolute inset-0 flex items-center justify-center">
          {isCurrentLesson ? (
            <motion.div
              animate={{ scale: [1, 1.2, 1] }}
              transition={{ repeat: Infinity, duration: 2 }}
              className="h-5 w-5 rounded-full bg-indigo-400"
            />
          ) : isCompleted ? (
            <CheckCircle className="h-8 w-8 text-white" />
          ) : isLocked ? (
            <Lock className="h-6 w-6 text-slate-400" />
          ) : (
            <BookOpen className="h-6 w-6 text-slate-300" />
          )}
        </div>

        {/* Orbiting satellite for current lesson */}
        {isCurrentLesson && (
          <motion.div
            className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none"
            animate={{ rotate: 360 }}
            transition={{ repeat: Infinity, duration: 5, ease: "linear" }}
          >
            <svg
              width="120"
              height="120"
              viewBox="-12 -12 120 120"
              style={{ overflow: 'visible' }}
            >
              <defs>
                {/* Gradient along the arc path */}
                <linearGradient id={`comet-tail-${node.id}`} gradientUnits="userSpaceOnUse" x1="48" y1="4" x2="4" y2="48">
                  <stop offset="0%" stopColor="#E0D4FF" stopOpacity="1" />
                  <stop offset="50%" stopColor="#A78BFA" stopOpacity="0.5" />
                  <stop offset="100%" stopColor="#704FFF" stopOpacity="0" />
                </linearGradient>
                {/* Glow filter for head */}
                <filter id={`comet-glow-${node.id}`} x="-100%" y="-100%" width="300%" height="300%">
                  <feGaussianBlur stdDeviation="2.5" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
                {/* Soft blur for tail */}
                <filter id={`tail-blur-${node.id}`} x="-100%" y="-100%" width="300%" height="300%">
                  <feGaussianBlur stdDeviation="4" />
                </filter>
              </defs>

              {/* Orbit path (very subtle) */}
              <circle
                cx="48"
                cy="48"
                r="44"
                fill="none"
                stroke="#704FFF"
                strokeWidth="1"
                opacity="0.15"
              />

              {/* Comet tail - arc along orbit */}
              <path
                d="M 48 4 A 44 44 0 0 0 4 48"
                stroke={`url(#comet-tail-${node.id})`}
                strokeWidth="6"
                strokeLinecap="round"
                fill="none"
                filter={`url(#tail-blur-${node.id})`}
              />

              {/* Comet head glow */}
              <circle
                cx="48"
                cy="4"
                r="5"
                fill="#A78BFA"
                filter={`url(#comet-glow-${node.id})`}
                opacity="0.7"
              />
              {/* Comet head (bright dot) */}
              <circle
                cx="48"
                cy="4"
                r="3"
                fill="#E0D4FF"
                filter={`url(#comet-glow-${node.id})`}
              />
              <circle
                cx="48"
                cy="4"
                r="1.5"
                fill="white"
              />
            </svg>
          </motion.div>
        )}
      </motion.div>

      {/* Connection button for edit mode - only show on source node or when not creating connection */}
      <AnimatePresence>
        {isEditMode && (isHovered || isSelected || isConnectionSource) && (!isCreatingConnection || isConnectionSource) && (
          <motion.button
            initial={{ opacity: 0, scale: 0.5 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.5 }}
            onClick={handleConnectionButtonClick}
            className={`absolute -right-2 -top-2 z-[300] flex h-7 w-7 items-center justify-center rounded-full border-2 shadow-lg transition-colors ${
              isConnectionSource
                ? "border-cyan-400 bg-cyan-500 text-white"
                : "border-indigo-400 bg-slate-800 text-indigo-400 hover:bg-indigo-500 hover:text-white"
            }`}
            title={isConnectionSource ? t("editor.creatingConnectionTitle") : t("editor.createConnection")}
          >
            <Plus className="h-4 w-4" />
          </motion.button>
        )}
      </AnimatePresence>

      {/* Delete button for edit mode - show on hovered/selected node when not creating connection */}
      <AnimatePresence>
        {isEditMode && (isHovered || isSelected) && !isCreatingConnection && onDelete && (
          <motion.button
            initial={{ opacity: 0, scale: 0.5 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.5 }}
            onClick={(e) => {
              e.stopPropagation();
              onDelete(node.id);
            }}
            className="absolute -left-2 -top-2 z-[300] flex h-7 w-7 items-center justify-center rounded-full border-2 border-red-400 bg-slate-800 text-red-400 shadow-lg transition-colors hover:bg-red-500 hover:text-white"
            title={t("editor.deleteNode")}
          >
            <Trash2 className="h-4 w-4" />
          </motion.button>
        )}
      </AnimatePresence>

      {/* Drag indicator for edit mode */}
      <AnimatePresence>
        {isEditMode && isDragging && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute -bottom-2 left-1/2 -translate-x-1/2 rounded-full bg-indigo-500/80 px-2 py-0.5"
          >
            <Move className="h-3 w-3 text-white" />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Tooltip on hover */}
      <AnimatePresence>
        {isHovered && !isDragging && (
          <motion.div
            initial={{ opacity: 0, y: 10, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 5, scale: 0.95 }}
            className="absolute -top-20 left-1/2 z-50 -translate-x-1/2 whitespace-nowrap rounded-xl border border-indigo-500/30 bg-[var(--cosmic-bg-card)]/95 px-4 py-2.5 shadow-xl backdrop-blur-sm select-none pointer-events-none"
          >
            <p className="text-sm font-medium text-white">{lessonTitle}</p>
            {isEditMode ? (
              <p className="mt-1 text-xs text-slate-400">
                {isCreatingConnection && !isConnectionSource
                  ? t("editor.clickToConnect")
                  : isConnectionSource
                  ? t("editor.selectTargetNode")
                  : t("editor.dragToMove")}
              </p>
            ) : (
              <>
                {isLocked && (
                  <p className="mt-1 text-xs text-red-400">{t("editor.courseNotAvailable")}</p>
                )}
                {isCompleted && !isLocked && (
                  <p className="mt-1 text-xs text-green-400">{t("completed")}</p>
                )}
                {!isCompleted && !isLocked && (
                  <p className="mt-1 text-xs text-slate-400">{t("editor.clickToStart")}</p>
                )}
              </>
            )}
            {/* Arrow */}
            <div className="absolute -bottom-1.5 left-1/2 h-3 w-3 -translate-x-1/2 rotate-45 border-b border-r border-indigo-500/30 bg-[var(--cosmic-bg-card)]/95" />
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

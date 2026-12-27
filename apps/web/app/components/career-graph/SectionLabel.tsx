"use client";

import { useMemo } from "react";
import { motion } from "framer-motion";
import { CareerPathNode } from "./types";

interface SectionLabelProps {
  sectionId: number;
  sectionName: string;
  nodes: CareerPathNode[];
  isLocked: boolean;
  isHighlighted?: boolean;
}

export function SectionLabel({
  sectionId: _sectionId,
  sectionName,
  nodes,
  isLocked,
  isHighlighted = false,
}: SectionLabelProps) {
  const position = useMemo(() => {
    if (nodes.length === 0) return null;

    const nodeRadius = 40;
    const horizontalPadding = 32;
    const labelOffset = 70;

    const minCenterX = Math.min(...nodes.map((node) => node.xPosition));
    const maxCenterX = Math.max(...nodes.map((node) => node.xPosition));
    const minCenterY = Math.min(...nodes.map((node) => node.yPosition));

    const minLeft = minCenterX - nodeRadius;
    const maxRight = maxCenterX + nodeRadius;
    const width =
      maxRight -
      minLeft +
      horizontalPadding * 2 +
      (maxCenterX === minCenterX ? 20 : 0);

    return {
      left: minLeft - horizontalPadding,
      top: minCenterY - nodeRadius - labelOffset,
      width: Math.max(width, 160),
      bracketInset: horizontalPadding,
    };
  }, [nodes]);

  if (!position || nodes.length === 0) return null;

  const bracketStart = position.bracketInset;
  const bracketEnd = position.width - position.bracketInset;

  return (
    <motion.div
      initial={{ opacity: 0, y: -15 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.25, duration: 0.5, ease: "easeOut" }}
      className={`pointer-events-none absolute flex flex-col items-center justify-end ${
        isLocked ? "opacity-30" : ""
      }`}
      style={{
        left: position.left,
        top: position.top,
        width: position.width,
        zIndex: 20,
      }}
    >
      {/* Label */}
      <motion.div
        animate={{ opacity: isHighlighted ? 1 : 0.25 }}
        transition={{ duration: 0.3, ease: "easeOut" }}
        className="mb-2 rounded-full border border-slate-700/30 bg-[var(--cosmic-bg-card)]/40 px-4 py-0.5 text-center shadow-sm backdrop-blur-sm"
      >
        <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-cyan-400/80 whitespace-nowrap">
          {sectionName}
        </span>
      </motion.div>

      {/* Bracket - pointing down */}
      <motion.svg
        width={position.width}
        height="16"
        viewBox={`0 0 ${position.width} 16`}
        className="text-slate-500/80"
        animate={{ opacity: isHighlighted ? 1 : 0, scaleX: isHighlighted ? 1 : 0.5 }}
        transition={{ duration: 0.35, ease: "easeOut" }}
      >
        <path
          d={`M ${bracketStart} 14 L ${bracketStart} 4 L ${bracketEnd} 4 L ${bracketEnd} 14`}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </motion.svg>
    </motion.div>
  );
}

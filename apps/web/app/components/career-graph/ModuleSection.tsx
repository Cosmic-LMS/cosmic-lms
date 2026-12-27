"use client";

import { useMemo } from "react";
import { motion } from "framer-motion";
import { useTranslations } from "next-intl";
import { CareerPathNode } from "./types";
import { Lock } from "lucide-react";
import { clusterNodes, createUnionPath } from "./geometry";

interface ModuleSectionProps {
  moduleId: number;
  moduleName: string;
  nodes: CareerPathNode[];
  isLocked: boolean;
  isHighlighted?: boolean;
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
}

export function ModuleSection({
  moduleId,
  moduleName,
  nodes,
  isLocked,
  isHighlighted = false,
  onMouseEnter,
  onMouseLeave,
}: ModuleSectionProps) {
  const t = useTranslations("career");

  const { svgBounds, combinedPath, labelPosition, lockPosition } = useMemo(() => {
    if (nodes.length === 0) return { svgBounds: null, combinedPath: "", labelPosition: null, lockPosition: null };

    const points = nodes.map((node) => ({ x: node.xPosition, y: node.yPosition }));

    const hPadding = 150;
    const vPadding = 120;

    // Cluster nodes by Y-row, then build union outline
    const clusters = clusterNodes(points, 80);
    const combinedPath = createUnionPath(clusters, hPadding, vPadding, 28);

    // SVG bounds from all points with padding
    const xs = points.map((p) => p.x);
    const ys = points.map((p) => p.y);
    const svgPadding = 10;
    const minX = Math.min(...xs) - hPadding - svgPadding;
    const minY = Math.min(...ys) - vPadding - svgPadding;
    const maxX = Math.max(...xs) + hPadding + svgPadding;
    const maxY = Math.max(...ys) + vPadding + svgPadding;

    // Module label: left side, vertically centered on the largest cluster
    const largestCluster = clusters.reduce((a, b) => (a.length >= b.length ? a : b), []);
    const lcXs = largestCluster.map((p) => p.x);
    const lcYs = largestCluster.map((p) => p.y);
    const leftMostX = Math.min(...lcXs) - hPadding;
    const lcCenterY = (Math.min(...lcYs) + Math.max(...lcYs)) / 2;

    // Lock position: top center of all bounds
    const centerX = (minX + maxX) / 2;
    const topMostY = Math.min(...ys) - vPadding;

    return {
      svgBounds: {
        left: minX,
        top: minY,
        width: maxX - minX,
        height: maxY - minY,
      },
      combinedPath,
      labelPosition: {
        left: leftMostX - 90,
        top: lcCenterY - 72,
      },
      lockPosition: {
        left: centerX,
        top: topMostY - 28,
      },
    };
  }, [nodes]);

  if (!svgBounds || nodes.length === 0) return null;

  // Generate unique color based on moduleId
  const hue = (moduleId * 37) % 360;
  const borderColor = isHighlighted ? `hsla(${hue}, 50%, 50%, 0.5)` : `hsla(${hue}, 50%, 50%, 0.25)`;
  const fillColor = isHighlighted ? `hsla(${hue}, 70%, 30%, 0.12)` : `hsla(${hue}, 70%, 30%, 0.03)`;
  const glowColor = `hsla(${hue}, 50%, 50%, 0.15)`;

  return (
    <>
      {/* Background shapes */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.35, ease: "easeOut" }}
        className="absolute"
        style={{
          left: svgBounds.left,
          top: svgBounds.top,
          width: svgBounds.width,
          height: svgBounds.height,
          zIndex: 1,
          pointerEvents: "auto",
        }}
        onMouseEnter={onMouseEnter}
        onMouseLeave={onMouseLeave}
      >
        <svg
          width={svgBounds.width}
          height={svgBounds.height}
          viewBox={`${svgBounds.left} ${svgBounds.top} ${svgBounds.width} ${svgBounds.height}`}
          className={isLocked ? "opacity-60 blur-[1px]" : ""}
          style={{
            filter: isHighlighted ? `drop-shadow(0 0 20px ${glowColor})` : undefined,
          }}
        >
          <path
            d={combinedPath}
            fill={fillColor}
            stroke={borderColor}
            strokeWidth={isHighlighted ? 1.5 : 1}
          />
        </svg>
      </motion.div>

      {/* Module label */}
      {labelPosition && (
        <motion.div
          initial={{ opacity: 0, scale: 0.8, x: -20 }}
          animate={{ opacity: isHighlighted ? 1 : 0, scale: isHighlighted ? 1 : 0.8, x: isHighlighted ? 0 : -20 }}
          transition={{ duration: 0.35, ease: "easeOut" }}
          className="pointer-events-none absolute"
          style={{
            left: labelPosition.left,
            top: labelPosition.top,
            zIndex: 20,
          }}
        >
          <div className="flex h-36 w-36 items-center justify-center rounded-full border border-white/15 bg-[var(--cosmic-bg)]/80 px-4 text-center shadow-2xl backdrop-blur-sm">
            <span
              className="text-[10px] font-semibold uppercase leading-tight tracking-[0.05em] text-slate-100 break-words"
              style={{ wordBreak: "break-word" }}
            >
              {moduleName}
            </span>
          </div>
        </motion.div>
      )}

      {/* Lock indicator for locked modules */}
      {isLocked && isHighlighted && lockPosition && (
        <div
          className="pointer-events-none absolute flex items-center justify-center"
          style={{
            left: lockPosition.left,
            top: lockPosition.top,
            transform: "translateX(-50%)",
            zIndex: 5,
          }}
        >
          <div className="flex items-center gap-1.5 rounded-lg border border-indigo-500/30 bg-[var(--cosmic-bg-card)]/90 px-3 py-1.5 shadow-lg backdrop-blur-sm">
            <Lock className="h-3 w-3 text-indigo-400" />
            <span className="text-xs font-medium text-slate-300">
              {t("notEnrolled")}
            </span>
          </div>
        </div>
      )}
    </>
  );
}

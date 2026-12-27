'use client'

import { useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { useTranslations } from 'next-intl'
import { CareerPathNode, LessonRelationship, CONNECTION_STYLES, ConnectionType } from './types'

interface CareerConnectionsProps {
  nodes: CareerPathNode[]
  relationships: LessonRelationship[]
  isNodeLocked: (node: CareerPathNode) => boolean
  isEditMode?: boolean
  onDeleteConnectionRequest?: (sourceLessonId: number, targetLessonId: number, relationshipType: string, typeLabel: string) => void
}

export function CareerConnections({
  nodes,
  relationships,
  isNodeLocked,
  isEditMode = false,
  onDeleteConnectionRequest,
}: CareerConnectionsProps) {
  const t = useTranslations("career.editor")
  const [hoveredConnection, setHoveredConnection] = useState<string | null>(null)

  // Create a map of lessonId to node for quick lookup
  const lessonToNode = useMemo(() => {
    const map = new Map<number, CareerPathNode>()
    for (const node of nodes) {
      map.set(node.lessonId, node)
    }
    return map
  }, [nodes])

  // Map lessonId to node index (for syncing animation delay with CareerNode)
  const lessonToIndex = useMemo(() => {
    const map = new Map<number, number>()
    nodes.forEach((node, index) => {
      map.set(node.lessonId, index)
    })
    return map
  }, [nodes])

  const getConnectionKey = (rel: LessonRelationship) =>
    `${rel.sourceUnitId}-${rel.targetUnitId}-${rel.relationshipType}`

  // Calculate SVG bounds
  const bounds = useMemo(() => {
    if (nodes.length === 0) return { minX: 0, maxX: 0, minY: 0, maxY: 0, width: 0, height: 0 }

    const nodeRadius = 40
    const padding = 100

    const minX = Math.min(...nodes.map(n => n.xPosition)) - nodeRadius - padding
    const maxX = Math.max(...nodes.map(n => n.xPosition)) + nodeRadius + padding
    const minY = Math.min(...nodes.map(n => n.yPosition)) - nodeRadius - padding
    const maxY = Math.max(...nodes.map(n => n.yPosition)) + nodeRadius + padding

    return {
      minX,
      maxX,
      minY,
      maxY,
      width: maxX - minX,
      height: maxY - minY
    }
  }, [nodes])

  if (nodes.length === 0 || relationships.length === 0) {
    return null
  }

  return (
    <>
    <motion.svg
      className="absolute"
      style={{
        left: bounds.minX,
        top: bounds.minY,
        width: bounds.width,
        height: bounds.height,
      }}
      viewBox={`0 0 ${bounds.width} ${bounds.height}`}
      pointerEvents="none"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.6, delay: 0.2 }}
    >
      <defs>
        <linearGradient
          id="connection-gradient-active"
          x1="0"
          y1="0"
          x2={bounds.width}
          y2="0"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#9d7bff" />
          <stop offset="100%" stopColor="#7dd3fc" />
        </linearGradient>
        <linearGradient
          id="connection-gradient-inactive"
          x1="0"
          y1="0"
          x2={bounds.width}
          y2="0"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#475569" stopOpacity="0.4" />
          <stop offset="100%" stopColor="#334155" stopOpacity="0.3" />
        </linearGradient>
      </defs>

      {relationships.map((relationship) => {
        const sourceNode = lessonToNode.get(relationship.sourceUnitId)
        const targetNode = lessonToNode.get(relationship.targetUnitId)

        if (!sourceNode || !targetNode) return null

        // Hide connections to/from inactive nodes in view mode
        if (!isEditMode && (sourceNode.isActive === false || targetNode.isActive === false)) return null

        const connectionKey = getConnectionKey(relationship)
        const isHovered = hoveredConnection === connectionKey
        const nodeRadius = 41

        // Convert to local SVG coordinates
        const sourceCenterX = sourceNode.xPosition - bounds.minX
        const sourceCenterY = sourceNode.yPosition - bounds.minY
        const targetCenterX = targetNode.xPosition - bounds.minX
        const targetCenterY = targetNode.yPosition - bounds.minY

        // Calculate direction vector
        const deltaX = targetCenterX - sourceCenterX
        const deltaY = targetCenterY - sourceCenterY
        const distance = Math.sqrt(deltaX * deltaX + deltaY * deltaY)

        if (distance === 0) return null

        // Normalize
        const unitX = deltaX / distance
        const unitY = deltaY / distance

        // Calculate connection points on node edges
        const startX = sourceCenterX + unitX * nodeRadius
        const startY = sourceCenterY + unitY * nodeRadius
        const endX = targetCenterX - unitX * nodeRadius
        const endY = targetCenterY - unitY * nodeRadius

        const sourceCompleted = sourceNode.completed
        const targetCompleted = targetNode.completed

        // Check if connection is locked
        const isConnectionLocked = isNodeLocked(sourceNode) || isNodeLocked(targetNode)

        // Use curved path for vertical connections
        const isVerticalConnection = Math.abs(startY - endY) > 20

        // Get style based on relationship type
        const relType = relationship.relationshipType as ConnectionType
        const style = CONNECTION_STYLES[relType] || CONNECTION_STYLES.next
        const isBranch = relType === 'branch'
        const isOptional = relType === 'optional'
        const isMainPath = relType === 'next'

        // Use colors from CONNECTION_STYLES
        // Main path: bright when source is completed (prerequisite done)
        // Branch/Optional: bright when target is completed (you've done that lesson)
        const isCompleted = isMainPath ? sourceCompleted : targetCompleted
        const strokeColor = isCompleted ? style.strokeActive : style.stroke
        const glowFilter = isCompleted
          ? `drop-shadow(0 0 10px ${style.glowColor})`
          : "none"

        // Dash pattern based on connection type:
        // - main path (next): always solid
        // - branch: dashed line
        // - optional: small dashed/dotted line
        let strokeDasharray: string | undefined = undefined
        if (isBranch) {
          strokeDasharray = "20 10"
        } else if (isOptional) {
          strokeDasharray = "8 8"
        }

        const pathProps = {
          stroke: strokeColor,
          strokeWidth: isHovered ? 4 : (sourceCompleted ? 3 : 2.5),
          fill: "none",
          strokeLinecap: "round" as const,
          strokeLinejoin: "round" as const,
          className: `${isConnectionLocked ? "blur-[1px]" : ""} ${isEditMode ? "cursor-pointer" : ""}`,
          style: {
            filter: glowFilter,
            pointerEvents: "none" as React.CSSProperties["pointerEvents"],
          },
        };

        // Sync animation delay with node appearance (start after both nodes visible)
        const sourceIndex = lessonToIndex.get(relationship.sourceUnitId) ?? 0
        const targetIndex = lessonToIndex.get(relationship.targetUnitId) ?? 0
        const laterNodeIndex = Math.max(sourceIndex, targetIndex)
        // Nodes use delay: 0.3 + index * 0.04, duration: 0.5
        // Connection starts after the later node has appeared
        const animationDelay = isEditMode ? 0 : 0.3 + laterNodeIndex * 0.04 + 0.3

        // Calculate path data
        let pathData: string
        if (isVerticalConnection) {
          const midX = (startX + endX) / 2
          const controlPoint1X = startX + (midX - startX) * 0.5
          const controlPoint1Y = startY
          const controlPoint2X = midX + (endX - midX) * 0.5
          const controlPoint2Y = endY
          pathData = `M ${startX} ${startY} C ${controlPoint1X} ${controlPoint1Y}, ${controlPoint2X} ${controlPoint2Y}, ${endX} ${endY}`
        } else {
          pathData = `M ${startX} ${startY} L ${endX} ${endY}`
        }

        return (
          <g key={connectionKey}>
            {/* Invisible wider path for easier hover/click in edit mode */}
            {isEditMode && (
              <path
                d={pathData}
                stroke="transparent"
                strokeWidth={24}
                fill="none"
                style={{ cursor: "pointer", pointerEvents: "stroke" }}
                onMouseDown={(e) => e.stopPropagation()}
                onMouseEnter={() => setHoveredConnection(connectionKey)}
                onMouseLeave={() => setHoveredConnection(null)}
                onClick={(e) => {
                  e.stopPropagation()
                  if (onDeleteConnectionRequest) {
                    const typeLabel = relType === 'next' ? t("main") : relType === 'branch' ? t("branch") : t("optionalType")
                    onDeleteConnectionRequest(
                      relationship.sourceUnitId,
                      relationship.targetUnitId,
                      relationship.relationshipType,
                      typeLabel,
                    )
                  }
                }}
              />
            )}
            {strokeDasharray ? (
              <>
                <defs>
                  <clipPath id={`clip-${connectionKey}`}>
                    <motion.rect
                      x={Math.min(startX, endX) - 5}
                      y={Math.min(startY, endY) - 5}
                      initial={{ width: 0 }}
                      animate={{ width: Math.abs(endX - startX) + 10 + Math.abs(endY - startY) }}
                      height={Math.abs(endY - startY) + 10}
                      transition={{ duration: isEditMode ? 0.15 : 0.5, delay: animationDelay, ease: "easeOut" }}
                    />
                  </clipPath>
                </defs>
                <motion.path
                  d={pathData}
                  {...pathProps}
                  strokeDasharray={strokeDasharray}
                  clipPath={`url(#clip-${connectionKey})`}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: isConnectionLocked ? 0.3 : isHovered ? 1 : 0.8 }}
                  transition={{ duration: isEditMode ? 0.1 : 0.3, delay: animationDelay }}
                />
              </>
            ) : (
              <motion.path
                d={pathData}
                {...pathProps}
                initial={{ pathLength: 0, opacity: 0 }}
                animate={{
                  pathLength: 1,
                  opacity: isConnectionLocked ? 0.3 : isHovered ? 1 : 0.8,
                }}
                transition={{
                  pathLength: { duration: isEditMode ? 0.15 : 0.6, delay: animationDelay, ease: "easeOut" },
                  opacity: { duration: isEditMode ? 0.1 : 0.3, delay: animationDelay },
                }}
              />
            )}
            {/* Connection type label + trash icon on hover in edit mode */}
            {isEditMode && isHovered && (() => {
              const midX = (startX + endX) / 2
              const midY = (startY + endY) / 2
              const label = relType === 'next' ? t("main") : relType === 'branch' ? t("branch") : t("optionalType")
              return (
                <g style={{ pointerEvents: "none" }}>
                  <rect
                    x={midX - 40}
                    y={midY - 12}
                    width={80}
                    height={24}
                    rx={6}
                    fill="rgba(15, 23, 42, 0.95)"
                    stroke={strokeColor}
                    strokeWidth={1}
                  />
                  {/* Trash icon */}
                  <g transform={`translate(${midX - 32}, ${midY - 7})`}>
                    <path
                      d="M3 1.5h8M4.5 1.5V1a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v.5M1.5 3h11M3 3v8.5a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1V3"
                      stroke="#f87171"
                      strokeWidth={1.2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      fill="none"
                      transform="scale(0.85)"
                    />
                  </g>
                  {/* Label text */}
                  <text
                    x={midX + 4}
                    y={midY + 4}
                    textAnchor="middle"
                    fill="white"
                    fontSize={10}
                    fontWeight={500}
                  >
                    {label}
                  </text>
                </g>
              )
            })()}
          </g>
        )
      })}
    </motion.svg>
    </>
  )
}

"use client";

import { useRef, useCallback, useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { CareerGraphData, TransformState, CareerPathNode, EditorState } from "./types";
import { RelationshipType } from "@/app/api/career-graph";
import { CareerNode } from "./CareerNode";
import { CareerConnections } from "./CareerConnections";
import { ModuleSection } from "./ModuleSection";
import { SectionLabel } from "./SectionLabel";
import { ConnectionTypeSelector } from "./editor/ConnectionTypeSelector";

interface CareerGraphCanvasProps {
  data: CareerGraphData;
  transform: TransformState;
  setTransform: React.Dispatch<React.SetStateAction<TransformState>>;
  isEditMode?: boolean;
  editorState?: EditorState;
  onStartConnection?: (lessonId: number) => void;
  onCompleteConnection?: (targetLessonId: number, connectionType: RelationshipType) => Promise<boolean>;
  onCancelConnection?: () => void;
  onSelectNode?: (nodeId: number | null) => void;
  onMoveNode?: (nodeId: number, x: number, y: number) => Promise<boolean>;
  onDeleteConnectionRequest?: (sourceLessonId: number, targetLessonId: number, relationshipType: string, typeLabel: string) => void;
  onContextMenu?: (screenX: number, screenY: number, canvasX: number, canvasY: number) => void;
  onDeleteNode?: (nodeId: number) => void;
  onDraggingChange?: (isDragging: boolean) => void;
}

export function CareerGraphCanvas({
  data,
  transform,
  setTransform,
  isEditMode = false,
  editorState,
  onStartConnection,
  onCompleteConnection,
  onCancelConnection,
  onSelectNode,
  onMoveNode,
  onDeleteConnectionRequest,
  onContextMenu,
  onDeleteNode,
  onDraggingChange,
}: CareerGraphCanvasProps) {
  const router = useRouter();
  const canvasRef = useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const hasDraggedRef = useRef(false);
  const [hoveredNode, setHoveredNode] = useState<number | null>(null);
  const [hoveredModuleIdDirect, setHoveredModuleIdDirect] = useState<number | null>(null);

  // Edit mode state
  const [draggingNodeId, setDraggingNodeId] = useState<number | null>(null);
  const [nodeDragStart, setNodeDragStart] = useState({ x: 0, y: 0, nodeX: 0, nodeY: 0 });
  const [localNodePositions, setLocalNodePositions] = useState<Record<number, { x: number; y: number }>>({});
  const [showConnectionTypeSelector, setShowConnectionTypeSelector] = useState(false);
  const [connectionTargetLessonId, setConnectionTargetLessonId] = useState<number | null>(null);
  const [selectorPosition, setSelectorPosition] = useState({ x: 0, y: 0 });
  const [mousePosition, setMousePosition] = useState({ x: 0, y: 0 });

  // Notify parent when dragging state changes
  useEffect(() => {
    onDraggingChange?.(isDragging);
  }, [isDragging, onDraggingChange]);

  // Find the first incomplete node index (current lesson) - only from enrolled courses
  const currentLessonIndex = data.nodes.findIndex((node) => {
    if (node.completed) return false;
    // Check if this node's module is enrolled (default to enrolled if undefined)
    const moduleProgress = data.moduleProgress.find(m => m.id === node.moduleId);
    return moduleProgress?.isEnrolled !== false;
  });

  // Handle wheel zoom
  const handleWheel = useCallback(
    (e: React.WheelEvent) => {
      e.preventDefault();
      const delta = e.deltaY > 0 ? 0.9 : 1.1;
      const newScale = Math.min(Math.max(transform.scale * delta, 0.2), 2.5);

      // Zoom towards mouse position
      const rect = canvasRef.current?.getBoundingClientRect();
      if (rect) {
        const mouseX = e.clientX - rect.left;
        const mouseY = e.clientY - rect.top;

        const scaleChange = newScale / transform.scale;
        const newX = mouseX - (mouseX - transform.x) * scaleChange;
        const newY = mouseY - (mouseY - transform.y) * scaleChange;

        setTransform({ scale: newScale, x: newX, y: newY });
      }
    },
    [transform, setTransform],
  );

  // Handle drag start (canvas panning)
  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      if (e.button !== 0) return; // Only left click
      // Don't start canvas drag if we're dragging a node
      if (draggingNodeId) return;
      setIsDragging(true);
      hasDraggedRef.current = false;
      setDragStart({ x: e.clientX - transform.x, y: e.clientY - transform.y });
    },
    [transform, draggingNodeId],
  );

  // Handle drag move
  const handleMouseMove = useCallback(
    (e: React.MouseEvent) => {
      // Track mouse position for connection line
      if (editorState?.isCreatingConnection) {
        const rect = canvasRef.current?.getBoundingClientRect();
        if (rect) {
          const canvasX = (e.clientX - rect.left - transform.x) / transform.scale;
          const canvasY = (e.clientY - rect.top - transform.y) / transform.scale;
          setMousePosition({ x: canvasX, y: canvasY });
        }
      }

      // Handle node dragging in edit mode
      if (draggingNodeId && isEditMode) {
        const deltaX = (e.clientX - nodeDragStart.x) / transform.scale;
        const deltaY = (e.clientY - nodeDragStart.y) / transform.scale;
        const newX = Math.round(nodeDragStart.nodeX + deltaX);
        const newY = Math.round(nodeDragStart.nodeY + deltaY);

        setLocalNodePositions((prev) => ({
          ...prev,
          [draggingNodeId]: { x: newX, y: newY },
        }));
        return;
      }

      // Handle canvas panning
      if (!isDragging) return;
      hasDraggedRef.current = true;
      setTransform((prev) => ({
        ...prev,
        x: e.clientX - dragStart.x,
        y: e.clientY - dragStart.y,
      }));
    },
    [isDragging, dragStart, setTransform, draggingNodeId, isEditMode, nodeDragStart, transform.scale, editorState?.isCreatingConnection, transform.x, transform.y],
  );

  // Handle drag end
  const handleMouseUp = useCallback(async () => {
    // Save node position if we were dragging a node
    if (draggingNodeId && isEditMode && onMoveNode) {
      const position = localNodePositions[draggingNodeId];
      if (position) {
        await onMoveNode(draggingNodeId, position.x, position.y);
      }
    }
    setDraggingNodeId(null);
    setIsDragging(false);
  }, [draggingNodeId, isEditMode, onMoveNode, localNodePositions]);

  // Handle node drag start
  const handleNodeDragStart = useCallback(
    (nodeId: number, e: React.MouseEvent) => {
      if (!isEditMode) return;
      e.stopPropagation();
      const node = data.nodes.find((n) => n.id === nodeId);
      if (!node) return;

      setDraggingNodeId(nodeId);
      setNodeDragStart({
        x: e.clientX,
        y: e.clientY,
        nodeX: localNodePositions[nodeId]?.x ?? node.xPosition,
        nodeY: localNodePositions[nodeId]?.y ?? node.yPosition,
      });
      onSelectNode?.(nodeId);
    },
    [isEditMode, data.nodes, localNodePositions, onSelectNode],
  );

  // Handle connection creation click
  const handleNodeConnectionClick = useCallback(
    (lessonId: number, e: React.MouseEvent) => {
      if (!isEditMode) return;
      e.stopPropagation();

      if (editorState?.isCreatingConnection && editorState.connectionSource) {
        // Completing a connection - show type selector
        if (editorState.connectionSource !== lessonId) {
          setConnectionTargetLessonId(lessonId);
          setSelectorPosition({ x: e.clientX, y: e.clientY });
          setShowConnectionTypeSelector(true);
        }
      } else {
        // Starting a connection
        onStartConnection?.(lessonId);
      }
    },
    [isEditMode, editorState, onStartConnection],
  );

  // Handle connection type selection
  const handleConnectionTypeSelect = useCallback(
    async (type: RelationshipType) => {
      if (connectionTargetLessonId && onCompleteConnection) {
        await onCompleteConnection(connectionTargetLessonId, type);
      }
      setShowConnectionTypeSelector(false);
      setConnectionTargetLessonId(null);
    },
    [connectionTargetLessonId, onCompleteConnection],
  );

  const handleConnectionTypeCancel = useCallback(() => {
    setShowConnectionTypeSelector(false);
    setConnectionTargetLessonId(null);
    onCancelConnection?.();
  }, [onCancelConnection]);

  // Handle node click - navigate to lesson (only in view mode)
  const handleNodeClick = useCallback((lessonId: number) => {
    if (isEditMode) return;
    // Don't navigate if we were dragging the canvas
    if (hasDraggedRef.current) return;
    router.push(`/lesson/${lessonId}`);
  }, [isEditMode, router]);

  // Handle right-click context menu
  const handleContextMenu = useCallback(
    (e: React.MouseEvent) => {
      if (!isEditMode || !onContextMenu) return;
      e.preventDefault();

      // Calculate canvas position from screen position
      const rect = canvasRef.current?.getBoundingClientRect();
      if (rect) {
        const canvasX = (e.clientX - rect.left - transform.x) / transform.scale;
        const canvasY = (e.clientY - rect.top - transform.y) / transform.scale;
        onContextMenu(e.clientX, e.clientY, canvasX, canvasY);
      }
    },
    [isEditMode, onContextMenu, transform],
  );

  // Check if a node is locked (based on module enrollment status)
  const isNodeLocked = useCallback((node: CareerPathNode) => {
    // Find the module (course) for this node and check enrollment
    // Default to unlocked if isEnrolled is undefined (backwards compatibility)
    const moduleProgress = data.moduleProgress.find(m => m.id === node.moduleId);
    return moduleProgress?.isEnrolled === false;
  }, [data.moduleProgress]);

  // Get effective node position (local if dragging, otherwise from data)
  const getNodePosition = useCallback(
    (node: CareerPathNode) => {
      const local = localNodePositions[node.id];
      if (local) {
        return { x: local.x, y: local.y };
      }
      return { x: node.xPosition, y: node.yPosition };
    },
    [localNodePositions],
  );

  // Create nodes with effective positions for rendering (always include all nodes)
  const nodesWithPositions = data.nodes.map((node) => {
    const pos = getNodePosition(node);
    return {
      ...node,
      xPosition: pos.x,
      yPosition: pos.y,
    };
  });

  // Visible nodes for grouping (exclude hidden inactive nodes in view mode)
  const visibleNodes = isEditMode
    ? nodesWithPositions
    : nodesWithPositions.filter((node) => node.isActive !== false);

  // Group visible nodes by module and section for visual grouping
  const nodesByModule: Record<number, CareerPathNode[]> = {};
  const nodesBySection: Record<number, CareerPathNode[]> = {};

  for (const node of visibleNodes) {
    if (!nodesByModule[node.moduleId]) {
      nodesByModule[node.moduleId] = [];
    }
    nodesByModule[node.moduleId]?.push(node);

    if (!nodesBySection[node.sectionId]) {
      nodesBySection[node.sectionId] = [];
    }
    nodesBySection[node.sectionId]?.push(node);
  }

  // Get module names from moduleProgress
  const moduleNames: Record<number, string> = {};
  for (const mod of data.moduleProgress) {
    moduleNames[mod.id] = mod.name;
  }

  // Derive highlighted module/section from hovered node or direct module hover
  const hoveredNodeData = hoveredNode ? data.nodes.find(n => n.id === hoveredNode) : null;
  const hoveredSectionId = hoveredNodeData?.sectionId ?? null;
  const hoveredModuleId = hoveredNodeData?.moduleId ?? hoveredModuleIdDirect;

  return (
    <>
      <div
        ref={canvasRef}
        className={`absolute inset-0 select-none ${
          isEditMode && draggingNodeId
            ? "cursor-grabbing"
            : isEditMode
            ? "cursor-default"
            : "cursor-grab active:cursor-grabbing"
        }`}
        onWheel={handleWheel}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onContextMenu={handleContextMenu}
      >
        <motion.div
          className="absolute origin-top-left"
          style={{
            transform: `translate(${transform.x}px, ${transform.y}px) scale(${transform.scale})`,
          }}
        >
          {/* Connections - z-index 200 in edit mode so click paths are above nodes.
              pointerEvents: "none" on wrapper; child hit-area paths re-enable via pointerEvents: "stroke" */}
          <div style={{ position: "relative", zIndex: isEditMode ? 200 : 2, pointerEvents: "none" }}>
            <CareerConnections
              nodes={nodesWithPositions}
              relationships={data.relationships}
              isNodeLocked={isNodeLocked}
              isEditMode={isEditMode}
              onDeleteConnectionRequest={onDeleteConnectionRequest}
            />
          </div>

          {/* Connection preview line (when creating connection) */}
          {editorState?.isCreatingConnection && editorState.connectionSource && (
            <svg
              className="pointer-events-none absolute"
              style={{
                left: 0,
                top: 0,
                width: "100%",
                height: "100%",
                overflow: "visible",
                zIndex: 3,
              }}
            >
              {(() => {
                const sourceNode = nodesWithPositions.find(
                  (n) => n.lessonId === editorState.connectionSource
                );
                if (!sourceNode) return null;

                // If type selector is open, snap to target node
                const targetNode = connectionTargetLessonId
                  ? nodesWithPositions.find((n) => n.lessonId === connectionTargetLessonId)
                  : null;

                const endX = targetNode ? targetNode.xPosition : mousePosition.x;
                const endY = targetNode ? targetNode.yPosition : mousePosition.y;

                return (
                  <line
                    x1={sourceNode.xPosition}
                    y1={sourceNode.yPosition}
                    x2={endX}
                    y2={endY}
                    stroke="url(#preview-gradient)"
                    strokeWidth={3}
                    strokeDasharray="8 4"
                    strokeLinecap="round"
                    opacity={targetNode ? 0.9 : 0.7}
                  />
                );
              })()}
              <defs>
                <linearGradient id="preview-gradient" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#22d3ee" />
                  <stop offset="100%" stopColor="#a78bfa" />
                </linearGradient>
              </defs>
            </svg>
          )}

          {/* Module sections (background boxes) (z-index: 1) */}
          {Object.entries(nodesByModule).map(([moduleIdStr, moduleNodes]) => {
            const moduleId = parseInt(moduleIdStr);
            const moduleProgress = data.moduleProgress.find(m => m.id === moduleId);
            const isModuleLocked = moduleProgress?.isEnrolled === false;
            return (
              <ModuleSection
                key={`module-${moduleId}`}
                moduleId={moduleId}
                moduleName={moduleNames[moduleId] || `Module ${moduleId}`}
                nodes={moduleNodes}
                isLocked={isModuleLocked}
                isHighlighted={isEditMode || hoveredModuleId === moduleId}
                onMouseEnter={() => setHoveredModuleIdDirect(moduleId)}
                onMouseLeave={() => setHoveredModuleIdDirect(null)}
              />
            );
          })}

          {/* Section labels (z-index: 20) */}
          {Object.entries(nodesBySection).map(([sectionIdStr, sectionNodes]) => {
            const sectionId = parseInt(sectionIdStr);
            const sectionName =
              data.sectionTitles[sectionId] || `Section ${sectionId}`;
            // Get moduleId from any node in this section (they all belong to the same module)
            const moduleId = sectionNodes[0]?.moduleId;
            const moduleProgress = moduleId ? data.moduleProgress.find(m => m.id === moduleId) : null;
            const isSectionLocked = moduleProgress?.isEnrolled === false;
            return (
              <SectionLabel
                key={`section-${sectionId}`}
                sectionId={sectionId}
                sectionName={sectionName}
                nodes={sectionNodes}
                isLocked={isSectionLocked}
                isHighlighted={isEditMode || hoveredSectionId === sectionId || hoveredModuleId === moduleId}
              />
            );
          })}

          {/* Nodes (z-index: 10) */}
          {nodesWithPositions.map((node, index) => (
            <CareerNode
              key={node.id}
              node={node}
              index={index}
              isCurrentLesson={index === currentLessonIndex}
              isHovered={hoveredNode === node.id}
              lessonTitle={data.lessonTitles[node.lessonId] || node.lessonTitle}
              onHover={setHoveredNode}
              onClick={handleNodeClick}
              isLocked={isNodeLocked(node)}
              isInactive={node.isActive === false}
              isHidden={!isEditMode && node.isActive === false}
              isEditMode={isEditMode}
              isSelected={editorState?.selectedNodeId === node.id}
              isDragging={draggingNodeId === node.id}
              isCreatingConnection={editorState?.isCreatingConnection}
              isConnectionSource={editorState?.connectionSource === node.lessonId}
              onDragStart={handleNodeDragStart}
              onConnectionClick={handleNodeConnectionClick}
              onDelete={onDeleteNode}
            />
          ))}
        </motion.div>
      </div>

      {/* Connection type selector popup */}
      <AnimatePresence>
        {showConnectionTypeSelector && (
          <ConnectionTypeSelector
            position={selectorPosition}
            onSelect={handleConnectionTypeSelect}
            onCancel={handleConnectionTypeCancel}
          />
        )}
      </AnimatePresence>
    </>
  );
}

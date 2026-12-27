"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { CareerGraphProps, CareerGraphData, TransformState, LessonRelationship, CareerPathNode } from "./types";
import { getCareerGraphData, clearCareerPath, recalculatePositions, generateCareerPath } from "@/app/api/career-graph";
import { CareerGraphCanvas } from "./CareerGraphCanvas";
import { CareerGraphHeader } from "./CareerGraphHeader";
import { ModuleProgressPanel } from "./ModuleProgressPanel";
import { EmptyState } from "./EmptyState";
import { EditorToolbar, CourseRelationshipEditor, ContextMenu, ConfirmDialog, ExitConfirmDialog, LessonToAdd, CreateLessonRequest } from "./editor";
import { useEditorState } from "./editor/useEditorState";
import { LessonForm } from "@/app/components/editor/forms/LessonForm";
import { createLesson } from "@/app/api/editor";
import { Loader2, Save, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useAuth } from "@/app/hooks/useAuth";
import { Lesson } from "@/app/types";

export function CareerGraph({ professionId, professions, onProfessionChange, readOnly = false }: CareerGraphProps) {
  const t = useTranslations("career");
  const { userDetails } = useAuth();
  const isAdmin = !readOnly && userDetails?.roles.includes("admin");
  const isTeacher = !readOnly && userDetails?.roles.includes("teacher");
  const canEdit = isAdmin || isTeacher;

  const [data, setData] = useState<CareerGraphData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isClearing, setIsClearing] = useState(false);
  const [isRecalculating, setIsRecalculating] = useState(false);
  const [isRebuilding, setIsRebuilding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [transform, setTransform] = useState<TransformState>({
    scale: 1,
    x: 0,
    y: 0,
  });
  const [showCourseEditor, setShowCourseEditor] = useState(false);
  const [contextMenu, setContextMenu] = useState<{ screenX: number; screenY: number; canvasX: number; canvasY: number } | null>(null);
  const [isCanvasDragging, setIsCanvasDragging] = useState(false);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [nodeToDelete, setNodeToDelete] = useState<{ id: number; title: string } | null>(null);
  const [connectionToDelete, setConnectionToDelete] = useState<{
    sourceLessonId: number; targetLessonId: number; relationshipType: string; typeLabel: string;
  } | null>(null);
  const [createLessonContext, setCreateLessonContext] = useState<CreateLessonRequest | null>(null);
  const [lessonForm, setLessonForm] = useState<Omit<Lesson, 'id'> | null>(null);
  const [isCreatingLesson, setIsCreatingLesson] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // Local data update callbacks
  const handleRelationshipAdd = useCallback((relationship: LessonRelationship) => {
    setData((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        relationships: [...prev.relationships, relationship],
      };
    });
  }, []);

  const handleRelationshipRemove = useCallback(
    (sourceLessonId: number, targetLessonId: number, relationshipType: string) => {
      setData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          relationships: prev.relationships.filter(
            (r) =>
              !(
                r.sourceUnitId === sourceLessonId &&
                r.targetUnitId === targetLessonId &&
                r.relationshipType === relationshipType
              )
          ),
        };
      });
    },
    []
  );

  const handleNodeAdd = useCallback((node: CareerPathNode) => {
    setData((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        nodes: [...prev.nodes, node],
        lessonTitles: {
          ...prev.lessonTitles,
          [node.lessonId]: node.lessonTitle,
        },
      };
    });
  }, []);

  const handleNodeRemove = useCallback((nodeId: number) => {
    setData((prev) => {
      if (!prev) return prev;
      const nodeToRemove = prev.nodes.find((n) => n.id === nodeId);
      if (!nodeToRemove) return prev;

      return {
        ...prev,
        nodes: prev.nodes.filter((n) => n.id !== nodeId),
        // Also remove relationships involving this node's lesson
        relationships: prev.relationships.filter(
          (r) =>
            r.sourceUnitId !== nodeToRemove.lessonId &&
            r.targetUnitId !== nodeToRemove.lessonId
        ),
      };
    });
  }, []);

  const loadData = useCallback(async () => {
    try {
      setIsLoading(true);
      setError(null);
      const graphData = await getCareerGraphData(professionId);
      if (graphData) {
        setData(graphData);
        // Center the graph on the next incomplete lesson
        if (graphData.nodes.length > 0 && containerRef.current) {
          const container = containerRef.current;
          const bounds = container.getBoundingClientRect();

          // Find the first incomplete node (next lesson to do)
          const nextLesson = graphData.nodes.find((n) => !n.completed);
          // Fallback to last node if all completed, or first node
          const focusNode = nextLesson || graphData.nodes[graphData.nodes.length - 1] || graphData.nodes[0];

          if (focusNode) {
            setTransform({
              scale: 0.8,
              x: bounds.width / 2 - focusNode.xPosition * 0.8,
              y: bounds.height / 2 - focusNode.yPosition * 0.8,
            });
          }
        }
      } else {
        setError("Failed to load career graph data");
      }
    } catch (err) {
      setError("An error occurred while loading the career graph");
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  }, [professionId]);

  // Editor state
  const editor = useEditorState({
    professionId,
    onRelationshipAdd: handleRelationshipAdd,
    onRelationshipRemove: handleRelationshipRemove,
    onNodeAdd: handleNodeAdd,
    onNodeRemove: handleNodeRemove,
    onReloadData: loadData,
  });

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Handle exit from edit mode with unsaved changes check
  const handleToggleEditMode = useCallback(() => {
    if (editor.state.isEditMode && editor.state.pendingChanges) {
      // Show confirmation dialog when exiting with unsaved changes
      setShowExitConfirm(true);
    } else {
      editor.toggleEditMode();
    }
  }, [editor]);

  const handleSaveAndExit = useCallback(async () => {
    const result = await editor.saveChanges();
    if (result.success) {
      setShowExitConfirm(false);
      editor.toggleEditMode();
    } else {
      setSaveError(result.errors.join(", "));
      setTimeout(() => setSaveError(null), 5000);
    }
  }, [editor]);

  const handleExitWithoutSaving = useCallback(async () => {
    setShowExitConfirm(false);
    await editor.discardChanges();
    editor.toggleEditMode();
  }, [editor]);

  // Handle node deletion with confirmation
  const handleDeleteNodeRequest = useCallback((nodeId: number) => {
    if (!data) return;
    const node = data.nodes.find(n => n.id === nodeId);
    if (node) {
      const title = data.lessonTitles[node.lessonId] || node.lessonTitle;
      setNodeToDelete({ id: nodeId, title });
    }
  }, [data]);

  const handleConfirmDeleteNode = useCallback(() => {
    if (nodeToDelete) {
      editor.removeNode(nodeToDelete.id);
      setNodeToDelete(null);
    }
  }, [nodeToDelete, editor]);

  const handleDeleteConnectionRequest = useCallback((
    sourceLessonId: number, targetLessonId: number, relationshipType: string, typeLabel: string
  ) => {
    setConnectionToDelete({ sourceLessonId, targetLessonId, relationshipType, typeLabel });
  }, []);

  const handleConfirmDeleteConnection = useCallback(() => {
    if (connectionToDelete) {
      editor.removeConnection(
        connectionToDelete.sourceLessonId,
        connectionToDelete.targetLessonId,
        connectionToDelete.relationshipType,
      );
      setConnectionToDelete(null);
    }
  }, [connectionToDelete, editor]);

  const handleClearPath = useCallback(() => {
    setShowClearConfirm(true);
  }, []);

  const handleConfirmClearPath = useCallback(async () => {
    setShowClearConfirm(false);
    try {
      setIsClearing(true);
      const result = await clearCareerPath(professionId);
      if (result) {
        setData(null);
        loadData();
      }
    } catch (err) {
      console.error("Error clearing career path:", err);
    } finally {
      setIsClearing(false);
    }
  }, [professionId, loadData]);

  const handleRecalculateLayout = useCallback(async () => {
    // Save pending changes first to avoid losing them
    if (editor.hasPendingChanges()) {
      const saveResult = await editor.saveChanges();
      if (!saveResult.success) {
        setSaveError(saveResult.errors.join(", "));
        setTimeout(() => setSaveError(null), 5000);
        return;
      }
    }
    try {
      setIsRecalculating(true);
      const result = await recalculatePositions(professionId);
      if (result) {
        await loadData();
      }
    } catch (err) {
      console.error("Error recalculating layout:", err);
    } finally {
      setIsRecalculating(false);
    }
  }, [professionId, loadData, editor]);

  const handleRebuild = useCallback(async () => {
    // Save pending changes first to avoid losing them
    if (editor.hasPendingChanges()) {
      const saveResult = await editor.saveChanges();
      if (!saveResult.success) {
        setSaveError(saveResult.errors.join(", "));
        setTimeout(() => setSaveError(null), 5000);
        return;
      }
    }
    try {
      setIsRebuilding(true);
      const result = await generateCareerPath(professionId);
      if (result) {
        await loadData();
      }
    } catch (err) {
      console.error("Error rebuilding career path:", err);
    } finally {
      setIsRebuilding(false);
    }
  }, [professionId, loadData, editor]);

  const handleZoomIn = useCallback(() => {
    setTransform((prev) => ({
      ...prev,
      scale: Math.min(prev.scale * 1.2, 2),
    }));
  }, []);

  const handleZoomOut = useCallback(() => {
    setTransform((prev) => ({
      ...prev,
      scale: Math.max(prev.scale / 1.2, 0.3),
    }));
  }, []);

  const handleReset = useCallback(() => {
    if (data && data.nodes.length > 0 && containerRef.current) {
      const container = containerRef.current;
      const bounds = container.getBoundingClientRect();

      // Focus on the next incomplete lesson
      const nextLesson = data.nodes.find((n) => !n.completed);
      const focusNode = nextLesson || data.nodes[data.nodes.length - 1] || data.nodes[0];

      if (focusNode) {
        setTransform({
          scale: 0.8,
          x: bounds.width / 2 - focusNode.xPosition * 0.8,
          y: bounds.height / 2 - focusNode.yPosition * 0.8,
        });
      }
    } else {
      setTransform({ scale: 1, x: 0, y: 0 });
    }
  }, [data]);

  const getCanvasCenter = useCallback((): { x: number; y: number } => {
    if (contextMenu) {
      return { x: contextMenu.canvasX, y: contextMenu.canvasY };
    }
    if (containerRef.current) {
      const bounds = containerRef.current.getBoundingClientRect();
      return {
        x: (bounds.width / 2 - transform.x) / transform.scale,
        y: (bounds.height / 2 - transform.y) / transform.scale,
      };
    }
    return { x: 0, y: 0 };
  }, [contextMenu, transform]);

  const handleOpenCreateLesson = useCallback((request: CreateLessonRequest) => {
    // Set position to end of section (count existing lessons in this section)
    const lessonsInSection = data?.nodes.filter(n => n.sectionId === request.sectionId).length ?? 0;
    setLessonForm({
      sectionId: request.sectionId,
      title: '',
      type: 'lesson',
      videoUrl: '',
      durationSec: 0,
      position: lessonsInSection + 1,
      isActive: true,
    });
    setCreateLessonContext(request);
  }, [data]);

  const handleCreateLessonSubmit = useCallback(async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!createLessonContext || !lessonForm) return;

    setIsCreatingLesson(true);
    try {
      const newLesson = await createLesson(lessonForm, { skipRebuild: true });

      const { x: canvasX, y: canvasY } = getCanvasCenter();

      await editor.addLesson(newLesson.id, Math.round(canvasX), Math.round(canvasY), {
        title: newLesson.title,
        moduleId: createLessonContext.courseId,
        sectionId: createLessonContext.sectionId,
      });

      setCreateLessonContext(null);
      setContextMenu(null);
    } catch (err) {
      console.error('Failed to create lesson:', err);
    } finally {
      setIsCreatingLesson(false);
    }
  }, [createLessonContext, lessonForm, getCanvasCenter, editor]);

  if (isLoading || isClearing) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[var(--cosmic-bg)]/70">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="h-8 w-8 animate-spin text-indigo-400" />
          <p className="text-sm text-slate-400">{isClearing ? t("clearPath") : t("loading")}</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[var(--cosmic-bg)]/70">
        <div className="rounded-2xl border border-red-400/30 bg-red-500/10 px-6 py-4 text-center">
          <p className="text-red-300">{error}</p>
          <button
            onClick={loadData}
            className="mt-3 rounded-lg bg-red-500/20 px-4 py-2 text-sm text-red-200 transition-colors hover:bg-red-500/30"
          >
            {t("tryAgain")}
          </button>
        </div>
      </div>
    );
  }

  if (!data || data.nodes.length === 0) {
    return <EmptyState professionId={professionId} onGenerate={loadData} canEdit={canEdit} />;
  }

  const handleAddLessonAtPosition = async (lesson: LessonToAdd) => {
    const { x: canvasX, y: canvasY } = getCanvasCenter();

    await editor.addLesson(lesson.lessonId, Math.round(canvasX), Math.round(canvasY), {
      title: lesson.title,
      moduleId: lesson.moduleId,
      sectionId: lesson.sectionId,
    });
    setContextMenu(null);
  };

  const handleContextMenu = (screenX: number, screenY: number, canvasX: number, canvasY: number) => {
    setContextMenu({ screenX, screenY, canvasX, canvasY });
  };

  const handleSaveChanges = async () => {
    setSaveError(null);
    const result = await editor.saveChanges();
    if (!result.success && result.errors.length > 0) {
      setSaveError(result.errors.join(", "));
      // Auto-hide error after 5 seconds
      setTimeout(() => setSaveError(null), 5000);
    }
  };

  return (
    <motion.div
      ref={containerRef}
      className="relative h-full w-full overflow-hidden"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.5, ease: "easeOut" }}
    >
      {/* Subtle grid pattern */}
      <div
        className="pointer-events-none absolute inset-0 opacity-30"
        aria-hidden
        style={{
          backgroundImage:
            "linear-gradient(0deg, rgba(148, 163, 184, 0.03) 1px, transparent 1px), linear-gradient(90deg, rgba(148, 163, 184, 0.03) 1px, transparent 1px)",
          backgroundSize: "160px 160px",
        }}
      />

      {/* Header with slide-down animation */}
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.15, ease: "easeOut" }}
      >
        <CareerGraphHeader
          professionId={professionId}
          professionName={data.professionName}
          professions={professions}
          onProfessionChange={onProfessionChange}
          nodesCount={data.nodes.length}
          onZoomIn={handleZoomIn}
          onZoomOut={handleZoomOut}
          onReset={handleReset}
          scale={transform.scale}
          isAdmin={isAdmin}
          onClear={handleClearPath}
          isEditMode={editor.state.isEditMode}
          onToggleEditMode={handleToggleEditMode}
          canEdit={canEdit}
          isDragging={isCanvasDragging}
        />
      </motion.div>

      {/* Editor Toolbar */}
      <AnimatePresence>
        {editor.state.isEditMode && (
          <EditorToolbar
            isCreatingConnection={editor.state.isCreatingConnection}
            connectionSource={editor.state.connectionSource}
            onCancelConnection={editor.cancelConnection}
            lessonTitles={data.lessonTitles}
            onOpenCourseEditor={() => setShowCourseEditor(true)}
            onRecalculateLayout={handleRecalculateLayout}
            isRecalculating={isRecalculating}
            isDragging={isCanvasDragging}
            missingLessonsCount={data.missingLessonsCount ?? 0}
            onRebuild={handleRebuild}
            isRebuilding={isRebuilding}
          />
        )}
      </AnimatePresence>

      {/* Main canvas with scale-up animation */}
      <motion.div
        className="absolute inset-0"
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.6, delay: 0.25, ease: [0.25, 0.46, 0.45, 0.94] }}
      >
        <CareerGraphCanvas
          data={data}
          transform={transform}
          setTransform={setTransform}
          isEditMode={editor.state.isEditMode}
          editorState={editor.state}
          onStartConnection={editor.startConnection}
          onCompleteConnection={editor.completeConnection}
          onCancelConnection={editor.cancelConnection}
          onSelectNode={editor.selectNode}
          onMoveNode={editor.moveNode}
          onDeleteConnectionRequest={handleDeleteConnectionRequest}
          onContextMenu={handleContextMenu}
          onDeleteNode={handleDeleteNodeRequest}
          onDraggingChange={setIsCanvasDragging}
        />
      </motion.div>

      {/* Module progress panel with slide-in animation */}
      {data.moduleProgress.length > 0 && !editor.state.isEditMode && (
        <motion.div
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.5, delay: 0.4, ease: "easeOut" }}
        >
          <ModuleProgressPanel modules={data.moduleProgress} isDragging={isCanvasDragging} />
        </motion.div>
      )}

      {/* Info message / Save button */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.7, duration: 0.4 }}
        className="absolute bottom-4 left-1/2 z-10 -translate-x-1/2"
        style={{ pointerEvents: isCanvasDragging ? 'none' : 'auto' }}
      >
        {editor.state.isEditMode ? (
          <div className="flex flex-col items-center gap-3">
            {/* Save error message */}
            <AnimatePresence>
              {saveError && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 10 }}
                  className="rounded-xl border border-red-400/30 bg-red-500/20 px-4 py-2 text-sm text-red-300 backdrop-blur-xl"
                >
                  {saveError}
                </motion.div>
              )}
            </AnimatePresence>
            {/* Save and Discard buttons */}
            <AnimatePresence>
              {editor.state.pendingChanges && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  className="flex items-center gap-2"
                >
                  <button
                    onClick={editor.discardChanges}
                    disabled={editor.isSaving}
                    className="flex items-center gap-2 rounded-2xl border border-slate-500/50 bg-slate-700 px-6 py-3 text-white shadow-lg transition-all hover:bg-slate-600 disabled:opacity-50"
                  >
                    <X className="h-5 w-5" />
                    <span className="text-sm font-medium">{t("editor.discardChanges")}</span>
                  </button>
                  <button
                    onClick={handleSaveChanges}
                    disabled={editor.isSaving}
                    className="flex items-center gap-3 rounded-2xl border border-indigo-500/50 bg-indigo-600 px-8 py-3 text-white shadow-lg shadow-indigo-500/30 transition-all hover:bg-indigo-500 hover:shadow-indigo-500/50 disabled:opacity-50"
                  >
                    {editor.isSaving ? (
                      <Loader2 className="h-5 w-5 animate-spin" />
                    ) : (
                      <Save className="h-5 w-5" />
                    )}
                    <span className="text-sm font-medium">
                      {editor.isSaving ? t("editor.saving") : t("editor.saveChanges")}
                    </span>
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
            {/* Hint text */}
            <div className="rounded-2xl border border-white/10 bg-[var(--cosmic-bg-card)]/60 px-4 py-2 text-center text-xs text-slate-400 backdrop-blur-xl">
              {t("editor.editorHint")}
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-white/10 bg-[var(--cosmic-bg-card)]/60 px-4 py-2 text-center text-xs text-slate-400 backdrop-blur-xl">
            {t("scrollToZoom")}
          </div>
        )}
      </motion.div>

      {/* Course Relationship Editor Modal */}
      <CourseRelationshipEditor
        professionId={professionId}
        isOpen={showCourseEditor}
        onClose={() => setShowCourseEditor(false)}
        onDataChange={loadData}
      />

      {/* Context Menu for adding lessons (right-click) */}
      <AnimatePresence>
        {contextMenu && editor.state.isEditMode && (
          <ContextMenu
            professionId={professionId}
            position={{ x: contextMenu.screenX, y: contextMenu.screenY }}
            onAddLesson={handleAddLessonAtPosition}
            onClose={() => setContextMenu(null)}
            onCreateLesson={handleOpenCreateLesson}
          />
        )}
      </AnimatePresence>

      {/* Create Lesson Form Modal */}
      {lessonForm && (
        <LessonForm
          isOpen={!!createLessonContext}
          isEditing={false}
          isSaving={isCreatingLesson}
          formData={lessonForm}
          onClose={() => setCreateLessonContext(null)}
          onSubmit={handleCreateLessonSubmit}
          onChange={setLessonForm}
        />
      )}

      {/* Clear path confirmation dialog */}
      <ConfirmDialog
        isOpen={showClearConfirm}
        title={t("editor.clearPathTitle")}
        message={t("clearPathConfirm")}
        confirmLabel={t("editor.delete")}
        cancelLabel={t("editor.cancel")}
        variant="danger"
        onConfirm={handleConfirmClearPath}
        onCancel={() => setShowClearConfirm(false)}
      />

      {/* Exit edit mode confirmation dialog */}
      <ExitConfirmDialog
        isOpen={showExitConfirm}
        onSaveAndExit={handleSaveAndExit}
        onExitWithoutSaving={handleExitWithoutSaving}
        onCancel={() => setShowExitConfirm(false)}
        isSaving={editor.isSaving}
      />

      {/* Delete node confirmation dialog */}
      <ConfirmDialog
        isOpen={!!nodeToDelete}
        title={t("editor.deleteNodeTitle")}
        message={t("editor.deleteNodeMessage", { name: nodeToDelete?.title || "" })}
        confirmLabel={t("editor.delete")}
        cancelLabel={t("editor.cancel")}
        variant="danger"
        onConfirm={handleConfirmDeleteNode}
        onCancel={() => setNodeToDelete(null)}
      />

      {/* Delete connection confirmation dialog */}
      <ConfirmDialog
        isOpen={!!connectionToDelete}
        title={t("editor.deleteConnectionTitle")}
        message={connectionToDelete ? t("editor.confirmDeleteConnection", { type: connectionToDelete.typeLabel }) : ""}
        confirmLabel={t("editor.delete")}
        cancelLabel={t("editor.cancel")}
        variant="danger"
        onConfirm={handleConfirmDeleteConnection}
        onCancel={() => setConnectionToDelete(null)}
      />
    </motion.div>
  );
}

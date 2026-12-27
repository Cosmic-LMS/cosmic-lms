"use client";

import { useState, useCallback, useRef } from "react";
import { EditorState, LessonRelationship, CareerPathNode } from "../types";
import {
  createLessonRelationshipsBatch,
  deleteLessonRelationshipsBatch,
  updateNodePositions,
  addNodeToGraph,
  deleteNode,
  syncLessonPositions,
  RelationshipType,
} from "@/app/api/career-graph";

interface PendingChanges {
  relationshipsToAdd: LessonRelationship[];
  relationshipsToRemove: { source: number; target: number; type: string }[];
  nodeMoves: Map<number, { x: number; y: number }>;
  nodesToRemove: number[];
}

interface UseEditorStateProps {
  professionId: number;
  onRelationshipAdd: (relationship: LessonRelationship) => void;
  onRelationshipRemove: (sourceLessonId: number, targetLessonId: number, relationshipType: string) => void;
  onNodeAdd: (node: CareerPathNode) => void;
  onNodeRemove: (nodeId: number) => void;
  onReloadData?: () => Promise<void>;
}

export function useEditorState({
  professionId,
  onRelationshipAdd,
  onRelationshipRemove,
  onNodeAdd,
  onNodeRemove,
  onReloadData,
}: UseEditorStateProps) {
  const [state, setState] = useState<EditorState>({
    isEditMode: false,
    selectedNodeId: null,
    connectionSource: null,
    isCreatingConnection: false,
    hoveredConnectionKey: null,
    pendingChanges: false,
  });

  const [isSaving, setIsSaving] = useState(false);

  // Track pending changes for batch save
  const pendingChanges = useRef<PendingChanges>({
    relationshipsToAdd: [],
    relationshipsToRemove: [],
    nodeMoves: new Map(),
    nodesToRemove: [],
  });

  const markPendingChanges = useCallback(() => {
    setState((prev) => ({ ...prev, pendingChanges: true }));
  }, []);

  const hasPendingChanges = useCallback(() => {
    return (
      pendingChanges.current.relationshipsToAdd.length > 0 ||
      pendingChanges.current.relationshipsToRemove.length > 0 ||
      pendingChanges.current.nodeMoves.size > 0 ||
      pendingChanges.current.nodesToRemove.length > 0
    );
  }, []);

  const toggleEditMode = useCallback(() => {
    setState((prev) => ({
      ...prev,
      isEditMode: !prev.isEditMode,
      selectedNodeId: null,
      connectionSource: null,
      isCreatingConnection: false,
    }));
  }, []);

  const selectNode = useCallback((nodeId: number | null) => {
    setState((prev) => ({ ...prev, selectedNodeId: nodeId }));
  }, []);

  const startConnection = useCallback((lessonId: number) => {
    setState((prev) => ({
      ...prev,
      connectionSource: lessonId,
      isCreatingConnection: true,
    }));
  }, []);

  const cancelConnection = useCallback(() => {
    setState((prev) => ({
      ...prev,
      connectionSource: null,
      isCreatingConnection: false,
    }));
  }, []);

  // Instant local update, queued for save
  const completeConnection = useCallback(
    async (targetLessonId: number, connectionType: RelationshipType) => {
      if (!state.connectionSource || state.connectionSource === targetLessonId) {
        cancelConnection();
        return false;
      }

      const sourceLessonId = state.connectionSource;
      const newRelationship: LessonRelationship = {
        sourceUnitId: sourceLessonId,
        targetUnitId: targetLessonId,
        relationshipType: connectionType,
      };

      // Check if this connection was previously removed (undo)
      const removeIndex = pendingChanges.current.relationshipsToRemove.findIndex(
        (r) => r.source === sourceLessonId && r.target === targetLessonId && r.type === connectionType
      );
      if (removeIndex >= 0) {
        pendingChanges.current.relationshipsToRemove.splice(removeIndex, 1);
      } else {
        pendingChanges.current.relationshipsToAdd.push(newRelationship);
      }

      // Instant local update
      cancelConnection();
      onRelationshipAdd(newRelationship);
      markPendingChanges();
      return true;
    },
    [state.connectionSource, cancelConnection, onRelationshipAdd, markPendingChanges]
  );

  // Instant local update, queued for save
  const removeConnection = useCallback(
    async (sourceLessonId: number, targetLessonId: number, relationshipType: string) => {
      // Check if this connection was just added (undo)
      const addIndex = pendingChanges.current.relationshipsToAdd.findIndex(
        (r) =>
          r.sourceUnitId === sourceLessonId &&
          r.targetUnitId === targetLessonId &&
          r.relationshipType === relationshipType
      );
      if (addIndex >= 0) {
        pendingChanges.current.relationshipsToAdd.splice(addIndex, 1);
      } else {
        pendingChanges.current.relationshipsToRemove.push({
          source: sourceLessonId,
          target: targetLessonId,
          type: relationshipType,
        });
      }

      // Instant local update
      onRelationshipRemove(sourceLessonId, targetLessonId, relationshipType);
      markPendingChanges();
      return true;
    },
    [onRelationshipRemove, markPendingChanges]
  );

  // Instant local tracking, queued for save
  const moveNode = useCallback(
    async (nodeId: number, xPosition: number, yPosition: number) => {
      pendingChanges.current.nodeMoves.set(nodeId, { x: xPosition, y: yPosition });
      markPendingChanges();
      return true;
    },
    [markPendingChanges]
  );

  // Nodes are created immediately (need server ID)
  const addLesson = useCallback(
    async (
      lessonId: number,
      xPosition: number,
      yPosition: number,
      lessonInfo: { title: string; moduleId: number; sectionId: number }
    ) => {
      setIsSaving(true);
      const result = await addNodeToGraph(professionId, lessonId, xPosition, yPosition);
      setIsSaving(false);

      if (result) {
        const newNode: CareerPathNode = {
          id: result.node.id,
          lessonId: result.node.lessonId,
          xPosition: result.node.xPosition,
          yPosition: result.node.yPosition,
          lessonTitle: lessonInfo.title,
          moduleId: lessonInfo.moduleId,
          sectionId: lessonInfo.sectionId,
          completed: false,
        };
        onNodeAdd(newNode);
        return result.node;
      }
      return null;
    },
    [professionId, onNodeAdd]
  );

  // Nodes are deleted immediately
  const removeNode = useCallback(
    (nodeId: number) => {
      // Add to pending removals (will be deleted on save)
      if (!pendingChanges.current.nodesToRemove.includes(nodeId)) {
        pendingChanges.current.nodesToRemove.push(nodeId);
      }
      // Clear any pending moves for this node
      pendingChanges.current.nodeMoves.delete(nodeId);
      // Update UI immediately
      setState((prev) => ({ ...prev, selectedNodeId: null, pendingChanges: true }));
      onNodeRemove(nodeId);
    },
    [onNodeRemove]
  );

  // Save all pending changes to server using batch operations
  const saveChanges = useCallback(async (): Promise<{ success: boolean; errors: string[] }> => {
    const changes = pendingChanges.current;

    if (!hasPendingChanges()) {
      return { success: true, errors: [] };
    }

    setIsSaving(true);
    const errors: string[] = [];

    // Batch save node moves
    if (changes.nodeMoves.size > 0) {
      const nodes = Array.from(changes.nodeMoves.entries()).map(([id, pos]) => ({
        id,
        xPosition: pos.x,
        yPosition: pos.y,
      }));
      const success = await updateNodePositions(professionId, nodes);
      if (!success) {
        errors.push("Failed to save node positions");
      }
    }

    // Batch delete relationships
    if (changes.relationshipsToRemove.length > 0) {
      const result = await deleteLessonRelationshipsBatch(
        changes.relationshipsToRemove.map((r) => ({
          sourceLessonId: r.source,
          targetLessonId: r.target,
          relationshipType: r.type,
        }))
      );
      if (!result.success && result.errors) {
        errors.push(...result.errors);
      }
    }

    // Batch create relationships
    if (changes.relationshipsToAdd.length > 0) {
      const result = await createLessonRelationshipsBatch(
        changes.relationshipsToAdd.map((r) => ({
          sourceLessonId: r.sourceUnitId,
          targetLessonId: r.targetUnitId,
          relationshipType: r.relationshipType,
        }))
      );
      if (!result.success && result.errors) {
        errors.push(...result.errors);
      }
    }

    // Delete nodes
    if (changes.nodesToRemove.length > 0) {
      for (const nodeId of changes.nodesToRemove) {
        const success = await deleteNode(nodeId);
        if (!success) {
          errors.push(`Failed to delete node ${nodeId}`);
        }
      }
    }

    // Sync lesson positions in linear editor based on graph relationships
    const hadRelationshipChanges = changes.relationshipsToAdd.length > 0 || changes.relationshipsToRemove.length > 0;
    if (hadRelationshipChanges && errors.length === 0) {
      await syncLessonPositions(professionId);
    }

    // Only clear pending changes if save was successful
    if (errors.length === 0) {
      pendingChanges.current = {
        relationshipsToAdd: [],
        relationshipsToRemove: [],
        nodeMoves: new Map(),
        nodesToRemove: [],
      };

      setState((prev) => ({ ...prev, pendingChanges: false }));

      // Reload data from server to ensure UI matches DB state
      if (onReloadData) {
        await onReloadData();
      }
    }

    setIsSaving(false);

    return { success: errors.length === 0, errors };
  }, [hasPendingChanges, professionId, onReloadData]);

  // Discard changes and reload data from server
  const discardChanges = useCallback(async () => {
    pendingChanges.current = {
      relationshipsToAdd: [],
      relationshipsToRemove: [],
      nodeMoves: new Map(),
      nodesToRemove: [],
    };
    setState((prev) => ({ ...prev, pendingChanges: false }));
    // Reload data from server to reset UI to saved state
    if (onReloadData) {
      await onReloadData();
    }
  }, [onReloadData]);

  const setHoveredConnection = useCallback((key: string | null) => {
    setState((prev) => ({ ...prev, hoveredConnectionKey: key }));
  }, []);

  return {
    state,
    isSaving,
    toggleEditMode,
    selectNode,
    startConnection,
    cancelConnection,
    completeConnection,
    removeConnection,
    moveNode,
    addLesson,
    removeNode,
    saveChanges,
    discardChanges,
    hasPendingChanges,
    setHoveredConnection,
  };
}

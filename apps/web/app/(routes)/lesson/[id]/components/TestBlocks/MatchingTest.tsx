import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { DndContext, DragEndEvent, DragStartEvent, MeasuringStrategy, PointerSensor, useDraggable, useDroppable, useSensor, useSensors } from '@dnd-kit/core';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical, ChevronUp, ChevronDown, CheckCircle, XCircle } from 'lucide-react';
import { MatchingItem, MatchingTestProps } from './types';
import { shuffleArray } from './utils';

type AnswerItem = { id: string; text: string };
type MatchMap = {[leftId: string]: string};

const MAX_SHUFFLE_ATTEMPTS = 10;

/**
 * Shuffled answer order that is guaranteed not to be the solved layout:
 * the initial assignment puts `order[index]` next to `matchingItems[index]`,
 * so a lucky shuffle would present the correct answers straight away.
 */
const shuffleAnswerOrder = (items: MatchingItem[]): string[] => {
  const ids = items.map(item => item.id);
  if (ids.length < 2) return ids;

  for (let attempt = 0; attempt < MAX_SHUFFLE_ATTEMPTS; attempt++) {
    const order = shuffleArray(ids);
    const solved = items.every((item, index) => order[index] === item.correctMatchId);
    if (!solved) return order;
  }

  // Rotating by one always differs from the stored order
  return [...ids.slice(1), ids[0] as string];
};

const mapsEqual = (a: MatchMap, b: MatchMap) => {
  const aKeys = Object.keys(a);
  const bKeys = Object.keys(b);
  return aKeys.length === bKeys.length && aKeys.every((key) => a[key] === b[key]);
};

interface MobileDropSlotProps {
  id: string;
  children: React.ReactNode;
  isEmpty?: boolean;
  disabled?: boolean;
  status?: 'correct' | 'incorrect';
}

const MobileDropSlot: React.FC<MobileDropSlotProps> = ({ id, children, isEmpty, disabled, status }) => {
  const { isOver, setNodeRef } = useDroppable({ id, disabled });
  const statusClass = status === 'correct'
    ? 'border-green-500/50 bg-green-950/15'
    : status === 'incorrect'
      ? 'border-red-500/50 bg-red-950/15'
      : isOver
        ? 'border-indigo-500 bg-indigo-950/30'
        : 'border-slate-700 bg-slate-900/45';

  return (
    <div
      ref={setNodeRef}
      className={`mt-3 min-h-[64px] rounded-lg border px-2.5 py-2.5 transition-colors ${statusClass}`}
    >
      {isEmpty ? <span className="text-sm font-medium text-slate-500">{children}</span> : children}
    </div>
  );
};

interface MobileAnswerCardProps {
  item: AnswerItem;
  label: string;
  disabled: boolean;
}

const MobileAnswerCard: React.FC<MobileAnswerCardProps> = ({ item, label, disabled }) => {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: `answer-${item.id}`,
    disabled
  });
  const style = {
    transform: CSS.Translate.toString(transform),
    touchAction: 'none'
  };
  const dragProps = disabled ? {} : { ...listeners, ...attributes };

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...dragProps}
      className={`
        flex items-start gap-3 rounded-md bg-slate-800/80 px-3 py-3 shadow-sm transition-colors
        ${!disabled ? 'cursor-grab active:cursor-grabbing hover:bg-slate-800' : ''}
        ${isDragging ? 'opacity-60' : ''}
      `}
    >
      <div className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded bg-slate-700 text-sm font-semibold text-white">
        {label}
      </div>
      <span className="min-w-0 flex-1 text-[15px] leading-relaxed text-slate-100">
        {item.text}
      </span>
      {!disabled && <GripVertical className="mt-1 h-4 w-4 flex-shrink-0 text-slate-500" />}
    </div>
  );
};

const MatchingTest: React.FC<MatchingTestProps> = ({
  matchingItems,
  userMatches,
  setUserMatches,
  submitted,
  disabled = submitted,
  score,
  correctExplanation,
  incorrectExplanation,
  tLesson
}) => {
  const [draggedDesktopIndex, setDraggedDesktopIndex] = useState<number | null>(null);
  const [isMobileDragging, setIsMobileDragging] = useState(false);
  const [initialAnswerOrder] = useState(() => shuffleAnswerOrder(matchingItems));

  const answersById = useMemo(() => {
    return new Map<string, AnswerItem>(
      matchingItems.map(item => [item.id, { id: item.id, text: item.rightText }])
    );
  }, [matchingItems]);

  // Letters follow the shuffled answer order, not the question order —
  // otherwise "A" is always the answer to question 1, "B" to question 2, etc.
  const answerLabels = useMemo(() => {
    const map = new Map<string, string>();
    initialAnswerOrder.forEach((answerId, index) => {
      map.set(answerId, String.fromCharCode(65 + index));
    });
    return map;
  }, [initialAnswerOrder]);

  const assignedAnswerIds = useMemo(() => new Set(Object.values(userMatches)), [userMatches]);

  const assignedAnswers = useMemo(() => {
    return matchingItems.map((item) => {
      const answerId = userMatches[item.id];
      return answerId ? answersById.get(answerId) : undefined;
    });
  }, [answersById, matchingItems, userMatches]);

  const unassignedAnswers = useMemo(() => {
    return initialAnswerOrder
      .filter(answerId => !assignedAnswerIds.has(answerId))
      .map(answerId => answersById.get(answerId))
      .filter((answer): answer is AnswerItem => Boolean(answer));
  }, [answersById, assignedAnswerIds, initialAnswerOrder]);

  const setMatchesIfChanged = useCallback((nextMatches: MatchMap) => {
    if (!mapsEqual(userMatches, nextMatches)) {
      setUserMatches(nextMatches);
    }
  }, [setUserMatches, userMatches]);

  useEffect(() => {
    if (Object.keys(userMatches).length > 0 || matchingItems.length === 0) return;

    const initialMatches: MatchMap = {};
    matchingItems.forEach((item, index) => {
      const answerId = initialAnswerOrder[index];
      if (answerId) {
        initialMatches[item.id] = answerId;
      }
    });
    setMatchesIfChanged(initialMatches);
  }, [initialAnswerOrder, matchingItems, setMatchesIfChanged, userMatches]);

  const moveAnswerToIndex = useCallback((answerId: string, targetIndex: number | null) => {
    if (disabled) return;

    const nextMatches = { ...userMatches };
    const fromLeftId = Object.entries(nextMatches).find(([, currentAnswerId]) => currentAnswerId === answerId)?.[0];
    const targetLeftId = typeof targetIndex === 'number' ? matchingItems[targetIndex]?.id : undefined;

    if (targetLeftId) {
      const replacedAnswerId = nextMatches[targetLeftId];
      nextMatches[targetLeftId] = answerId;

      if (fromLeftId && fromLeftId !== targetLeftId) {
        if (replacedAnswerId) {
          nextMatches[fromLeftId] = replacedAnswerId;
        } else {
          delete nextMatches[fromLeftId];
        }
      }
    } else if (fromLeftId) {
      delete nextMatches[fromLeftId];
    }

    setMatchesIfChanged(nextMatches);
  }, [disabled, matchingItems, setMatchesIfChanged, userMatches]);

  const moveDesktopAnswer = useCallback((fromIndex: number, toIndex: number) => {
    if (disabled || toIndex < 0 || toIndex >= matchingItems.length) return;

    const answer = assignedAnswers[fromIndex];
    if (answer) {
      moveAnswerToIndex(answer.id, toIndex);
    }
  }, [assignedAnswers, disabled, matchingItems.length, moveAnswerToIndex]);

  const handleDesktopDrop = (dropIndex: number) => {
    if (draggedDesktopIndex === null || disabled) return;
    moveDesktopAnswer(draggedDesktopIndex, dropIndex);
    setDraggedDesktopIndex(null);
  };

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8
      }
    })
  );

  const handleMobileDragStart = useCallback((event: DragStartEvent) => {
    const activeId = String(event.active.id);
    if (!disabled && activeId.startsWith('answer-')) {
      setIsMobileDragging(true);
    }
  }, [disabled]);

  const handleMobileDragEnd = useCallback((event: DragEndEvent) => {
    setIsMobileDragging(false);

    const activeId = String(event.active.id);
    const overId = event.over ? String(event.over.id) : '';
    if (disabled || !activeId.startsWith('answer-') || !overId) return;

    const answerId = activeId.replace('answer-', '');
    const overAnswerId = overId.startsWith('answer-') ? overId.replace('answer-', '') : null;
    const targetIndex = overId.startsWith('slot-')
      ? Number(overId.replace('slot-', ''))
      : overAnswerId
        ? matchingItems.findIndex(item => userMatches[item.id] === overAnswerId)
        : null;

    if (targetIndex !== null && Number.isNaN(targetIndex)) return;
    moveAnswerToIndex(answerId, overId === 'answer-bank' ? null : targetIndex);
  }, [disabled, matchingItems, moveAnswerToIndex, userMatches]);

  return (
    <div className="space-y-4 mb-6">
      <p className="text-slate-400 text-sm">{tLesson('test.matchingInstructions')}</p>

      <div className="hidden sm:grid grid-cols-2 gap-4 mb-2">
        <h4 className="text-sm font-semibold text-slate-300">{tLesson('test.leftColumn')}</h4>
        <h4 className="text-sm font-semibold text-slate-300">{tLesson('test.rightColumn')}</h4>
      </div>

      <DndContext
        measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
        sensors={sensors}
        onDragStart={disabled ? undefined : handleMobileDragStart}
        onDragCancel={() => setIsMobileDragging(false)}
        onDragEnd={disabled ? undefined : handleMobileDragEnd}
      >
        <div className="space-y-5 sm:hidden">
          <div className="space-y-3">
            {matchingItems.map((item, index) => {
              const answer = assignedAnswers[index];
              const isCorrect = answer?.id === item.correctMatchId;

              return (
                <div key={`mobile-row-${item.id}`} className="rounded-lg transition-all">
                  <div className="flex items-start gap-3">
                    <div className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded bg-slate-700 text-sm font-semibold text-white">
                      {index + 1}
                    </div>
                    <span className="min-w-0 flex-1 text-base leading-relaxed text-slate-100">{item.leftText}</span>

                    {submitted && (
                      <div className="flex-shrink-0">
                        {isCorrect ? (
                          <CheckCircle className="h-5 w-5 text-green-500" />
                        ) : (
                          <XCircle className="h-5 w-5 text-red-500" />
                        )}
                      </div>
                    )}
                  </div>

                  <MobileDropSlot
                    id={`slot-${index}`}
                    isEmpty={!answer}
                    disabled={disabled}
                    status={submitted ? (isCorrect ? 'correct' : 'incorrect') : undefined}
                  >
                    {answer ? (
                      <MobileAnswerCard
                        item={answer}
                        label={answerLabels.get(answer.id) || ''}
                        disabled={disabled}
                      />
                    ) : (
                      tLesson('test.dropAnswerHere')
                    )}
                  </MobileDropSlot>
                </div>
              );
            })}
          </div>

          {!disabled && (unassignedAnswers.length > 0 || isMobileDragging) && (
            <div>
              <h4 className="mb-2 text-sm font-semibold text-slate-300">{tLesson('test.rightColumn')}</h4>
              <MobileDropSlot id="answer-bank" isEmpty={unassignedAnswers.length === 0}>
                {unassignedAnswers.length === 0 ? (
                  tLesson('test.returnAnswerHere')
                ) : (
                  <div className="space-y-2">
                    {unassignedAnswers.map((answer) => (
                      <MobileAnswerCard
                        key={answer.id}
                        item={answer}
                        label={answerLabels.get(answer.id) || ''}
                        disabled={disabled}
                      />
                    ))}
                  </div>
                )}
              </MobileDropSlot>
            </div>
          )}
        </div>
      </DndContext>

      <div className="hidden sm:block space-y-3">
        {matchingItems.map((item, index) => {
          const answer = assignedAnswers[index];
          const isCorrect = answer?.id === item.correctMatchId;

          return (
            <div key={`row-${index}`} className="grid grid-cols-2 gap-4">
              <div className={`
                p-4 rounded-lg transition-all flex items-center
                ${submitted
                  ? isCorrect
                    ? 'bg-green-900/20 border-2 border-green-500'
                    : 'bg-red-900/20 border-2 border-red-500'
                  : 'bg-slate-800/50 border-2 border-slate-700'
                }
              `}>
                <div className="mr-3 flex h-7 w-7 flex-shrink-0 items-center justify-center rounded bg-slate-700 text-sm font-semibold text-white">
                  {index + 1}
                </div>
                <span className="flex-1 text-slate-200">{item.leftText}</span>

                {submitted && (
                  <div className="ml-2 flex-shrink-0">
                    {isCorrect ? (
                      <CheckCircle className="h-5 w-5 text-green-500" />
                    ) : (
                      <XCircle className="h-5 w-5 text-red-500" />
                    )}
                  </div>
                )}
              </div>

              <div
                draggable={!disabled && Boolean(answer)}
                onDragStart={() => {
                  if (!disabled) setDraggedDesktopIndex(index);
                }}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => handleDesktopDrop(index)}
                className={`
                  p-4 rounded-lg transition-all flex items-center
                  ${!disabled ? 'cursor-grab active:cursor-grabbing hover:bg-slate-700' : 'cursor-default'}
                  ${draggedDesktopIndex === index ? 'opacity-50' : ''}
                  bg-slate-800/50 border-2 border-slate-700
                `}
              >
                <div className="mr-3 flex h-7 w-7 flex-shrink-0 items-center justify-center rounded bg-slate-700 text-sm font-semibold text-white">
                  {answer ? answerLabels.get(answer.id) || '' : ''}
                </div>
                <span className="min-w-0 flex-1 text-slate-200">{answer?.text || ''}</span>

                {!disabled && answer && (
                  <div className="ml-2 flex flex-shrink-0 gap-1">
                    <button
                      onClick={(e) => { e.stopPropagation(); moveDesktopAnswer(index, index - 1); }}
                      disabled={index === 0}
                      className={`p-1.5 rounded-md transition-colors ${
                        index === 0
                          ? 'text-slate-600 cursor-not-allowed'
                          : 'text-slate-300 hover:bg-slate-600 hover:text-white active:bg-slate-500'
                      }`}
                      aria-label="Move up"
                    >
                      <ChevronUp className="h-4 w-4" />
                    </button>
                    <button
                      onClick={(e) => { e.stopPropagation(); moveDesktopAnswer(index, index + 1); }}
                      disabled={index === matchingItems.length - 1}
                      className={`p-1.5 rounded-md transition-colors ${
                        index === matchingItems.length - 1
                          ? 'text-slate-600 cursor-not-allowed'
                          : 'text-slate-300 hover:bg-slate-600 hover:text-white active:bg-slate-500'
                      }`}
                      aria-label="Move down"
                    >
                      <ChevronDown className="h-4 w-4" />
                    </button>
                    <GripVertical className="ml-1 hidden h-4 w-4 text-slate-500 sm:block" />
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {submitted && (
        <div className={`p-4 rounded-lg text-sm mt-4 ${
          score === 100
            ? 'bg-green-900/20 border-2 border-green-500/50 text-green-200'
            : 'bg-red-900/20 border-2 border-red-500/50 text-red-200'
        }`}>
          <strong className="text-white">{tLesson('test.explanation')}: </strong>
          {score === 100
            ? (correctExplanation || tLesson('test.defaultMatchCorrectExplanation'))
            : (incorrectExplanation || tLesson('test.defaultMatchIncorrectExplanation'))}
        </div>
      )}
    </div>
  );
};

export default MatchingTest;

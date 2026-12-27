import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { CheckCircle, RotateCcw } from 'lucide-react';
import { Button } from '@/app/components/ui/Button';
import {
  MultipleChoiceTest,
  OrderingTest,
  MatchingTest,
  FillInBlanksTest,
  TestOption,
  OrderingItem,
  MatchingItem,
  BlankItem,
  calculateScore,
  shuffleArray
} from './TestBlocks';
import { TextWithLinks } from '@/app/utils/linkify';
import { dispatchMomentumEvent } from '@/app/components/layout/MomentumIndicator';
import { recordMomentumActivity } from '@/app/api/momentum';

/** Saved test result for persistence across page refreshes */
export interface TestResult {
  type: string;
  score: number;
  selectedOptions?: string[];
  userOrdering?: OrderingItem[];
  userMatches?: {[leftId: string]: string};
  userAnswers?: {[id: string]: string};
}

interface TestBlockProps {
  blockId: string;
  content: {
    question: string;
    questionType?: 'multiple-choice' | 'ordering' | 'matching' | 'fill-in-blanks';
    options?: TestOption[];
    multipleAnswers?: boolean;
    items?: OrderingItem[];
    matchingItems?: MatchingItem[];
    blankItems?: BlankItem[];
    correctExplanation?: string;
    incorrectExplanation?: string;
  };
  onComplete: (score: number, result: TestResult) => void;
  onReset?: () => void;
  isCompleted: boolean;
  savedResult?: TestResult;
  tLesson: any;
  isStaff?: boolean;
}

export const TestBlock: React.FC<TestBlockProps> = ({
  blockId: _blockId,
  content,
  onComplete,
  onReset,
  isCompleted,
  savedResult,
  tLesson,
  isStaff = false
}) => {
  const testType = content.questionType || 'multiple-choice';

  // Multiple Choice state
  const [selectedOptions, setSelectedOptions] = useState<string[]>(
    savedResult?.selectedOptions || []
  );

  // Ordering state
  const [userOrdering, setUserOrdering] = useState<OrderingItem[]>(
    savedResult?.userOrdering || []
  );

  // Matching state
  const [userMatches, setUserMatches] = useState<{[leftId: string]: string}>(
    savedResult?.userMatches || {}
  );
  const userMatchesRef = useRef(userMatches);

  useEffect(() => {
    userMatchesRef.current = userMatches;
  }, [userMatches]);

  // Fill-in-Blanks state
  const [userAnswers, setUserAnswers] = useState<{[id: string]: string}>(
    savedResult?.userAnswers || {}
  );

  // Restore submitted state from savedResult — now safe because answers are also restored
  const [submitted, setSubmitted] = useState(!!savedResult);
  const [score, setScore] = useState<number | null>(savedResult?.score ?? null);
  const [isRetrying, setIsRetrying] = useState(false);
  const isInteractionLocked = submitted || (isCompleted && !isRetrying);

  useEffect(() => {
    if (!savedResult || isRetrying) return;

    setSubmitted(true);
    setScore(savedResult.score);
    setSelectedOptions(savedResult.selectedOptions || []);
    setUserOrdering(savedResult.userOrdering || []);
    setUserMatches(savedResult.userMatches || {});
    userMatchesRef.current = savedResult.userMatches || {};
    setUserAnswers(savedResult.userAnswers || {});
  }, [savedResult, isRetrying]);

  const updateUserMatches = useCallback((matches: {[leftId: string]: string}) => {
    userMatchesRef.current = matches;
    setUserMatches(matches);
  }, []);

  // Initialize ordering items (only if no saved result)
  useEffect(() => {
    if (testType === 'ordering' && content.items && userOrdering.length === 0 && !savedResult) {
      setUserOrdering(shuffleArray([...content.items]));
    }
  }, [testType, content.items, userOrdering.length, savedResult]);

  // Multiple Choice Logic
  const handleOptionSelect = useCallback((optionId: string) => {
    if (isInteractionLocked) return;

    if (content.multipleAnswers) {
      setSelectedOptions(prev =>
        prev.includes(optionId)
          ? prev.filter(id => id !== optionId)
          : [...prev, optionId]
      );
    } else {
      setSelectedOptions([optionId]);
    }
  }, [isInteractionLocked, content.multipleAnswers]);

  /** Submit and return the calculated score */
  const handleSubmit = useCallback((): number => {
    let calculatedScore = 0;

    if (testType === 'multiple-choice' && content.options) {
      calculatedScore = calculateScore(
        'multiple-choice',
        content.options,
        selectedOptions,
        content.multipleAnswers || false,
        [],
        [],
        {},
        []
      );
    } else if (testType === 'ordering' && content.items) {
      calculatedScore = calculateScore(
        'ordering',
        [],
        [],
        false,
        userOrdering,
        content.items,
        {},
        []
      );
    } else if (testType === 'matching' && content.matchingItems) {
      const latestUserMatches = userMatchesRef.current;
      calculatedScore = calculateScore(
        'matching',
        [],
        [],
        false,
        [],
        [],
        latestUserMatches,
        content.matchingItems
      );
    } else if (testType === 'fill-in-blanks' && content.blankItems) {
      calculatedScore = calculateScore(
        'fill-in-blanks',
        [],
        [],
        false,
        [],
        [],
        {},
        [],
        userAnswers,
        content.blankItems
      );
    }

    setScore(calculatedScore);
    setSubmitted(true);
    setIsRetrying(false);

    // Build result for persistence
    const result: TestResult = { type: testType, score: calculatedScore };
    if (testType === 'multiple-choice') result.selectedOptions = selectedOptions;
    else if (testType === 'ordering') result.userOrdering = userOrdering;
    else if (testType === 'matching') result.userMatches = userMatchesRef.current;
    else if (testType === 'fill-in-blanks') result.userAnswers = userAnswers;

    if (calculatedScore === 100) {
      onComplete(calculatedScore, result);
    }
    return calculatedScore;
  }, [testType, content, selectedOptions, userOrdering, userAnswers, onComplete]);

  const moveUserOrderingItem = useCallback((fromIndex: number, toIndex: number) => {
    if (isInteractionLocked) return;

    const newOrdering = [...userOrdering];
    const [movedItem] = newOrdering.splice(fromIndex, 1);
    if (movedItem) {
      newOrdering.splice(toIndex, 0, movedItem);
      setUserOrdering(newOrdering);
    }
  }, [isInteractionLocked, userOrdering]);

  const handleRetry = useCallback(() => {
    if (isCompleted) {
      onReset?.();
    }

    setSubmitted(false);
    setScore(null);
    setIsRetrying(true);
    // Reset answers based on test type
    if (testType === 'multiple-choice') {
      setSelectedOptions([]);
    } else if (testType === 'ordering' && content.items) {
      setUserOrdering(shuffleArray([...content.items]));
    } else if (testType === 'matching') {
      updateUserMatches({});
    } else if (testType === 'fill-in-blanks') {
      setUserAnswers({});
    }
  }, [testType, content.items, isCompleted, onReset, updateUserMatches]);

  const correctExplanation = content.correctExplanation || '';
  const incorrectExplanation = content.incorrectExplanation || '';

  // Render test based on type
  const testContent = useMemo(() => {
    if (testType === 'multiple-choice' && content.options) {
      return (
        <MultipleChoiceTest
          options={content.options}
          multipleAnswers={content.multipleAnswers || false}
          selectedOptions={selectedOptions}
          setSelectedOptions={setSelectedOptions}
          submitted={submitted}
          disabled={isInteractionLocked}
          score={score}
          handleOptionSelect={handleOptionSelect}
          correctExplanation={correctExplanation}
          incorrectExplanation={incorrectExplanation}
          tLesson={tLesson}
        />
      );
    } else if (testType === 'ordering' && content.items) {
      return (
        <OrderingTest
          orderingItems={content.items}
          userOrdering={userOrdering}
          submitted={submitted}
          disabled={isInteractionLocked}
          score={score}
          moveUserOrderingItem={moveUserOrderingItem}
          correctExplanation={correctExplanation}
          incorrectExplanation={incorrectExplanation}
          tLesson={tLesson}
        />
      );
    } else if (testType === 'matching' && content.matchingItems) {
      return (
        <MatchingTest
          matchingItems={content.matchingItems}
          userMatches={userMatches}
          setUserMatches={updateUserMatches}
          submitted={submitted}
          disabled={isInteractionLocked}
          score={score}
          correctExplanation={correctExplanation}
          incorrectExplanation={incorrectExplanation}
          tLesson={tLesson}
        />
      );
    } else if (testType === 'fill-in-blanks' && content.blankItems) {
      return (
        <FillInBlanksTest
          blankItems={content.blankItems}
          userAnswers={userAnswers}
          setUserAnswers={setUserAnswers}
          submitted={submitted}
          disabled={isInteractionLocked}
          score={score}
          correctExplanation={correctExplanation}
          incorrectExplanation={incorrectExplanation}
          tLesson={tLesson}
        />
      );
    }

    return (
      <div className="p-4 bg-red-900/20 border border-red-500 rounded-lg">
        <p className="text-red-400">{tLesson('test.invalidBlock')}</p>
      </div>
    );
  }, [testType, content, selectedOptions, submitted, isInteractionLocked, score, handleOptionSelect, userOrdering, moveUserOrderingItem, userMatches, updateUserMatches, userAnswers, correctExplanation, incorrectExplanation, tLesson]);

  const isSubmitDisabled = (testType === 'multiple-choice' && selectedOptions.length === 0) ||
    (testType === 'matching' && Object.keys(userMatches).length < (content.matchingItems?.length || 0)) ||
    (testType === 'fill-in-blanks' && Object.keys(userAnswers).length === 0);

  return (
    <div className="my-8 bg-[var(--cosmic-panel)] rounded-xl border border-slate-800 p-6 sm:p-8">
      {content.question && content.question !== 'Enter your question here' && (
        <h3 className="text-xl font-semibold text-white mb-6">
          <TextWithLinks text={content.question} />
        </h3>
      )}

      {testContent}

      {!submitted && (!isCompleted || isRetrying) && (
        <Button
          onClick={(e: React.MouseEvent) => {
            const coords = { x: e.clientX, y: e.clientY };
            const s = handleSubmit();
            // Only award student momentum for correct first-pass answers.
            if (s === 100 && !isStaff) {
              dispatchMomentumEvent(coords, 'small');
              recordMomentumActivity('test_completed').catch(() => {});
            }
          }}
          disabled={isSubmitDisabled}
          className="w-full py-4 text-lg mt-6"
          variant="primary"
          data-testid="test-submit-button"
        >
          {tLesson('test.submitAnswer')}
        </Button>
      )}

      {submitted && score !== null && (score !== 100 || isStaff) && (
        <Button
          onClick={handleRetry}
          className="w-full py-4 text-lg mt-6"
          variant="secondary"
          data-testid="test-retry-button"
        >
          <RotateCcw className="w-5 h-5 mr-2" />
          {tLesson('test.tryAgain')}
        </Button>
      )}

      {isCompleted && !isRetrying && (
        <div className="mt-6 flex justify-center text-emerald-400 font-medium items-center">
          <CheckCircle className="w-5 h-5 mr-2" /> {tLesson('test.completed')}
        </div>
      )}
    </div>
  );
};

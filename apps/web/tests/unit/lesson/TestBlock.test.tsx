import '../../setup'

import { describe, it, expect, afterEach, mock } from 'bun:test'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import React from 'react'

// Mock the TestBlocks sub-components for easier testing
// The real TestBlock component will use these mocked sub-components
mock.module('@/app/(routes)/lesson/[id]/components/TestBlocks', () => ({
  MultipleChoiceTest: ({ options, selectedOptions, handleOptionSelect, submitted }: any) => (
    <div data-testid="multiple-choice-test">
      {options.map((opt: any) => (
        <button
          key={opt.id}
          onClick={() => !submitted && handleOptionSelect(opt.id)}
          data-selected={selectedOptions.includes(opt.id)}
          disabled={submitted}
        >
          {opt.text}
        </button>
      ))}
    </div>
  ),
  OrderingTest: ({ userOrdering }: any) => (
    <div data-testid="ordering-test">
      {userOrdering.map((item: any) => (
        <div key={item.id}>{item.text}</div>
      ))}
    </div>
  ),
  MatchingTest: ({ matchingItems }: any) => (
    <div data-testid="matching-test">
      {matchingItems.map((item: any) => (
        <div key={item.id}>{item.leftText} - {item.rightText}</div>
      ))}
    </div>
  ),
  FillInBlanksTest: ({ blankItems, userAnswers, setUserAnswers, submitted }: any) => (
    <div data-testid="fill-in-blanks-test">
      {blankItems.map((item: any) => (
        <div key={item.id}>
          <span>{item.questionText}</span>
          <input
            data-testid={`blank-input-${item.id}`}
            value={userAnswers[item.id] || ''}
            onChange={(e) => setUserAnswers({ ...userAnswers, [item.id]: e.target.value })}
            disabled={submitted}
          />
        </div>
      ))}
    </div>
  ),
  calculateScore: (
    testType: string,
    options: any[],
    selectedOptions: string[],
    _multipleAnswers: boolean,
    _userOrdering: any[],
    _orderingItems: any[],
    _userMatches: any,
    _matchingItems: any[],
    _userAnswers?: any,
    _blankItems?: any[]
  ) => {
    // Simple mock implementation for testing
    if (testType === 'multiple-choice' && options) {
      const correctOptions = options.filter((o: any) => o.isCorrect).map((o: any) => o.id)
      const isCorrect = selectedOptions.length > 0 &&
        selectedOptions.every(id => correctOptions.includes(id)) &&
        correctOptions.every(id => selectedOptions.includes(id))
      return isCorrect ? 100 : 0
    }
    return 0
  },
  shuffleArray: <T,>(arr: T[]): T[] => [...arr], // Don't shuffle for predictable tests
  TestOption: {},
  OrderingItem: {},
  MatchingItem: {},
  BlankItem: {},
}))

// Import TestBlock after mocks are set up
import { TestBlock } from '../../../app/(routes)/lesson/[id]/components/TestBlock'

// Mock translation function
const mockTLesson = (key: string) => {
  const translations: Record<string, string> = {
    'test.submitAnswer': 'Submit',
    'test.completed': 'Completed',
    'test.invalidBlock': 'Invalid test block',
    'test.explanation': 'Explanation',
    'test.tryAgain': 'Try Again',
    'test.feedback.success.0': 'Perfect!',
    'test.feedback.partial.0': 'Almost there!',
    'test.feedback.failure.0': 'Try again!',
  }
  return translations[key] || key
}

describe('TestBlock', () => {
  afterEach(() => {
    cleanup()
  })

  describe('multiple-choice rendering', () => {
    const multipleChoiceContent = {
      question: 'What is 2 + 2?',
      questionType: 'multiple-choice' as const,
      options: [
        { id: '1', text: 'Three', isCorrect: false },
        { id: '2', text: 'Four', isCorrect: true },
        { id: '3', text: 'Five', isCorrect: false },
      ],
      multipleAnswers: false,
    }

    it('renders question text', () => {
      render(
        <TestBlock
          blockId="test-1"
          content={multipleChoiceContent}
          onComplete={() => {}}
          isCompleted={false}
          tLesson={mockTLesson}
        />
      )
      expect(screen.getByText('What is 2 + 2?')).toBeDefined()
    })

    it('renders all options', () => {
      render(
        <TestBlock
          blockId="test-1"
          content={multipleChoiceContent}
          onComplete={() => {}}
          isCompleted={false}
          tLesson={mockTLesson}
        />
      )
      expect(screen.getByText('Three')).toBeDefined()
      expect(screen.getByText('Four')).toBeDefined()
      expect(screen.getByText('Five')).toBeDefined()
    })

    it('renders submit button', () => {
      render(
        <TestBlock
          blockId="test-1"
          content={multipleChoiceContent}
          onComplete={() => {}}
          isCompleted={false}
          tLesson={mockTLesson}
        />
      )
      expect(screen.getByText('Submit')).toBeDefined()
    })

    it('submit button is disabled when no option selected', () => {
      render(
        <TestBlock
          blockId="test-1"
          content={multipleChoiceContent}
          onComplete={() => {}}
          isCompleted={false}
          tLesson={mockTLesson}
        />
      )
      const submitButton = screen.getByText('Submit')
      expect(submitButton.closest('button')?.disabled).toBe(true)
    })

    it('shows completed state when isCompleted is true', () => {
      render(
        <TestBlock
          blockId="test-1"
          content={multipleChoiceContent}
          onComplete={() => {}}
          isCompleted={true}
          tLesson={mockTLesson}
        />
      )
      expect(screen.getByText('Completed')).toBeDefined()
    })
  })

  describe('ordering rendering', () => {
    const orderingContent = {
      question: 'Put in correct order',
      questionType: 'ordering' as const,
      items: [
        { id: 'a', text: 'First', correctPosition: 0 },
        { id: 'b', text: 'Second', correctPosition: 1 },
        { id: 'c', text: 'Third', correctPosition: 2 },
      ],
    }

    it('renders ordering question', () => {
      render(
        <TestBlock
          blockId="test-2"
          content={orderingContent}
          onComplete={() => {}}
          isCompleted={false}
          tLesson={mockTLesson}
        />
      )
      expect(screen.getByText('Put in correct order')).toBeDefined()
    })

    it('renders all ordering items', () => {
      render(
        <TestBlock
          blockId="test-2"
          content={orderingContent}
          onComplete={() => {}}
          isCompleted={false}
          tLesson={mockTLesson}
        />
      )
      expect(screen.getByText('First')).toBeDefined()
      expect(screen.getByText('Second')).toBeDefined()
      expect(screen.getByText('Third')).toBeDefined()
    })
  })

  describe('matching rendering', () => {
    const matchingContent = {
      question: 'Match the pairs',
      questionType: 'matching' as const,
      matchingItems: [
        { id: 'left1', leftText: 'A', rightText: '1', correctMatchId: 'right1' },
        { id: 'left2', leftText: 'B', rightText: '2', correctMatchId: 'right2' },
      ],
    }

    it('renders matching question', () => {
      render(
        <TestBlock
          blockId="test-3"
          content={matchingContent}
          onComplete={() => {}}
          isCompleted={false}
          tLesson={mockTLesson}
        />
      )
      expect(screen.getByText('Match the pairs')).toBeDefined()
    })
  })

  describe('fill-in-blanks rendering', () => {
    const fillInBlanksContent = {
      question: 'Fill in the blanks',
      questionType: 'fill-in-blanks' as const,
      blankItems: [
        { id: 'b1', questionText: 'Capital of France', answerText: 'Paris' },
        { id: 'b2', questionText: '2 + 2 = ', answerText: '4' },
      ],
    }

    it('renders fill-in-blanks question', () => {
      render(
        <TestBlock
          blockId="test-4"
          content={fillInBlanksContent}
          onComplete={() => {}}
          isCompleted={false}
          tLesson={mockTLesson}
        />
      )
      expect(screen.getByText('Fill in the blanks')).toBeDefined()
    })

    it('renders input fields for blanks', () => {
      const { container } = render(
        <TestBlock
          blockId="test-4"
          content={fillInBlanksContent}
          onComplete={() => {}}
          isCompleted={false}
          tLesson={mockTLesson}
        />
      )
      const inputs = container.querySelectorAll('input')
      expect(inputs.length).toBe(2)
    })
  })

  describe('invalid test type', () => {
    it('renders error message for unknown test type', () => {
      const invalidContent = {
        question: 'Invalid test',
        questionType: 'unknown-type' as any,
      }

      render(
        <TestBlock
          blockId="test-5"
          content={invalidContent}
          onComplete={() => {}}
          isCompleted={false}
          tLesson={mockTLesson}
        />
      )
      expect(screen.getByText('Invalid test block')).toBeDefined()
    })
  })

  describe('onComplete callback', () => {
    it('calls onComplete when test is passed with 100%', async () => {
      const onComplete = mock(() => {})
      const content = {
        question: 'What is 2 + 2?',
        questionType: 'multiple-choice' as const,
        options: [
          { id: '1', text: 'Three', isCorrect: false },
          { id: '2', text: 'Four', isCorrect: true },
        ],
        multipleAnswers: false,
      }

      render(
        <TestBlock
          blockId="test-6"
          content={content}
          onComplete={onComplete}
          isCompleted={false}
          tLesson={mockTLesson}
        />
      )

      // Select correct answer
      fireEvent.click(screen.getByText('Four'))

      // Submit
      fireEvent.click(screen.getByText('Submit'))

      expect(onComplete).toHaveBeenCalledWith(100, expect.objectContaining({ type: 'multiple-choice', score: 100 }))
    })

    it('does not call onComplete when the answer is wrong (retry is allowed)', () => {
      const onComplete = mock(() => {})
      const content = {
        question: 'What is 2 + 2?',
        questionType: 'multiple-choice' as const,
        options: [
          { id: '1', text: 'Three', isCorrect: false },
          { id: '2', text: 'Four', isCorrect: true },
        ],
        multipleAnswers: false,
      }

      render(
        <TestBlock
          blockId="test-7"
          content={content}
          onComplete={onComplete}
          isCompleted={false}
          tLesson={mockTLesson}
        />
      )

      // Select wrong answer
      fireEvent.click(screen.getByText('Three'))

      // Submit
      fireEvent.click(screen.getByText('Submit'))

      expect(onComplete).not.toHaveBeenCalled()
    })
  })
})

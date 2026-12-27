import { describe, it, expect } from 'bun:test'
import {
  calculateScore,
  shuffleArray,
  checkAnswer
} from '../../../app/(routes)/lesson/[id]/components/TestBlocks/utils'
import type { TestOption, OrderingItem, MatchingItem, BlankItem } from '../../../app/(routes)/lesson/[id]/components/TestBlocks/types'

describe('calculateScore', () => {
  describe('multiple-choice (single answer)', () => {
    const options: TestOption[] = [
      { id: '1', text: 'Option A', isCorrect: true },
      { id: '2', text: 'Option B', isCorrect: false },
      { id: '3', text: 'Option C', isCorrect: false },
    ]

    it('returns 100 for correct single answer', () => {
      const score = calculateScore(
        'multiple-choice',
        options,
        ['1'], // selected correct
        false, // single answer
        [], [], {}, []
      )
      expect(score).toBe(100)
    })

    it('returns 0 for incorrect single answer', () => {
      const score = calculateScore(
        'multiple-choice',
        options,
        ['2'], // selected incorrect
        false,
        [], [], {}, []
      )
      expect(score).toBe(0)
    })

    it('returns 0 for no selection', () => {
      const score = calculateScore(
        'multiple-choice',
        options,
        [],
        false,
        [], [], {}, []
      )
      expect(score).toBe(0)
    })
  })

  describe('multiple-choice (multiple answers)', () => {
    const options: TestOption[] = [
      { id: '1', text: 'Option A', isCorrect: true },
      { id: '2', text: 'Option B', isCorrect: true },
      { id: '3', text: 'Option C', isCorrect: false },
      { id: '4', text: 'Option D', isCorrect: false },
    ]

    it('returns 100 for all correct answers selected', () => {
      const score = calculateScore(
        'multiple-choice',
        options,
        ['1', '2'], // both correct
        true, // multiple answers
        [], [], {}, []
      )
      expect(score).toBe(100)
    })

    it('returns 50 for one correct out of two', () => {
      const score = calculateScore(
        'multiple-choice',
        options,
        ['1'], // one correct
        true,
        [], [], {}, []
      )
      expect(score).toBe(50)
    })

    it('penalizes incorrect selections', () => {
      // 1 correct - 1 incorrect = 0 out of 2 total correct
      const score = calculateScore(
        'multiple-choice',
        options,
        ['1', '3'], // one correct, one incorrect
        true,
        [], [], {}, []
      )
      expect(score).toBe(0) // (1 - 1) / 2 = 0
    })

    it('returns 0 when no correct options exist', () => {
      const noCorrectOptions: TestOption[] = [
        { id: '1', text: 'A', isCorrect: false },
        { id: '2', text: 'B', isCorrect: false },
      ]
      const score = calculateScore(
        'multiple-choice',
        noCorrectOptions,
        ['1'],
        true,
        [], [], {}, []
      )
      expect(score).toBe(0)
    })
  })

  describe('ordering', () => {
    const orderingItems: OrderingItem[] = [
      { id: 'a', text: 'First', correctPosition: 0 },
      { id: 'b', text: 'Second', correctPosition: 1 },
      { id: 'c', text: 'Third', correctPosition: 2 },
    ]

    it('returns 100 for correct order', () => {
      const userOrdering: OrderingItem[] = [
        { id: 'a', text: 'First', correctPosition: 0 },
        { id: 'b', text: 'Second', correctPosition: 1 },
        { id: 'c', text: 'Third', correctPosition: 2 },
      ]
      const score = calculateScore(
        'ordering',
        [], [], false,
        userOrdering,
        orderingItems,
        {}, []
      )
      expect(score).toBe(100)
    })

    it('returns 0 for completely wrong order', () => {
      const userOrdering: OrderingItem[] = [
        { id: 'c', text: 'Third', correctPosition: 2 },
        { id: 'a', text: 'First', correctPosition: 0 },
        { id: 'b', text: 'Second', correctPosition: 1 },
      ]
      const score = calculateScore(
        'ordering',
        [], [], false,
        userOrdering,
        orderingItems,
        {}, []
      )
      expect(score).toBe(0)
    })

    it('returns partial score for partially correct order', () => {
      const userOrdering: OrderingItem[] = [
        { id: 'a', text: 'First', correctPosition: 0 }, // correct
        { id: 'c', text: 'Third', correctPosition: 2 }, // wrong
        { id: 'b', text: 'Second', correctPosition: 1 }, // wrong
      ]
      const score = calculateScore(
        'ordering',
        [], [], false,
        userOrdering,
        orderingItems,
        {}, []
      )
      expect(score).toBe(33) // 1/3 correct = 33%
    })
  })

  describe('matching', () => {
    const matchingItems: MatchingItem[] = [
      { id: 'left1', leftText: 'A', rightText: '1', correctMatchId: 'right1' },
      { id: 'left2', leftText: 'B', rightText: '2', correctMatchId: 'right2' },
      { id: 'left3', leftText: 'C', rightText: '3', correctMatchId: 'right3' },
    ]

    it('returns 100 for all correct matches', () => {
      const userMatches = {
        'left1': 'right1',
        'left2': 'right2',
        'left3': 'right3',
      }
      const score = calculateScore(
        'matching',
        [], [], false,
        [], [],
        userMatches,
        matchingItems
      )
      expect(score).toBe(100)
    })

    it('returns 0 for no matches', () => {
      const score = calculateScore(
        'matching',
        [], [], false,
        [], [],
        {},
        matchingItems
      )
      expect(score).toBe(0)
    })

    it('returns partial score for some correct matches', () => {
      const userMatches = {
        'left1': 'right1', // correct
        'left2': 'right3', // wrong
        'left3': 'right2', // wrong
      }
      const score = calculateScore(
        'matching',
        [], [], false,
        [], [],
        userMatches,
        matchingItems
      )
      expect(score).toBe(33) // 1/3 correct
    })

    it('returns 0 for empty matching items', () => {
      const score = calculateScore(
        'matching',
        [], [], false,
        [], [],
        { 'left1': 'right1' },
        []
      )
      expect(score).toBe(0)
    })
  })

  describe('fill-in-blanks', () => {
    const blankItems: BlankItem[] = [
      { id: 'b1', questionText: 'Capital of France', answerText: 'Paris' },
      { id: 'b2', questionText: '2 + 2', answerText: '4' },
    ]

    it('returns 100 for all correct answers', () => {
      const userAnswers = {
        'b1': 'Paris',
        'b2': '4',
      }
      const score = calculateScore(
        'fill-in-blanks',
        [], [], false,
        [], [], {}, [],
        userAnswers,
        blankItems
      )
      expect(score).toBe(100)
    })

    it('returns 0 for no answers', () => {
      const score = calculateScore(
        'fill-in-blanks',
        [], [], false,
        [], [], {}, [],
        {},
        blankItems
      )
      expect(score).toBe(0)
    })

    it('returns partial score for some correct answers', () => {
      const userAnswers = {
        'b1': 'Paris', // correct
        'b2': '5',     // wrong
      }
      const score = calculateScore(
        'fill-in-blanks',
        [], [], false,
        [], [], {}, [],
        userAnswers,
        blankItems
      )
      expect(score).toBe(50)
    })

    it('handles case-insensitive matching by default', () => {
      const userAnswers = {
        'b1': 'paris', // lowercase
        'b2': '4',
      }
      const score = calculateScore(
        'fill-in-blanks',
        [], [], false,
        [], [], {}, [],
        userAnswers,
        blankItems
      )
      expect(score).toBe(100)
    })

    it('handles alternative answers', () => {
      const itemsWithAlternatives: BlankItem[] = [
        { id: 'b1', questionText: 'Color of sky', answerText: 'blue', alternativeAnswers: ['azure', 'cerulean'] },
      ]
      const userAnswers = { 'b1': 'azure' }
      const score = calculateScore(
        'fill-in-blanks',
        [], [], false,
        [], [], {}, [],
        userAnswers,
        itemsWithAlternatives
      )
      expect(score).toBe(100)
    })

    it('respects case sensitivity when enabled', () => {
      const caseSensitiveItems: BlankItem[] = [
        { id: 'b1', questionText: 'Capital', answerText: 'Paris', isCaseSensitive: true },
      ]
      const userAnswers = { 'b1': 'paris' }
      const score = calculateScore(
        'fill-in-blanks',
        [], [], false,
        [], [], {}, [],
        userAnswers,
        caseSensitiveItems
      )
      expect(score).toBe(0) // case mismatch
    })
  })
})

describe('shuffleArray', () => {
  it('returns array of same length', () => {
    const original = [1, 2, 3, 4, 5]
    const shuffled = shuffleArray(original)
    expect(shuffled.length).toBe(original.length)
  })

  it('contains all original elements', () => {
    const original = [1, 2, 3, 4, 5]
    const shuffled = shuffleArray(original)
    expect(shuffled.sort()).toEqual(original.sort())
  })

  it('does not mutate original array', () => {
    const original = [1, 2, 3, 4, 5]
    const originalCopy = [...original]
    shuffleArray(original)
    expect(original).toEqual(originalCopy)
  })

  it('handles empty array', () => {
    const shuffled = shuffleArray([])
    expect(shuffled).toEqual([])
  })

  it('handles single element array', () => {
    const shuffled = shuffleArray([42])
    expect(shuffled).toEqual([42])
  })
})

describe('checkAnswer', () => {
  it('returns true for exact match', () => {
    expect(checkAnswer('Paris', 'Paris', [])).toBe(true)
  })

  it('returns true for case-insensitive match by default', () => {
    expect(checkAnswer('paris', 'Paris', [])).toBe(true)
    expect(checkAnswer('PARIS', 'Paris', [])).toBe(true)
  })

  it('returns false for case mismatch when case-sensitive', () => {
    expect(checkAnswer('paris', 'Paris', [], true)).toBe(false)
  })

  it('returns true for alternative answer', () => {
    expect(checkAnswer('azure', 'blue', ['azure', 'cerulean'])).toBe(true)
  })

  it('handles whitespace trimming', () => {
    expect(checkAnswer('  Paris  ', 'Paris', [])).toBe(true)
    expect(checkAnswer('Paris', '  Paris  ', [])).toBe(true)
  })

  it('returns false for wrong answer', () => {
    expect(checkAnswer('London', 'Paris', [])).toBe(false)
  })

  it('handles empty alternative answers', () => {
    expect(checkAnswer('Paris', 'Paris')).toBe(true)
  })

  it('treats hyphens and dashes as spaces by default', () => {
    expect(checkAnswer('SSL-сертификат', 'ssl сертификат', [])).toBe(true)
    expect(checkAnswer('SSL – сертификат', 'ssl сертификат', [])).toBe(true)
    expect(checkAnswer('ssl сертификат', 'SSL-сертификат', [])).toBe(true)
  })

  it('treats ё and е as the same letter by default', () => {
    expect(checkAnswer('ёлка', 'елка', [])).toBe(true)
  })

  it('ignores wrapping quotes and a closing period by default', () => {
    expect(checkAnswer('SSL сертификат.', 'ssl сертификат', [])).toBe(true)
    expect(checkAnswer('«SSL сертификат»', 'ssl сертификат', [])).toBe(true)
  })

  it('still rejects a different word order', () => {
    expect(checkAnswer('сертификат ssl', 'ssl сертификат', [])).toBe(false)
  })

  it('keeps exact matching when case-sensitive', () => {
    expect(checkAnswer('max width', 'max-width', [], true)).toBe(false)
    expect(checkAnswer('color.', 'color', [], true)).toBe(false)
  })

  it('does not accept an empty answer for a punctuation-only answer', () => {
    expect(checkAnswer('', '-', [])).toBe(false)
    expect(checkAnswer('-', '-', [])).toBe(true)
  })
})

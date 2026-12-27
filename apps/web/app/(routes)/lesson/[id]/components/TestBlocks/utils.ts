import { OrderingItem, MatchingItem, TestOption, BlankItem } from './types';

// Calculate test score based on test type and user's answers
export const calculateScore = (
  testType: 'multiple-choice' | 'ordering' | 'matching' | 'fill-in-blanks',
  options: TestOption[],
  selectedOptions: string[],
  multipleAnswers: boolean,
  userOrdering: OrderingItem[],
  orderingItems: OrderingItem[],
  userMatches: {[leftId: string]: string},
  matchingItems: MatchingItem[],
  userAnswers?: {[id: string]: string},
  blankItems?: BlankItem[]
): number => {
  if (testType === 'multiple-choice') {
    const correctOptions = options.filter(option => option.isCorrect).map(option => option.id);
    const userCorrect = selectedOptions.filter(id => correctOptions.includes(id));
    const userIncorrect = selectedOptions.filter(id => !correctOptions.includes(id));
    
    if (correctOptions.length === 0) return 0;
    
    if (multipleAnswers) {
      const correctSelections = userCorrect.length;
      const incorrectSelections = userIncorrect.length;
      const totalCorrectOptions = correctOptions.length;
      
      const rawScore = (correctSelections - incorrectSelections) / totalCorrectOptions;
      return Math.max(0, Math.round(rawScore * 100));
    } else {
      return userCorrect.length === correctOptions.length && userIncorrect.length === 0 ? 100 : 0;
    }
  } else if (testType === 'ordering') {
    const correctItems = [...orderingItems].sort((a, b) => a.correctPosition - b.correctPosition);
    
    let correctCount = 0;
    userOrdering.forEach((item, index) => {
      const correctItem = correctItems[index];
      if (correctItem && item.id === correctItem.id) {
        correctCount++;
      }
    });
    
    return Math.round((correctCount / orderingItems.length) * 100);
  } else if (testType === 'matching') {
    if (Object.keys(userMatches).length === 0 || matchingItems.length === 0) return 0;
    
    let correctCount = 0;
    Object.entries(userMatches).forEach(([leftId, rightId]) => {
      const matchItem = matchingItems.find(item => item.id === leftId);
      if (matchItem && matchItem.correctMatchId === rightId) {
        correctCount++;
      }
    });
    
    return Math.round((correctCount / matchingItems.length) * 100);
  } else if (testType === 'fill-in-blanks') {
    if (!userAnswers || !blankItems || Object.keys(userAnswers).length === 0 || blankItems.length === 0) return 0;
    
    let correctCount = 0;
    blankItems.forEach(item => {
      const userAnswer = userAnswers[item.id] || '';
      const correctAnswer = item.answerText;
      const alternativeAnswers = item.alternativeAnswers || [];
      
      const isCorrect = checkAnswer(
        userAnswer,
        correctAnswer,
        alternativeAnswers,
        item.isCaseSensitive
      );
      
      if (isCorrect) {
        correctCount++;
      }
    });
    
    return Math.round((correctCount / blankItems.length) * 100);
  }
  
  return 0;
};

// Shuffle array (for ordering test items)
export const shuffleArray = <T>(array: T[]): T[] => {
  const newArray = [...array];
  for (let i = newArray.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const temp = newArray[i];
    const swap = newArray[j];
    if (temp !== undefined && swap !== undefined) {
      newArray[i] = swap;
      newArray[j] = temp;
    }
  }
  return newArray;
};

// Helper function to check if an answer is correct
export const checkAnswer = (
  userAnswer: string,
  correctAnswer: string,
  alternativeAnswers: string[] = [],
  isCaseSensitive: boolean = false
): boolean => {
  const normalize = (value: string) => {
    const stripped = value
      .replace(/[​-‏‪-‮⁠﻿]/g, '')
      .replace(/ /g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (isCaseSensitive) return stripped;

    // Outside exact mode, forgive spellings that don't change the answer:
    // "SSL-сертификат" vs "ssl сертификат", ё vs е, wrapping quotes, a closing period.
    const lowered = stripped.toLocaleLowerCase();
    const relaxed = lowered
      .replace(/ё/g, 'е')
      .replace(/[-‐‑‒–—−]/g, ' ')
      .replace(/^["'«»„“”]+|["'«»„“”.,;!]+$/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    // An answer made only of punctuation must not collapse to "" and match an empty input.
    return relaxed || lowered;
  };

  const preparedUserAnswer = normalize(userAnswer);
  const preparedCorrectAnswer = normalize(correctAnswer);
  const preparedAlternativeAnswers = alternativeAnswers.map(normalize);

  return preparedUserAnswer === preparedCorrectAnswer ||
         preparedAlternativeAnswers.includes(preparedUserAnswer);
};

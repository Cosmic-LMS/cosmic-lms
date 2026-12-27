// Common TestBlock types
export interface TestOption {
  id: string;
  text: string;
  isCorrect: boolean;
  explanation?: string;
}

export interface TestBlockProps {
  blockId: string;
  content: any;
  onComplete: (score: number) => void;
  isCompleted: boolean;
  tLesson: any;
}

// Multiple choice test types
export interface MultipleChoiceTestProps {
  options: TestOption[];
  multipleAnswers: boolean;
  selectedOptions: string[];
  setSelectedOptions: (options: string[]) => void;
  submitted: boolean;
  disabled?: boolean;
  score: number | null;
  handleOptionSelect: (id: string) => void;
  correctExplanation: string;
  incorrectExplanation: string;
  tLesson: any;
}

// Ordering test types
export interface OrderingItem {
  id: string;
  text: string;
  correctPosition: number;
}

export interface OrderingTestProps {
  orderingItems: OrderingItem[];
  userOrdering: OrderingItem[];
  submitted: boolean;
  disabled?: boolean;
  score: number | null;
  moveUserOrderingItem: (fromIndex: number, toIndex: number) => void;
  correctExplanation: string;
  incorrectExplanation: string;
  tLesson: any;
}

// Matching test types
export interface MatchingItem {
  id: string;
  leftText: string;
  rightText: string;
  correctMatchId: string;
}

export interface MatchingTestProps {
  matchingItems: MatchingItem[];
  userMatches: {[leftId: string]: string};
  setUserMatches: (matches: {[leftId: string]: string}) => void;
  submitted: boolean;
  disabled?: boolean;
  score: number | null;
  correctExplanation: string;
  incorrectExplanation: string;
  tLesson: any;
}

// Fill in the blanks test types
export interface BlankItem {
  id: string;
  questionText: string;
  answerText: string;
  alternativeAnswers?: string[];
  isCaseSensitive?: boolean;
}

export interface FillInBlanksTestProps {
  blankItems: BlankItem[];
  userAnswers: {[id: string]: string};
  setUserAnswers: (answers: {[id: string]: string}) => void;
  submitted: boolean;
  disabled?: boolean;
  score: number | null;
  correctExplanation: string;
  incorrectExplanation: string;
  tLesson: any;
}

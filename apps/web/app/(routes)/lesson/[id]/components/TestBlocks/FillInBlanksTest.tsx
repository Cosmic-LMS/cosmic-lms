import React, { useMemo } from 'react';
import { FillInBlanksTestProps } from './types';
import { checkAnswer } from './utils';
import { CheckCircle, XCircle } from 'lucide-react';

const FillInBlanksTest: React.FC<FillInBlanksTestProps> = ({
  blankItems,
  userAnswers,
  setUserAnswers,
  submitted,
  disabled = submitted,
  score,
  correctExplanation,
  incorrectExplanation,
  tLesson
}) => {
  // Parse questionText to identify {answer} placeholders
  const parsedQuestions = useMemo(() => {
    return blankItems.map(item => {
      const parts = [];
      const answerPlaceholder = '{answer}';
      
      let lastIndex = 0;
      let index = item.questionText.indexOf(answerPlaceholder);
      
      if (index === -1) {
        return {
          id: item.id,
          parts: [{type: 'text', content: item.questionText}],
          hasPlaceholder: false
        };
      }
      
      while (index !== -1) {
        if (index > lastIndex) {
          parts.push({
            type: 'text',
            content: item.questionText.substring(lastIndex, index)
          });
        }
        
        parts.push({
          type: 'input',
          itemId: item.id
        });
        
        lastIndex = index + answerPlaceholder.length;
        index = item.questionText.indexOf(answerPlaceholder, lastIndex);
      }
      
      if (lastIndex < item.questionText.length) {
        parts.push({
          type: 'text',
          content: item.questionText.substring(lastIndex)
        });
      }
      
      return {
        id: item.id,
        parts,
        hasPlaceholder: true
      };
    });
  }, [blankItems]);

  const handleInputChange = (id: string, value: string) => {
    if (disabled) return;
    
    setUserAnswers({
      ...userAnswers,
      [id]: value
    });
  };

  const isAnswerCorrect = (itemId: string) => {
    if (!submitted) return null;
    
    const item = blankItems.find(item => item.id === itemId);
    if (!item) return false;
    
    return checkAnswer(
      userAnswers[itemId] || '',
      item.answerText,
      item.alternativeAnswers || [],
      item.isCaseSensitive
    );
  };

  return (
    <div className="space-y-4 mb-6">
      <p className="text-sm text-slate-400 mb-4">
        {tLesson('test.fillBlanksInstructions')}
      </p>
      
      {parsedQuestions.map(question => {
        const correct = isAnswerCorrect(question.id);
        
        return (
          <div 
            key={question.id} 
            className={`p-4 rounded-lg transition-all ${
              submitted ? 
                (correct ? 
                  'bg-green-900/20 border-2 border-green-500' : 
                  'bg-red-900/20 border-2 border-red-500') : 
                'bg-slate-800/50 border-2 border-slate-700'
            }`}
          >
            <div className="flex items-start gap-3">
              <div className="leading-relaxed text-slate-200 flex-1">
                {question.parts.map((part, index) => {
                  if (part.type === 'text') {
                    return (
                      <span key={index}>
                        {part.content}
                      </span>
                    );
                  } else if (part.type === 'input') {
                    const itemId = part.itemId || '';
                    const itemCorrect = isAnswerCorrect(itemId);
                    return (
                      <input
                        key={index}
                        type="text"
                        value={userAnswers[itemId] || ''}
                        onChange={(e) => handleInputChange(itemId, e.target.value)}
                        disabled={disabled}
                        placeholder={tLesson('test.fillBlanksPlaceholder')}
                        className={`inline-block align-baseline mx-1 px-3 py-1 min-w-[140px] 
                          bg-[var(--cosmic-bg-card)] border-2 rounded-md focus:outline-none focus:ring-2 
                          ${submitted ? 
                            (itemCorrect ? 
                              'border-green-500 focus:ring-green-500/50' : 
                              'border-red-500 focus:ring-red-500/50') : 
                            'border-slate-600 focus:ring-indigo-500/50 focus:border-indigo-500'
                          } text-white`}
                      />
                    );
                  }
                  return null;
                })}
                
                {/* If no placeholder, add input at the end */}
                {!question.hasPlaceholder && (
                  <div className="mt-3">
                    <input
                      type="text"
                      value={userAnswers[question.id] || ''}
                      onChange={(e) => handleInputChange(question.id, e.target.value)}
                      disabled={disabled}
                      placeholder={tLesson('test.fillBlanksPlaceholder')}
                      className={`w-full px-3 py-2 
                        bg-[var(--cosmic-bg-card)] border-2 rounded-md focus:outline-none focus:ring-2 
                        ${submitted ? 
                          (correct ? 
                            'border-green-500 focus:ring-green-500/50' : 
                            'border-red-500 focus:ring-red-500/50') : 
                          'border-slate-600 focus:ring-indigo-500/50 focus:border-indigo-500'
                        } text-white`}
                    />
                  </div>
                )}
              </div>
              
              {submitted && (
                <div className="flex-shrink-0">
                  {correct ? (
                    <CheckCircle className="w-6 h-6 text-green-500" />
                  ) : (
                    <XCircle className="w-6 h-6 text-red-500" />
                  )}
                </div>
              )}
            </div>
          </div>
        );
      })}
      
      {/* Explanation after submission */}
      {submitted && (
        <div className={`p-4 rounded-lg text-sm mt-4 ${
          score === 100 
            ? 'bg-green-900/20 border-2 border-green-500/50 text-green-200' 
            : 'bg-red-900/20 border-2 border-red-500/50 text-red-200'
        }`}>
          <strong className="text-white">{tLesson('test.explanation')}: </strong>
          {score === 100 
            ? (correctExplanation || tLesson('test.defaultCorrectExplanation')) 
            : (incorrectExplanation || tLesson('test.defaultIncorrectExplanation'))}
        </div>
      )}
    </div>
  );
};

export default FillInBlanksTest;

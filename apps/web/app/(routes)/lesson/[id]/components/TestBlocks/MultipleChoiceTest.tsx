import React from 'react';
import { MultipleChoiceTestProps, TestOption } from './types';
import { CheckCircle, XCircle } from 'lucide-react';

const MultipleChoiceTest: React.FC<MultipleChoiceTestProps> = ({
  options,
  multipleAnswers,
  selectedOptions,
  handleOptionSelect,
  submitted,
  disabled = submitted,
  score,
  correctExplanation,
  incorrectExplanation,
  tLesson
}) => {
  const hasCustomFinalExplanation = score === 100
    ? Boolean(correctExplanation)
    : Boolean(incorrectExplanation);

  return (
    <div className="space-y-3 mb-6">
      {multipleAnswers && !submitted && (
        <p className="text-sm text-slate-400 mb-1">{tLesson('test.multiSelectHint')}</p>
      )}
      {options.map((option: TestOption) => {
        const isSelected = selectedOptions.includes(option.id);
        const isCorrect = option.isCorrect;
        
        let borderColor = 'border-slate-700';
        let bgColor = 'bg-slate-800/50';
        let icon = null;

        if (submitted) {
          if (isSelected && isCorrect) {
            borderColor = 'border-green-500';
            bgColor = 'bg-green-900/20';
            icon = <CheckCircle className="w-5 h-5 text-green-500" />;
          } else if (isSelected && !isCorrect) {
            borderColor = 'border-red-500';
            bgColor = 'bg-red-900/20';
            icon = <XCircle className="w-5 h-5 text-red-500" />;
          }
        } else if (isSelected) {
          borderColor = 'border-indigo-500';
          bgColor = 'bg-indigo-900/20';
        }

        return (
          <div key={option.id} className="space-y-0">
            <div 
              onClick={() => !disabled && handleOptionSelect(option.id)}
              className={`
                relative flex items-center p-4 rounded-lg border-2 cursor-pointer transition-all duration-200
                ${borderColor} ${bgColor}
                ${!disabled && 'hover:bg-slate-800'}
                ${disabled && 'cursor-default'}
              `}
            >
              {/* Keep the selection mark after submit (tinted by result) — otherwise answered
                  options show an empty box and it's unclear what the student picked. */}
              <div className={`
                w-5 h-5 ${multipleAnswers ? 'rounded' : 'rounded-full'} border-2 mr-4 flex items-center justify-center flex-shrink-0
                ${!isSelected ? 'border-slate-500' : !submitted ? 'border-indigo-500' : isCorrect ? 'border-green-500' : 'border-red-500'}
              `}>
                {isSelected && (
                  <div className={`w-2.5 h-2.5 ${multipleAnswers ? 'rounded-sm' : 'rounded-full'} ${
                    !submitted ? 'bg-indigo-500' : isCorrect ? 'bg-green-500' : 'bg-red-500'
                  }`} />
                )}
              </div>
              <span className="text-slate-200 flex-1">{option.text}</span>
              {icon && <div className="ml-3">{icon}</div>}
            </div>
            
            {/* Explanation for selected options */}
            {submitted && isSelected && option.explanation && (
              <div className={`p-4 rounded-b-lg text-sm ${isCorrect ? 'bg-green-900/10 border-2 border-t-0 border-green-500/30' : 'bg-red-900/10 border-2 border-t-0 border-red-500/30'} text-slate-300 -mt-2`}>
                <strong className="text-slate-200">{tLesson('test.explanation')}: </strong>
                {option.explanation}
              </div>
            )}
          </div>
        );
      })}

      {/* Multi-answer under-selection hint: explains why a partially-correct
          answer still doesn't pass, without revealing the missed options. */}
      {submitted && multipleAnswers && score !== 100 && (
        <div className="p-4 rounded-lg text-sm mt-4 bg-amber-900/20 border-2 border-amber-500/40 text-amber-200">
          {tLesson('test.multiSelectIncomplete')}
        </div>
      )}

      {/* Explanation after submission */}
      {submitted && hasCustomFinalExplanation && (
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

export default MultipleChoiceTest;

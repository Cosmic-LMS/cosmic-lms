import React from 'react';
import { OrderingTestProps } from './types';
import { ChevronUp, ChevronDown, CheckCircle, XCircle } from 'lucide-react';

const OrderingTest: React.FC<OrderingTestProps> = ({
  orderingItems: _orderingItems,
  userOrdering,
  submitted,
  disabled = submitted,
  score,
  moveUserOrderingItem,
  correctExplanation,
  incorrectExplanation,
  tLesson
}) => {
  return (
    <div className="space-y-3 mb-6">
      <p className="mb-4 text-slate-400 text-sm">{tLesson('test.orderingInstructions')}</p>
      
      {userOrdering.map((item, index) => {
        const isCorrectPosition = item.correctPosition === index;
        
        return (
          <div 
            key={item.id} 
            className={`
              p-4 rounded-lg transition-all
              ${submitted 
                ? isCorrectPosition
                  ? 'bg-green-900/20 border-2 border-green-500'
                  : 'bg-red-900/20 border-2 border-red-500'
                : 'bg-slate-800/50 border-2 border-slate-700'
              }
            `}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center flex-1">
                <div className={`
                  w-8 h-8 mr-4 flex items-center justify-center rounded-md font-semibold
                  ${submitted
                    ? isCorrectPosition
                      ? 'bg-green-500 text-white'
                      : 'bg-red-500 text-white'
                    : 'bg-slate-700 text-slate-200'
                  }
                `}>
                  {index + 1}
                </div>
                <span className="text-slate-200">{item.text}</span>
              </div>
              
              {!disabled && (
                <div className="flex gap-2 ml-4">
                  <button
                    onClick={() => moveUserOrderingItem(index, Math.max(0, index - 1))}
                    disabled={index === 0}
                    className={`p-2 rounded-md transition-colors ${
                      index === 0 
                        ? 'text-slate-600 cursor-not-allowed' 
                        : 'text-slate-300 hover:bg-slate-700 hover:text-white'
                    }`}
                    aria-label="Move up"
                  >
                    <ChevronUp className="w-5 h-5" />
                  </button>
                  <button
                    onClick={() => moveUserOrderingItem(index, Math.min(userOrdering.length - 1, index + 1))}
                    disabled={index === userOrdering.length - 1}
                    className={`p-2 rounded-md transition-colors ${
                      index === userOrdering.length - 1
                        ? 'text-slate-600 cursor-not-allowed' 
                        : 'text-slate-300 hover:bg-slate-700 hover:text-white'
                    }`}
                    aria-label="Move down"
                  >
                    <ChevronDown className="w-5 h-5" />
                  </button>
                </div>
              )}
              
              {submitted && (
                <div className="ml-4">
                  {isCorrectPosition ? (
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

export default OrderingTest;

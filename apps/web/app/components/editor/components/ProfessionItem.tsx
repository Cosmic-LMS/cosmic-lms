import React from 'react';
import { useTranslations } from 'next-intl';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical, BookOpen, Edit2, Trash2, ChevronRight } from 'lucide-react';
import { Button } from '@/app/components/ui/Button';
import { Profession } from '@/app/types';

interface ProfessionItemProps {
    profession: Profession;
    isSelected: boolean;
    onSelect: () => void;
    onEdit: () => void;
    onDelete: () => void;
    children?: React.ReactNode;
}

export const ProfessionItem: React.FC<ProfessionItemProps> = ({
    profession,
    isSelected,
    onSelect,
    onEdit,
    onDelete,
    children,
}) => {
    const t = useTranslations('editor');
    const {
        attributes,
        listeners,
        setNodeRef,
        transform,
        transition,
        isDragging,
    } = useSortable({ id: profession.id.toString() });

    const style = {
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.6 : 1,
    };

    return (
        <div
            ref={setNodeRef}
            style={style}
            data-testid={`profession-item-${profession.title}`}
            className={`bg-[var(--cosmic-bg-card)]/50 border rounded-xl overflow-hidden transition-all ${isSelected
                ? 'border-indigo-500/50 shadow-lg shadow-indigo-500/10'
                : 'border-slate-800 hover:border-slate-700'
                }`}
            {...attributes}
        >
            {/* Profession Header */}
            <div
                className="p-4 flex items-center justify-between cursor-pointer"
                onClick={onSelect}
            >
                <div className="flex items-center gap-3">
                    <div
                        {...listeners}
                        onClick={(e) => e.stopPropagation()}
                        className="cursor-grab active:cursor-grabbing text-slate-500 hover:text-slate-300"
                    >
                        <GripVertical className="w-5 h-5" />
                    </div>
                    <div className="w-10 h-10 bg-indigo-600/20 rounded-lg flex items-center justify-center">
                        <BookOpen className="w-5 h-5 text-indigo-400" />
                    </div>
                    <span className={`w-2.5 h-2.5 rounded-full flex-shrink-0 ${profession.isActive ? 'bg-green-400' : 'bg-slate-600'}`} title={profession.isActive ? t('active') : t('inactive')} />
                    <div>
                        <h3 className="text-lg font-semibold text-white">{profession.title}</h3>
                        {profession.description && (
                            <p className="text-sm text-slate-400">{profession.description}</p>
                        )}
                    </div>
                </div>
                <div className="flex items-center gap-2">
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={(e) => {
                            e.stopPropagation();
                            onEdit();
                        }}
                        data-testid="edit-profession-button"
                    >
                        <Edit2 className="w-4 h-4" />
                    </Button>
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={(e) => {
                            e.stopPropagation();
                            onDelete();
                        }}
                        data-testid="delete-profession-button"
                    >
                        <Trash2 className="w-4 h-4 text-red-400" />
                    </Button>
                    <ChevronRight
                        className={`w-5 h-5 text-slate-400 transition-transform ${isSelected ? 'rotate-90' : ''}`}
                    />
                </div>
            </div>

            {/* Children (courses) */}
            {children}
        </div>
    );
};

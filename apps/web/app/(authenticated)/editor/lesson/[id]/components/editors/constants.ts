import {
  Type,
  Image,
  Code,
  CheckSquare,
  MousePointer,
  Video,
  FileText,
  Database,
  CodeXml
} from 'lucide-react';

export const blockTypeIcons: Record<string, React.ComponentType<{ className?: string }>> = {
  text: Type,
  image: Image,
  code: Code,
  test: CheckSquare,
  button: MousePointer,
  video: Video,
  task: FileText,
  'sql-task': Database,
  modal: MousePointer,
  html: CodeXml,
};

export const getBlockTypeLabel = (type: string, t: (key: string) => string) => {
  const labels: Record<string, string> = {
    text: t('textBlock'),
    image: t('imageBlock'),
    code: t('codeBlock'),
    test: t('testBlock'),
    button: t('buttonBlock'),
    video: t('videoBlock'),
    task: t('taskBlock'),
    'sql-task': t('sqlTaskBlock'),
    modal: t('modalBlock'),
    html: t('htmlBlock'),
  };
  return labels[type] || type;
};

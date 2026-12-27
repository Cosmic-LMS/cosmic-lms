// Career Graph Types

export interface CareerPathNode {
  id: number
  lessonId: number
  xPosition: number
  yPosition: number
  customIconPath?: string
  lessonTitle: string
  moduleId: number
  sectionId: number
  completed: boolean
  isActive?: boolean
}

export interface LessonRelationship {
  sourceUnitId: number
  targetUnitId: number
  relationshipType: string
}

export interface ModuleProgress {
  id: number
  name: string
  total: number
  completed: number
  percentage: number
  position: number
  isEnrolled?: boolean // Optional for backwards compatibility
}

export interface CareerGraphData {
  nodes: CareerPathNode[]
  relationships: LessonRelationship[]
  lessonTitles: Record<number, string>
  sectionTitles: Record<number, string>
  lessonModuleMapping: Record<number, { moduleId: number; sectionId: number }>
  userProgress: Record<number, { status: string; completedAt: string | null }>
  moduleProgress: ModuleProgress[]
  completedLessons: Record<number, boolean>
  professionName: string
  totalActiveLessons?: number
  missingLessonsCount?: number
}

export interface ProfessionOption {
  id: number
  title: string
}

export interface CareerGraphProps {
  professionId: number
  professions?: ProfessionOption[]
  onProfessionChange?: (professionId: number) => void
  readOnly?: boolean
}

export interface TransformState {
  scale: number
  x: number
  y: number
}
export interface CareerGraphHeaderProps {
  professionId: number
  professionName: string
  professions?: ProfessionOption[]
  onProfessionChange?: (professionId: number) => void
  nodesCount: number
  onZoomIn: () => void
  onZoomOut: () => void
  onReset: () => void
  scale: number
  isAdmin?: boolean
  onClear?: () => void
  isEditMode?: boolean
  onToggleEditMode?: () => void
  canEdit?: boolean
  isDragging?: boolean
}

// Editor types
export type ConnectionType = 'next' | 'branch' | 'optional'

export interface EditorState {
  isEditMode: boolean
  selectedNodeId: number | null
  connectionSource: number | null // lessonId when creating connection
  isCreatingConnection: boolean
  hoveredConnectionKey: string | null
  pendingChanges: boolean
}

export interface ConnectionStyle {
  stroke: string
  strokeActive: string
  strokeDasharray?: string
  glowColor: string
  label: string
}

export const CONNECTION_STYLES: Record<ConnectionType, ConnectionStyle> = {
  next: {
    stroke: '#475569',
    strokeActive: 'url(#connection-gradient-active)',
    glowColor: 'rgba(157, 123, 255, 0.4)',
    label: 'Main Path',
  },
  branch: {
    stroke: '#8B7355',
    strokeActive: '#D4A574',
    strokeDasharray: '8 4',
    glowColor: 'rgba(212, 165, 116, 0.4)',
    label: 'Deep Dive',
  },
  optional: {
    stroke: '#5B8B73',
    strokeActive: '#7ECBA1',
    strokeDasharray: '4 4',
    glowColor: 'rgba(126, 203, 161, 0.35)',
    label: 'Bonus',
  },
}

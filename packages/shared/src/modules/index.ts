/**
 * CosmicLMS Module System
 *
 * Defines the modular architecture of the platform:
 * - CORE: Always enabled, essential functionality
 * - MODULES: Optional features controlled by feature flags
 * - CLOUD: SaaS-specific features
 */

// Module categories
export enum ModuleCategory {
  CORE = 'core',
  MODULE = 'module',
  CLOUD = 'cloud',
}

// All available modules
export enum Module {
  // CORE - always enabled
  AUTH = 'auth',
  COURSES = 'courses',
  CONTENT = 'content',
  PROGRESS = 'progress',
  ENROLLMENTS = 'enrollments',

  // MODULES - optional, controlled by feature flags
  HOMEWORK = 'homework',
}

// Feature flags for modules (maps to database feature_flags table)
export const MODULE_FEATURE_FLAGS = {
  [Module.HOMEWORK]: 'homework',
} as const;

export type FeatureFlagKey = typeof MODULE_FEATURE_FLAGS[keyof typeof MODULE_FEATURE_FLAGS];

// Module metadata
export interface ModuleDefinition {
  id: Module;
  name: string;
  description: string;
  category: ModuleCategory;
  featureFlag?: FeatureFlagKey;
  dependencies?: Module[];
  subFeatures?: {
    key: FeatureFlagKey;
    name: string;
    description: string;
  }[];
}

// Module definitions
export const MODULES: Record<Module, ModuleDefinition> = {
  // ============ CORE MODULES ============
  [Module.AUTH]: {
    id: Module.AUTH,
    name: 'Authentication',
    description: 'User authentication and authorization',
    category: ModuleCategory.CORE,
  },
  [Module.COURSES]: {
    id: Module.COURSES,
    name: 'Courses',
    description: 'Course management, sections, and lessons',
    category: ModuleCategory.CORE,
  },
  [Module.CONTENT]: {
    id: Module.CONTENT,
    name: 'Content',
    description: 'Content blocks for lessons',
    category: ModuleCategory.CORE,
  },
  [Module.PROGRESS]: {
    id: Module.PROGRESS,
    name: 'Progress',
    description: 'Student progress tracking',
    category: ModuleCategory.CORE,
  },
  [Module.ENROLLMENTS]: {
    id: Module.ENROLLMENTS,
    name: 'Enrollments',
    description: 'Course enrollments',
    category: ModuleCategory.CORE,
  },

  // ============ OPTIONAL MODULES ============
  [Module.HOMEWORK]: {
    id: Module.HOMEWORK,
    name: 'Homework',
    description: 'Projects and assignments with review system',
    category: ModuleCategory.MODULE,
    featureFlag: MODULE_FEATURE_FLAGS[Module.HOMEWORK],
  },
};

// Helper functions
export function getCoreModules(): ModuleDefinition[] {
  return Object.values(MODULES).filter(m => m.category === ModuleCategory.CORE);
}

export function getOptionalModules(): ModuleDefinition[] {
  return Object.values(MODULES).filter(m => m.category === ModuleCategory.MODULE);
}

export function getCloudModules(): ModuleDefinition[] {
  return Object.values(MODULES).filter(m => m.category === ModuleCategory.CLOUD);
}

export function getModuleByFeatureFlag(flag: FeatureFlagKey): ModuleDefinition | undefined {
  return Object.values(MODULES).find(m => m.featureFlag === flag);
}

// Default feature flags for new tenants
export const DEFAULT_FEATURE_FLAGS: Record<FeatureFlagKey, boolean> = {
  // Homework - enabled by default
  homework: true,
};

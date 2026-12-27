import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi'
import { swaggerUI } from '@hono/swagger-ui'

// ============ REUSABLE SCHEMAS ============

const ErrorSchema = z.object({
  error: z.string(),
}).openapi('Error')

const UserSchema = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
  firstName: z.string().nullable(),
  lastName: z.string().nullable(),
  roles: z.array(z.string()),
  tenantId: z.string().uuid(),
}).openapi('User')

const AuthResponseSchema = z.object({
  message: z.string(),
  user: UserSchema,
  token: z.string(),
}).openapi('AuthResponse')

const MeResponseSchema = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
  firstName: z.string().nullable(),
  lastName: z.string().nullable(),
  avatarUrl: z.string().nullable(),
  roles: z.array(z.string()),
  tenantId: z.string().uuid(),
}).openapi('MeResponse')

const BrandingSchema = z.object({
  slug: z.string(),
  schoolName: z.string(),
  schoolTagline: z.string().nullable(),
  schoolIcon: z.string().nullable(),
  schoolLogo: z.string().nullable(),
  schoolLogoLight: z.string().nullable().optional(),
  publicRegistrationEnabled: z.boolean(),
  googleOauthEnabled: z.boolean().optional(),
}).openapi('Branding')

const CourseSchema = z.object({
  id: z.string().uuid(),
  title: z.string(),
  slug: z.string().nullable(),
  description: z.string().nullable(),
  coverImage: z.string().nullable(),
  isPublished: z.boolean(),
  isPublic: z.boolean(),
  lessonsCount: z.number(),
  sectionsCount: z.number(),
  enrolledCount: z.number(),
}).openapi('Course')

const LessonSummarySchema = z.object({
  id: z.string().uuid(),
  title: z.string(),
  slug: z.string().nullable(),
  position: z.number(),
}).openapi('LessonSummary')

const SectionSchema = z.object({
  id: z.string().uuid(),
  title: z.string(),
  position: z.number(),
  lessons: z.array(LessonSummarySchema),
}).openapi('Section')

const CourseDetailSchema = z.object({
  id: z.string().uuid(),
  title: z.string(),
  slug: z.string().nullable(),
  description: z.string().nullable(),
  coverImage: z.string().nullable(),
  sections: z.array(SectionSchema),
}).openapi('CourseDetail')

// ============ ROUTE DEFINITIONS ============

// --- Auth ---

const loginRoute = createRoute({
  method: 'post',
  path: '/auth/login',
  tags: ['Auth'],
  summary: 'Login with email and password',
  request: {
    body: {
      content: {
        'application/json': {
          schema: z.object({
            email: z.string().email(),
            password: z.string(),
            type: z.enum(['staff', 'student']).default('student'),
            locale: z.enum(['en', 'ru']).optional(),
          }),
        },
      },
    },
  },
  responses: {
    200: {
      description: 'Login successful',
      content: { 'application/json': { schema: AuthResponseSchema } },
    },
    401: {
      description: 'Invalid credentials',
      content: { 'application/json': { schema: ErrorSchema } },
    },
  },
})

const meRoute = createRoute({
  method: 'get',
  path: '/auth/me',
  tags: ['Auth'],
  summary: 'Get current authenticated user',
  security: [{ Bearer: [] }],
  responses: {
    200: {
      description: 'Current user info',
      content: { 'application/json': { schema: MeResponseSchema } },
    },
    401: {
      description: 'Unauthorized',
      content: { 'application/json': { schema: ErrorSchema } },
    },
  },
})

const staffRegisterRoute = createRoute({
  method: 'post',
  path: '/auth/staff/register',
  tags: ['Auth'],
  summary: 'Register a new staff member',
  description: 'First staff member becomes admin. Subsequent registrations get student role by default.',
  request: {
    body: {
      content: {
        'application/json': {
          schema: z.object({
            email: z.string().email(),
            password: z.string().min(10),
            firstName: z.string().optional(),
            lastName: z.string().optional(),
          }),
        },
      },
    },
  },
  responses: {
    201: {
      description: 'Staff created',
      content: { 'application/json': { schema: AuthResponseSchema } },
    },
    409: {
      description: 'Email already exists',
      content: { 'application/json': { schema: ErrorSchema } },
    },
  },
})

const studentRegisterRoute = createRoute({
  method: 'post',
  path: '/auth/student/register',
  tags: ['Auth'],
  summary: 'Register a new student',
  description: 'Creates student account and auto-enrolls in public courses. May require email verification.',
  request: {
    body: {
      content: {
        'application/json': {
          schema: z.object({
            email: z.string().email(),
            password: z.string().min(10),
            firstName: z.string().optional(),
            lastName: z.string().optional(),
          }),
        },
      },
    },
  },
  responses: {
    201: {
      description: 'Student created',
      content: { 'application/json': { schema: AuthResponseSchema } },
    },
    409: {
      description: 'Email already exists',
      content: { 'application/json': { schema: ErrorSchema } },
    },
  },
})

const forgotPasswordRoute = createRoute({
  method: 'post',
  path: '/auth/password/forgot',
  tags: ['Auth'],
  summary: 'Request password reset email',
  request: {
    body: {
      content: {
        'application/json': {
          schema: z.object({
            email: z.string().email(),
            type: z.enum(['staff', 'student']).default('student'),
          }),
        },
      },
    },
  },
  responses: {
    200: {
      description: 'Reset email sent (if account exists)',
      content: { 'application/json': { schema: z.object({ message: z.string() }) } },
    },
  },
})

const resetPasswordRoute = createRoute({
  method: 'post',
  path: '/auth/password/reset',
  tags: ['Auth'],
  summary: 'Reset password with token',
  request: {
    body: {
      content: {
        'application/json': {
          schema: z.object({
            token: z.string(),
            password: z.string().min(10),
            type: z.enum(['staff', 'student']).default('student'),
          }),
        },
      },
    },
  },
  responses: {
    200: {
      description: 'Password reset successful',
      content: { 'application/json': { schema: z.object({ message: z.string() }) } },
    },
    400: {
      description: 'Invalid or expired token',
      content: { 'application/json': { schema: ErrorSchema } },
    },
  },
})

const googleAuthorizeRoute = createRoute({
  method: 'get',
  path: '/auth/google/authorize',
  tags: ['Auth', 'OAuth'],
  summary: 'Get Google OAuth authorization URL',
  request: {
    query: z.object({
      type: z.enum(['staff', 'student']).default('student'),
    }),
  },
  responses: {
    200: {
      description: 'Authorization URL',
      content: { 'application/json': { schema: z.object({ url: z.string().url() }) } },
    },
    400: {
      description: 'Google OAuth not configured',
      content: { 'application/json': { schema: ErrorSchema } },
    },
  },
})

const systemStatusRoute = createRoute({
  method: 'get',
  path: '/auth/system-status',
  tags: ['System'],
  summary: 'Check if any staff is registered',
  responses: {
    200: {
      description: 'System status',
      content: { 'application/json': { schema: z.object({ isStaffRegistered: z.boolean() }) } },
    },
  },
})

// --- Public ---

const publicBrandingRoute = createRoute({
  method: 'get',
  path: '/public/branding',
  tags: ['Public'],
  summary: 'Get school branding, analytics, and chat widget config',
  description: 'No authentication required. Returns branding for the default tenant.',
  responses: {
    200: {
      description: 'Branding info',
      content: {
        'application/json': {
          schema: z.object({
            branding: BrandingSchema,
            analytics: z.object({
              googleAnalyticsId: z.string().nullable(),
              yandexMetrikaId: z.string().nullable(),
            }).optional(),
            chatWidget: z.object({ code: z.string().nullable() }).optional(),
            supportLinks: z.any().nullable().optional(),
          }),
        },
      },
    },
  },
})

const editionRoute = createRoute({
  method: 'get',
  path: '/edition',
  tags: ['System'],
  summary: 'Get edition info (community/cloud)',
  responses: {
    200: {
      description: 'Edition info',
      content: {
        'application/json': {
          schema: z.object({
            edition: z.enum(['community', 'cloud']),
            version: z.string(),
          }),
        },
      },
    },
  },
})

const healthRoute = createRoute({
  method: 'get',
  path: '/health',
  tags: ['System'],
  summary: 'Liveness probe (no auth, no database)',
  responses: {
    200: {
      description: 'Process is serving requests',
      content: {
        'application/json': {
          schema: z.object({
            status: z.literal('ok'),
            edition: z.enum(['community', 'cloud']),
            version: z.string(),
            buildId: z.string(),
          }),
        },
      },
    },
  },
})

const healthReadyRoute = createRoute({
  method: 'get',
  path: '/health/ready',
  tags: ['System'],
  summary: 'Readiness probe (checks the database)',
  responses: {
    200: {
      description: 'Dependencies reachable',
      content: {
        'application/json': {
          schema: z.object({
            status: z.literal('ready'),
            database: z.literal('up'),
          }),
        },
      },
    },
    503: {
      description: 'A dependency is unreachable',
      content: {
        'application/json': {
          schema: z.object({
            status: z.literal('not_ready'),
            database: z.literal('down'),
            error: z.string(),
          }),
        },
      },
    },
  },
})

// --- Curriculum (Student-facing) ---

const listCoursesRoute = createRoute({
  method: 'get',
  path: '/curriculum/courses',
  tags: ['Courses'],
  summary: 'List all active courses',
  security: [{ Bearer: [] }],
  responses: {
    200: {
      description: 'List of courses',
      content: {
        'application/json': {
          schema: z.object({ courses: z.array(CourseSchema) }),
        },
      },
    },
    401: {
      description: 'Unauthorized',
      content: { 'application/json': { schema: ErrorSchema } },
    },
  },
})

const getCourseRoute = createRoute({
  method: 'get',
  path: '/curriculum/courses/{courseId}',
  tags: ['Courses'],
  summary: 'Get course with sections and lessons',
  security: [{ Bearer: [] }],
  request: {
    params: z.object({ courseId: z.string().uuid() }),
  },
  responses: {
    200: {
      description: 'Course details',
      content: { 'application/json': { schema: CourseDetailSchema } },
    },
    404: {
      description: 'Course not found',
      content: { 'application/json': { schema: ErrorSchema } },
    },
  },
})

const resolveLessonRoute = createRoute({
  method: 'get',
  path: '/curriculum/lessons/resolve/{courseSlug}/{lessonSlug}',
  tags: ['Lessons'],
  summary: 'Resolve lesson by course and lesson slugs',
  security: [{ Bearer: [] }],
  request: {
    params: z.object({
      courseSlug: z.string(),
      lessonSlug: z.string(),
    }),
  },
  responses: {
    200: {
      description: 'Resolved lesson',
      content: {
        'application/json': {
          schema: z.object({
            lessonId: z.string().uuid(),
            courseSlug: z.string(),
            lessonSlug: z.string(),
          }),
        },
      },
    },
    404: {
      description: 'Lesson not found',
      content: { 'application/json': { schema: ErrorSchema } },
    },
  },
})

const getLessonRoute = createRoute({
  method: 'get',
  path: '/curriculum/lessons/{lessonId}',
  tags: ['Lessons'],
  summary: 'Get lesson content and progress',
  security: [{ Bearer: [] }],
  request: {
    params: z.object({ lessonId: z.string().uuid() }),
  },
  responses: {
    200: {
      description: 'Lesson with content blocks and progress',
      content: {
        'application/json': {
          schema: z.object({
            lesson: z.any(),
            progress: z.any().nullable(),
          }),
        },
      },
    },
    404: {
      description: 'Lesson not found',
      content: { 'application/json': { schema: ErrorSchema } },
    },
  },
})

// --- Editor: Courses CRUD ---

const editorListCoursesRoute = createRoute({
  method: 'get',
  path: '/editor/courses',
  tags: ['Editor: Courses'],
  summary: 'List all courses (editor view)',
  security: [{ Bearer: [] }],
  responses: {
    200: {
      description: 'Courses list with sections',
      content: { 'application/json': { schema: z.object({ courses: z.array(z.any()) }) } },
    },
  },
})

const editorCreateCourseRoute = createRoute({
  method: 'post',
  path: '/editor/courses',
  tags: ['Editor: Courses'],
  summary: 'Create a new course',
  security: [{ Bearer: [] }],
  request: {
    body: {
      content: {
        'application/json': {
          schema: z.object({
            title: z.string(),
            description: z.string().optional(),
            coverImage: z.string().url().nullable().optional(),
            isPublished: z.boolean().optional(),
            isPublic: z.boolean().optional(),
            professionId: z.string().uuid().nullable().optional(),
          }),
        },
      },
    },
  },
  responses: {
    201: {
      description: 'Course created',
      content: { 'application/json': { schema: z.any() } },
    },
  },
})

const editorUpdateCourseRoute = createRoute({
  method: 'patch',
  path: '/editor/courses/{id}',
  tags: ['Editor: Courses'],
  summary: 'Update a course',
  security: [{ Bearer: [] }],
  request: {
    params: z.object({ id: z.string().uuid() }),
    body: {
      content: {
        'application/json': {
          schema: z.object({
            title: z.string().optional(),
            description: z.string().optional(),
            coverImage: z.string().url().nullable().optional(),
            isPublished: z.boolean().optional(),
            isPublic: z.boolean().optional(),
            position: z.number().optional(),
          }),
        },
      },
    },
  },
  responses: {
    200: { description: 'Course updated', content: { 'application/json': { schema: z.any() } } },
    404: { description: 'Course not found', content: { 'application/json': { schema: ErrorSchema } } },
  },
})

const editorDeleteCourseRoute = createRoute({
  method: 'delete',
  path: '/editor/courses/{id}',
  tags: ['Editor: Courses'],
  summary: 'Delete a course',
  security: [{ Bearer: [] }],
  request: { params: z.object({ id: z.string().uuid() }) },
  responses: {
    200: { description: 'Course deleted', content: { 'application/json': { schema: z.object({ message: z.string() }) } } },
    404: { description: 'Course not found', content: { 'application/json': { schema: ErrorSchema } } },
  },
})

// --- Editor: Sections CRUD ---

const editorListSectionsRoute = createRoute({
  method: 'get',
  path: '/editor/sections',
  tags: ['Editor: Sections'],
  summary: 'List sections (optionally filter by courseId)',
  security: [{ Bearer: [] }],
  request: { query: z.object({ courseId: z.string().uuid().optional() }) },
  responses: {
    200: { description: 'Sections list', content: { 'application/json': { schema: z.object({ sections: z.array(z.any()) }) } } },
  },
})

const editorCreateSectionRoute = createRoute({
  method: 'post',
  path: '/editor/sections',
  tags: ['Editor: Sections'],
  summary: 'Create a new section',
  security: [{ Bearer: [] }],
  request: {
    body: {
      content: {
        'application/json': {
          schema: z.object({
            title: z.string(),
            courseId: z.string().uuid(),
          }),
        },
      },
    },
  },
  responses: {
    201: { description: 'Section created', content: { 'application/json': { schema: z.any() } } },
  },
})

const editorUpdateSectionRoute = createRoute({
  method: 'patch',
  path: '/editor/sections/{id}',
  tags: ['Editor: Sections'],
  summary: 'Update a section',
  security: [{ Bearer: [] }],
  request: {
    params: z.object({ id: z.string().uuid() }),
    body: {
      content: {
        'application/json': {
          schema: z.object({
            title: z.string().optional(),
            position: z.number().optional(),
          }),
        },
      },
    },
  },
  responses: {
    200: { description: 'Section updated', content: { 'application/json': { schema: z.any() } } },
    404: { description: 'Section not found', content: { 'application/json': { schema: ErrorSchema } } },
  },
})

const editorDeleteSectionRoute = createRoute({
  method: 'delete',
  path: '/editor/sections/{id}',
  tags: ['Editor: Sections'],
  summary: 'Delete a section and its lessons',
  security: [{ Bearer: [] }],
  request: { params: z.object({ id: z.string().uuid() }) },
  responses: {
    200: { description: 'Section deleted', content: { 'application/json': { schema: z.object({ message: z.string() }) } } },
    404: { description: 'Section not found', content: { 'application/json': { schema: ErrorSchema } } },
  },
})

// --- Editor: Lessons CRUD ---

const editorListLessonsRoute = createRoute({
  method: 'get',
  path: '/editor/lessons',
  tags: ['Editor: Lessons'],
  summary: 'List lessons (optionally filter by sectionId)',
  security: [{ Bearer: [] }],
  request: { query: z.object({ sectionId: z.string().uuid().optional() }) },
  responses: {
    200: { description: 'Lessons list', content: { 'application/json': { schema: z.object({ lessons: z.array(z.any()) }) } } },
  },
})

const editorCreateLessonRoute = createRoute({
  method: 'post',
  path: '/editor/lessons',
  tags: ['Editor: Lessons'],
  summary: 'Create a new lesson',
  security: [{ Bearer: [] }],
  request: {
    body: {
      content: {
        'application/json': {
          schema: z.object({
            title: z.string(),
            sectionId: z.string().uuid(),
            type: z.enum(['lesson', 'quiz', 'assignment']).optional(),
          }),
        },
      },
    },
  },
  responses: {
    201: { description: 'Lesson created', content: { 'application/json': { schema: z.any() } } },
  },
})

const editorUpdateLessonRoute = createRoute({
  method: 'patch',
  path: '/editor/lessons/{id}',
  tags: ['Editor: Lessons'],
  summary: 'Update a lesson',
  security: [{ Bearer: [] }],
  request: {
    params: z.object({ id: z.string().uuid() }),
    body: {
      content: {
        'application/json': {
          schema: z.object({
            title: z.string().optional(),
            position: z.number().optional(),
            sectionId: z.string().uuid().optional(),
            isActive: z.boolean().optional(),
          }),
        },
      },
    },
  },
  responses: {
    200: { description: 'Lesson updated', content: { 'application/json': { schema: z.any() } } },
    404: { description: 'Lesson not found', content: { 'application/json': { schema: ErrorSchema } } },
  },
})

const editorDeleteLessonRoute = createRoute({
  method: 'delete',
  path: '/editor/lessons/{id}',
  tags: ['Editor: Lessons'],
  summary: 'Delete a lesson',
  security: [{ Bearer: [] }],
  request: { params: z.object({ id: z.string().uuid() }) },
  responses: {
    200: { description: 'Lesson deleted', content: { 'application/json': { schema: z.object({ message: z.string() }) } } },
    404: { description: 'Lesson not found', content: { 'application/json': { schema: ErrorSchema } } },
  },
})

// --- Editor: Content Blocks ---

const editorListContentBlocksRoute = createRoute({
  method: 'get',
  path: '/editor/lessons/{lessonId}/content-blocks',
  tags: ['Editor: Content Blocks'],
  summary: 'List content blocks for a lesson',
  security: [{ Bearer: [] }],
  request: { params: z.object({ lessonId: z.string().uuid() }) },
  responses: {
    200: { description: 'Content blocks list', content: { 'application/json': { schema: z.object({ contentBlocks: z.array(z.any()) }) } } },
  },
})

const editorCreateContentBlockRoute = createRoute({
  method: 'post',
  path: '/editor/lessons/{lessonId}/content-blocks',
  tags: ['Editor: Content Blocks'],
  summary: 'Add a content block to a lesson',
  security: [{ Bearer: [] }],
  request: {
    params: z.object({ lessonId: z.string().uuid() }),
    body: {
      content: {
        'application/json': {
          schema: z.object({
            type: z.string(),
            content: z.any().optional(),
            position: z.number().optional(),
          }),
        },
      },
    },
  },
  responses: {
    201: { description: 'Content block created', content: { 'application/json': { schema: z.any() } } },
  },
})

const editorUpdateContentBlockRoute = createRoute({
  method: 'patch',
  path: '/editor/content-blocks/{id}',
  tags: ['Editor: Content Blocks'],
  summary: 'Update a content block',
  security: [{ Bearer: [] }],
  request: {
    params: z.object({ id: z.string().uuid() }),
    body: {
      content: {
        'application/json': {
          schema: z.object({
            content: z.any().optional(),
            position: z.number().optional(),
          }),
        },
      },
    },
  },
  responses: {
    200: { description: 'Content block updated', content: { 'application/json': { schema: z.any() } } },
    404: { description: 'Content block not found', content: { 'application/json': { schema: ErrorSchema } } },
  },
})

const editorDeleteContentBlockRoute = createRoute({
  method: 'delete',
  path: '/editor/content-blocks/{id}',
  tags: ['Editor: Content Blocks'],
  summary: 'Delete a content block',
  security: [{ Bearer: [] }],
  request: { params: z.object({ id: z.string().uuid() }) },
  responses: {
    200: { description: 'Content block deleted', content: { 'application/json': { schema: z.object({ message: z.string() }) } } },
    404: { description: 'Content block not found', content: { 'application/json': { schema: ErrorSchema } } },
  },
})

const editorBulkUpdateContentBlocksRoute = createRoute({
  method: 'put',
  path: '/editor/lessons/{lessonId}/content-blocks',
  tags: ['Editor: Content Blocks'],
  summary: 'Bulk update/reorder content blocks for a lesson',
  security: [{ Bearer: [] }],
  request: {
    params: z.object({ lessonId: z.string().uuid() }),
    body: {
      content: {
        'application/json': {
          schema: z.object({
            contentBlocks: z.array(z.object({
              id: z.string().uuid(),
              position: z.number(),
              content: z.any().optional(),
            })),
          }),
        },
      },
    },
  },
  responses: {
    200: { description: 'Content blocks updated', content: { 'application/json': { schema: z.object({ message: z.string() }) } } },
  },
})

// --- Editor: Enrollments ---

const editorListEnrollmentsRoute = createRoute({
  method: 'get',
  path: '/editor/enrollments',
  tags: ['Editor: Enrollments'],
  summary: 'List enrollments (filter by courseId or studentId)',
  security: [{ Bearer: [] }],
  request: {
    query: z.object({
      courseId: z.string().uuid().optional(),
      studentId: z.string().uuid().optional(),
    }),
  },
  responses: {
    200: { description: 'Enrollments list', content: { 'application/json': { schema: z.object({ enrollments: z.array(z.any()) }) } } },
  },
})

const editorCreateEnrollmentRoute = createRoute({
  method: 'post',
  path: '/editor/enrollments',
  tags: ['Editor: Enrollments'],
  summary: 'Enroll a student in a course',
  security: [{ Bearer: [] }],
  request: {
    body: {
      content: {
        'application/json': {
          schema: z.object({
            studentId: z.string().uuid(),
            courseId: z.string().uuid(),
          }),
        },
      },
    },
  },
  responses: {
    201: { description: 'Enrollment created', content: { 'application/json': { schema: z.any() } } },
    409: { description: 'Already enrolled', content: { 'application/json': { schema: ErrorSchema } } },
  },
})

const editorDeleteEnrollmentRoute = createRoute({
  method: 'delete',
  path: '/editor/enrollments/{studentId}/{courseId}',
  tags: ['Editor: Enrollments'],
  summary: 'Unenroll a student from a course',
  security: [{ Bearer: [] }],
  request: {
    params: z.object({
      studentId: z.string().uuid(),
      courseId: z.string().uuid(),
    }),
  },
  responses: {
    200: { description: 'Enrollment deleted', content: { 'application/json': { schema: z.object({ message: z.string() }) } } },
    404: { description: 'Enrollment not found', content: { 'application/json': { schema: ErrorSchema } } },
  },
})

// --- Students Management ---

const listStudentsRoute = createRoute({
  method: 'get',
  path: '/curriculum/students',
  tags: ['Students'],
  summary: 'List students with pagination',
  security: [{ Bearer: [] }],
  request: {
    query: z.object({
      page: z.string().optional(),
      limit: z.string().optional(),
      search: z.string().optional(),
      courseId: z.string().uuid().optional(),
      status: z.enum(['active', 'inactive']).optional(),
    }),
  },
  responses: {
    200: {
      description: 'Students list',
      content: {
        'application/json': {
          schema: z.object({
            students: z.array(z.object({
              id: z.string().uuid(),
              email: z.string().email(),
              firstName: z.string().nullable(),
              lastName: z.string().nullable(),
              avatarUrl: z.string().nullable(),
              status: z.string(),
              createdAt: z.string(),
            })),
            total: z.number(),
            page: z.number(),
            limit: z.number(),
          }),
        },
      },
    },
  },
})

const getStudentRoute = createRoute({
  method: 'get',
  path: '/curriculum/students/{studentId}',
  tags: ['Students'],
  summary: 'Get student details with enrollments and progress',
  security: [{ Bearer: [] }],
  request: { params: z.object({ studentId: z.string().uuid() }) },
  responses: {
    200: { description: 'Student details', content: { 'application/json': { schema: z.any() } } },
    404: { description: 'Student not found', content: { 'application/json': { schema: ErrorSchema } } },
  },
})

const updateStudentRoute = createRoute({
  method: 'patch',
  path: '/curriculum/students/{studentId}',
  tags: ['Students'],
  summary: 'Update student info or status',
  security: [{ Bearer: [] }],
  request: {
    params: z.object({ studentId: z.string().uuid() }),
    body: {
      content: {
        'application/json': {
          schema: z.object({
            firstName: z.string().optional(),
            lastName: z.string().optional(),
            status: z.enum(['active', 'inactive']).optional(),
          }),
        },
      },
    },
  },
  responses: {
    200: { description: 'Student updated', content: { 'application/json': { schema: z.any() } } },
    404: { description: 'Student not found', content: { 'application/json': { schema: ErrorSchema } } },
  },
})

const batchEnrollRoute = createRoute({
  method: 'post',
  path: '/curriculum/students/batch/enroll',
  tags: ['Students'],
  summary: 'Batch enroll students in courses',
  security: [{ Bearer: [] }],
  request: {
    body: {
      content: {
        'application/json': {
          schema: z.object({
            studentIds: z.array(z.string().uuid()),
            courseIds: z.array(z.string().uuid()),
          }),
        },
      },
    },
  },
  responses: {
    200: { description: 'Batch enrollment completed', content: { 'application/json': { schema: z.object({ message: z.string(), enrolled: z.number() }) } } },
  },
})

const batchUnenrollRoute = createRoute({
  method: 'post',
  path: '/curriculum/students/batch/unenroll',
  tags: ['Students'],
  summary: 'Batch unenroll students from courses',
  security: [{ Bearer: [] }],
  request: {
    body: {
      content: {
        'application/json': {
          schema: z.object({
            studentIds: z.array(z.string().uuid()),
            courseIds: z.array(z.string().uuid()),
          }),
        },
      },
    },
  },
  responses: {
    200: { description: 'Batch unenrollment completed', content: { 'application/json': { schema: z.object({ message: z.string(), unenrolled: z.number() }) } } },
  },
})

// --- Lesson Progress ---

const saveLessonProgressRoute = createRoute({
  method: 'post',
  path: '/curriculum/lessons/{lessonId}/progress',
  tags: ['Lessons'],
  summary: 'Save lesson progress (quiz answers, block completions)',
  security: [{ Bearer: [] }],
  request: {
    params: z.object({ lessonId: z.string().uuid() }),
    body: {
      content: {
        'application/json': {
          schema: z.object({
            completedBlocks: z.array(z.string().uuid()).optional(),
            quizAnswers: z.record(z.string(), z.any()).optional(),
            isCompleted: z.boolean().optional(),
          }),
        },
      },
    },
  },
  responses: {
    200: { description: 'Progress saved', content: { 'application/json': { schema: z.any() } } },
  },
})

const getLessonProgressRoute = createRoute({
  method: 'get',
  path: '/curriculum/lessons/{lessonId}/progress',
  tags: ['Lessons'],
  summary: 'Get lesson progress for current user',
  security: [{ Bearer: [] }],
  request: { params: z.object({ lessonId: z.string().uuid() }) },
  responses: {
    200: { description: 'Lesson progress', content: { 'application/json': { schema: z.any() } } },
  },
})

// --- Assignments ---

const listStudentAssignmentsRoute = createRoute({
  method: 'get',
  path: '/curriculum/assignments/student',
  tags: ['Assignments'],
  summary: 'List assignments for current student',
  security: [{ Bearer: [] }],
  request: {
    query: z.object({
      status: z.enum(['waiting', 'on_review', 'rework', 'passed', 'failed']).optional(),
      page: z.string().optional(),
      limit: z.string().optional(),
    }),
  },
  responses: {
    200: { description: 'Student assignments', content: { 'application/json': { schema: z.any() } } },
  },
})

const listReviewerAssignmentsRoute = createRoute({
  method: 'get',
  path: '/curriculum/assignments/reviewer',
  tags: ['Assignments'],
  summary: 'List assignments for review (teacher/admin)',
  security: [{ Bearer: [] }],
  request: {
    query: z.object({
      status: z.enum(['waiting', 'on_review', 'rework', 'passed', 'failed']).optional(),
      courseId: z.string().uuid().optional(),
      page: z.string().optional(),
      limit: z.string().optional(),
    }),
  },
  responses: {
    200: { description: 'Reviewer assignments', content: { 'application/json': { schema: z.any() } } },
  },
})

const submitAssignmentRoute = createRoute({
  method: 'post',
  path: '/curriculum/assignments',
  tags: ['Assignments'],
  summary: 'Submit an assignment',
  security: [{ Bearer: [] }],
  request: {
    body: {
      content: {
        'application/json': {
          schema: z.object({
            projectId: z.number(),
            content: z.string(),
            aiFeedback: z.string().optional(),
          }),
        },
      },
    },
  },
  responses: {
    201: { description: 'Assignment submitted', content: { 'application/json': { schema: z.any() } } },
  },
})

const reviewAssignmentRoute = createRoute({
  method: 'post',
  path: '/curriculum/assignments/{assignmentId}/review',
  tags: ['Assignments'],
  summary: 'Review an assignment (teacher/admin)',
  security: [{ Bearer: [] }],
  request: {
    params: z.object({ assignmentId: z.string().uuid() }),
    body: {
      content: {
        'application/json': {
          schema: z.object({
            score: z.number().min(0).max(100),
            comment: z.string().optional(),
          }),
        },
      },
    },
  },
  responses: {
    200: { description: 'Assignment reviewed', content: { 'application/json': { schema: z.any() } } },
  },
})

// --- Settings ---

const updateProfileRoute = createRoute({
  method: 'put',
  path: '/settings/profile',
  tags: ['Settings'],
  summary: 'Update user profile',
  security: [{ Bearer: [] }],
  request: {
    body: {
      content: {
        'application/json': {
          schema: z.object({
            firstName: z.string().max(100).optional(),
            lastName: z.string().max(100).optional(),
            avatarUrl: z.string().url().nullable().optional(),
          }),
        },
      },
    },
  },
  responses: {
    200: {
      description: 'Profile updated',
      content: { 'application/json': { schema: z.object({ message: z.string() }) } },
    },
  },
})

const getBrandingRoute = createRoute({
  method: 'get',
  path: '/settings/branding',
  tags: ['Settings'],
  summary: 'Get school branding (authenticated)',
  security: [{ Bearer: [] }],
  responses: {
    200: {
      description: 'Branding settings',
      content: {
        'application/json': {
          schema: z.object({ branding: BrandingSchema }),
        },
      },
    },
  },
})

// ============ OPENAPI APP ============

export function createOpenAPIDoc(): OpenAPIHono {
  const api = new OpenAPIHono()

  // Register all routes as documentation-only (no handlers — actual handlers are on the main app)
  const docRoutes = [
    loginRoute,
    meRoute,
    staffRegisterRoute,
    studentRegisterRoute,
    forgotPasswordRoute,
    resetPasswordRoute,
    googleAuthorizeRoute,
    systemStatusRoute,
    publicBrandingRoute,
    editionRoute,
    healthRoute,
    healthReadyRoute,
    listCoursesRoute,
    getCourseRoute,
    resolveLessonRoute,
    getLessonRoute,
    updateProfileRoute,
    getBrandingRoute,
    // Editor CRUDs
    editorListCoursesRoute,
    editorCreateCourseRoute,
    editorUpdateCourseRoute,
    editorDeleteCourseRoute,
    editorListSectionsRoute,
    editorCreateSectionRoute,
    editorUpdateSectionRoute,
    editorDeleteSectionRoute,
    editorListLessonsRoute,
    editorCreateLessonRoute,
    editorUpdateLessonRoute,
    editorDeleteLessonRoute,
    editorListContentBlocksRoute,
    editorCreateContentBlockRoute,
    editorUpdateContentBlockRoute,
    editorDeleteContentBlockRoute,
    editorBulkUpdateContentBlocksRoute,
    editorListEnrollmentsRoute,
    editorCreateEnrollmentRoute,
    editorDeleteEnrollmentRoute,
    // Students
    listStudentsRoute,
    getStudentRoute,
    updateStudentRoute,
    batchEnrollRoute,
    batchUnenrollRoute,
    // Lesson progress
    saveLessonProgressRoute,
    getLessonProgressRoute,
    // Assignments
    listStudentAssignmentsRoute,
    listReviewerAssignmentsRoute,
    submitAssignmentRoute,
    reviewAssignmentRoute,
  ]

  for (const route of docRoutes) {
    // Register with a pass-through handler (never called — these paths are handled by main app)
    api.openapi(route, ((c: any) => c.json({})) as any)
  }

  // Generate OpenAPI JSON spec
  api.doc('/doc', {
    openapi: '3.1.0',
    info: {
      title: 'CosmicLMS API',
      version: '1.0.0',
      description: 'API documentation for CosmicLMS — an open-source Learning Management System.',
    },
    servers: [
      { url: '/', description: 'Current server' },
    ],
    security: [],
  })

  // Register security scheme
  api.openAPIRegistry.registerComponent('securitySchemes', 'Bearer', {
    type: 'http',
    scheme: 'bearer',
    bearerFormat: 'JWT',
    description: 'JWT token from /auth/login or /auth/*/register',
  })

  // Swagger UI
  api.get('/docs', swaggerUI({ url: '/doc' }))

  return api
}

import { Hono } from "hono";
import { prisma } from "../../lib/prisma";
import { UserContext } from "../../types/hono";
import { handleError, parseId, getStudentIdForUser } from "./utils";

type AuthContext = { Variables: { user: UserContext } };

// Graph layout constants
const GRAPH_LAYOUT = {
  COURSE_GAP: 375,           // Vertical gap between courses
  BASE_X_SPACING: 200,       // Horizontal spacing between lessons in same course
  INTER_SECTION_X_SPACING: 300, // Extra horizontal spacing between sections within same course
  INTER_COURSE_X_SPACING: 400, // Horizontal spacing when transitioning between courses
  SIDE_Y_OFFSET: 150,        // Vertical offset for side branches
  SIDE_X_OFFSET: 100,        // Horizontal offset for side branches
  CENTER_Y: 400,             // Default Y center position
  DEFAULT_X: 100,            // Default X position for orphan nodes
} as const;

const app = new Hono<AuthContext>();

// ============================================
// Types
// ============================================

interface LessonWithPosition {
  lessonId: number;
  lessonTitle: string;
  sectionId: number;
  sectionTitle: string;
  sectionPosition: number;
  courseId: number;
  courseTitle: string;
  coursePosition: number;
  lessonPosition: number;
  arithmeticPosition: number;
}

interface GraphPosition {
  x: number;
  y: number;
}

// ============================================
// Career Graph Data (consolidated endpoint)
// ============================================

app.get("/professions/:professionId/data", async (c) => {
  try {
    const user = c.get("user");
    const professionId = parseId(c.req.param("professionId"));

    // Verify profession belongs to tenant
    const profession = await prisma.profession.findUnique({
      where: { id: professionId },
    });

    if (!profession || profession.tenantId !== user.tenantId) {
      return c.json({ error: "Profession not found" }, 404);
    }

    // Get student ID for progress tracking
    const studentId = await getStudentIdForUser(user);

    // Fetch all career path nodes with lesson data
    const nodes = await prisma.careerPathNode.findMany({
      where: { professionId },
      include: {
        lesson: {
          include: {
            section: {
              include: {
                course: true,
              },
            },
          },
        },
      },
      orderBy: { xPosition: "asc" },
    });

    // Fetch lesson relationships for this profession's lessons (all types)
    const lessonIds = nodes.map((n: { lessonId: number }) => n.lessonId);
    const relationships = await prisma.lessonRelationship.findMany({
      where: {
        sourceLessonId: { in: lessonIds },
        targetLessonId: { in: lessonIds },
      },
    });

    // Fetch user progress if student ID available
    let userProgress: Record<
      number,
      { status: string; completedAt: Date | null }
    > = {};
    let completedLessons: Record<number, boolean> = {};

    if (studentId) {
      const progress = await prisma.userProgress.findMany({
        where: {
          studentId,
          lessonId: { in: lessonIds },
        },
      });

      for (const p of progress) {
        userProgress[p.lessonId] = {
          status: p.status,
          completedAt: p.completedAt,
        };
        completedLessons[p.lessonId] = p.status === "completed";
      }
    }

    // Build lesson titles and section titles maps
    const lessonTitles: Record<number, string> = {};
    const sectionTitles: Record<number, string> = {};
    const lessonModuleMapping: Record<
      number,
      { moduleId: number; sectionId: number }
    > = {};

    for (const node of nodes) {
      lessonTitles[node.lessonId] = node.lesson.title;
      sectionTitles[node.lesson.section.id] = node.lesson.section.title;
      lessonModuleMapping[node.lessonId] = {
        moduleId: node.lesson.section.course.id,
        sectionId: node.lesson.section.id,
      };
    }

    // Calculate module progress - use single query instead of N+1
    const courseIds = Array.from(
      new Set(
        nodes.map((n: (typeof nodes)[number]) => n.lesson.section.course.id),
      ),
    );

    const courses = await prisma.course.findMany({
      where: { id: { in: courseIds } },
      include: {
        sections: {
          where: { isActive: true },
          include: {
            lessons: {
              where: { isActive: true },
            },
          },
        },
      },
    });

    // Fetch enrollments for this student to determine course access
    // Admins and teachers have access to all courses
    const isStaff = user.roles.includes('admin') || user.roles.includes('teacher');
    let enrolledCourseIds: Set<number> = new Set();

    if (isStaff) {
      // Staff members have access to all courses
      enrolledCourseIds = new Set(courseIds);
    } else if (studentId) {
      const enrollments = await prisma.enrollment.findMany({
        where: {
          studentId,
          courseId: { in: courseIds },
          status: { in: ['active', 'completed'] },
        },
        select: { courseId: true },
      });
      enrolledCourseIds = new Set(enrollments.map(e => e.courseId));
    }

    const moduleProgress = courses.map((course) => {
      const allLessons = course.sections.flatMap(
        (s: (typeof course.sections)[number]) => s.lessons,
      );
      const totalLessons = allLessons.length;
      const completedCount = studentId
        ? allLessons.filter((l: { id: number }) => completedLessons[l.id])
            .length
        : 0;

      return {
        id: course.id,
        name: course.title,
        total: totalLessons,
        completed: completedCount,
        percentage:
          totalLessons > 0
            ? Math.round((completedCount / totalLessons) * 100)
            : 0,
        position: course.position,
        isEnrolled: enrolledCourseIds.has(course.id),
      };
    });

    // Transform nodes for response
    const responseNodes = nodes.map((node: (typeof nodes)[number]) => ({
      id: node.id,
      lessonId: node.lessonId,
      xPosition: node.xPosition,
      yPosition: node.yPosition,
      customIconPath: node.customIconPath,
      lessonTitle: node.lesson.title,
      moduleId: node.lesson.section.course.id,
      sectionId: node.lesson.section.id,
      completed: completedLessons[node.lessonId] || false,
      isActive: node.lesson.isActive,
    }));

    // Transform relationships for response
    const responseRelationships = relationships.map(
      (rel: (typeof relationships)[number]) => ({
        sourceUnitId: rel.sourceLessonId,
        targetUnitId: rel.targetLessonId,
        relationshipType: rel.relationshipType,
      }),
    );

    // Count total active lessons to detect missing nodes
    const totalActiveLessons = await prisma.lesson.count({
      where: {
        isActive: true,
        section: {
          isActive: true,
          course: {
            isActive: true,
            professionId,
            tenantId: user.tenantId,
          },
        },
      },
    });

    const missingLessonsCount = Math.max(0, totalActiveLessons - nodes.length);

    return c.json({
      nodes: responseNodes,
      relationships: responseRelationships,
      lessonTitles,
      sectionTitles,
      lessonModuleMapping,
      userProgress,
      moduleProgress: moduleProgress.filter(Boolean),
      completedLessons,
      professionName: profession.title,
      totalActiveLessons,
      missingLessonsCount,
    });
  } catch (error) {
    return handleError(c, error);
  }
});

// ============================================
// Generate Career Path
// ============================================

app.post("/professions/:professionId/generate", async (c) => {
  try {
    const user = c.get("user");
    const professionId = parseId(c.req.param("professionId"));

    // Only admins and teachers can generate paths
    if (!user.roles.includes("admin") && !user.roles.includes("teacher")) {
      return c.json({ error: "Forbidden" }, 403);
    }

    // Verify profession belongs to tenant
    const profession = await prisma.profession.findUnique({
      where: { id: professionId },
    });

    if (!profession || profession.tenantId !== user.tenantId) {
      return c.json({ error: "Profession not found" }, 404);
    }

    // Get all lessons with their arithmetic positions
    const lessonsWithPositions = await getLessonsWithArithmeticPositions(
      professionId,
      user.tenantId,
    );

    if (lessonsWithPositions.length === 0) {
      return c.json({
        professionId,
        createdRelationships: 0,
        createdNodes: 0,
        message: "No active lessons found for this profession",
      });
    }

    // Clear existing data
    await prisma.careerPathNode.deleteMany({ where: { professionId } });

    // Create sequential relationships within courses (preserves existing manual connections)
    const createdRelationships = await createSequentialRelationships(
      lessonsWithPositions,
      user.tenantId,
    );

    // Calculate positions and create nodes
    const positions = await calculateGraphPositions(
      lessonsWithPositions,
      user.tenantId,
    );

    const nodesData = lessonsWithPositions.map((lesson) => ({
      professionId,
      lessonId: lesson.lessonId,
      xPosition: positions[lesson.lessonId]?.x || 100,
      yPosition: positions[lesson.lessonId]?.y || 300,
    }));

    await prisma.careerPathNode.createMany({ data: nodesData });

    return c.json({
      professionId,
      createdRelationships,
      createdNodes: nodesData.length,
      totalLessons: lessonsWithPositions.length,
    });
  } catch (error) {
    return handleError(c, error);
  }
});

// ============================================
// Clear Career Path
// ============================================

app.post("/professions/:professionId/clear", async (c) => {
  try {
    const user = c.get("user");
    const professionId = parseId(c.req.param("professionId"));

    // Only admins can clear paths
    if (!user.roles.includes("admin")) {
      return c.json({ error: "Forbidden" }, 403);
    }

    // Verify profession belongs to tenant
    const profession = await prisma.profession.findUnique({
      where: { id: professionId },
    });

    if (!profession || profession.tenantId !== user.tenantId) {
      return c.json({ error: "Profession not found" }, 404);
    }

    // Get lesson IDs for this profession
    const nodes = await prisma.careerPathNode.findMany({
      where: { professionId },
      select: { lessonId: true },
    });
    const lessonIds = nodes.map((n: { lessonId: number }) => n.lessonId);

    // Delete ALL relationships (next, branch, optional, etc.)
    const deletedRelationships = await prisma.lessonRelationship.deleteMany({
      where: {
        OR: [
          { sourceLessonId: { in: lessonIds } },
          { targetLessonId: { in: lessonIds } },
        ],
      },
    });

    // Delete nodes
    const deletedNodes = await prisma.careerPathNode.deleteMany({
      where: { professionId },
    });

    return c.json({
      professionId,
      deletedNodes: deletedNodes.count,
      deletedRelationships: deletedRelationships.count,
      message: "Career path cleared successfully",
    });
  } catch (error) {
    return handleError(c, error);
  }
});

// ============================================
// Recalculate Positions Only (keep relationships)
// ============================================

app.post("/professions/:professionId/recalculate-positions", async (c) => {
  try {
    const user = c.get("user");
    const professionId = parseId(c.req.param("professionId"));

    // Only admins and teachers can recalculate
    if (!user.roles.includes("admin") && !user.roles.includes("teacher")) {
      return c.json({ error: "Forbidden" }, 403);
    }

    // Verify profession belongs to tenant
    const profession = await prisma.profession.findUnique({
      where: { id: professionId },
    });

    if (!profession || profession.tenantId !== user.tenantId) {
      return c.json({ error: "Profession not found" }, 404);
    }

    // Get existing nodes
    const existingNodes = await prisma.careerPathNode.findMany({
      where: { professionId },
      include: {
        lesson: {
          include: {
            section: {
              include: {
                course: true,
              },
            },
          },
        },
      },
    });

    if (existingNodes.length === 0) {
      return c.json({
        error: "No nodes found. Generate a career path first.",
      }, 400);
    }

    // Build lesson data for position calculation
    const lessonsWithPositions: LessonWithPosition[] = existingNodes.map(
      (node, index) => ({
        lessonId: node.lessonId,
        lessonTitle: node.lesson.title,
        sectionId: node.lesson.section.id,
        sectionTitle: node.lesson.section.title,
        sectionPosition: node.lesson.section.position,
        courseId: node.lesson.section.course.id,
        courseTitle: node.lesson.section.course.title,
        coursePosition: node.lesson.section.course.position,
        lessonPosition: node.lesson.position,
        arithmeticPosition: index + 1,
      }),
    );

    // Calculate new positions based on current relationships
    const positions = await calculateGraphPositions(
      lessonsWithPositions,
      user.tenantId,
    );

    // Update node positions
    const updates = await Promise.all(
      existingNodes.map(async (node) => {
        const newPos = positions[node.lessonId];
        if (!newPos) return null;

        return prisma.careerPathNode.update({
          where: { id: node.id },
          data: {
            xPosition: newPos.x,
            yPosition: newPos.y,
          },
        });
      }),
    );

    return c.json({
      professionId,
      updatedNodes: updates.filter(Boolean).length,
      message: "Positions recalculated successfully",
    });
  } catch (error) {
    return handleError(c, error);
  }
});

// ============================================
// Preview Career Path (without creating)
// ============================================

app.get("/professions/:professionId/preview", async (c) => {
  try {
    const user = c.get("user");
    const professionId = parseId(c.req.param("professionId"));

    // Verify profession belongs to tenant
    const profession = await prisma.profession.findUnique({
      where: { id: professionId },
    });

    if (!profession || profession.tenantId !== user.tenantId) {
      return c.json({ error: "Profession not found" }, 404);
    }

    const lessonsWithPositions = await getLessonsWithArithmeticPositions(
      professionId,
      user.tenantId,
    );

    return c.json({
      professionId,
      totalLessons: lessonsWithPositions.length,
      lessons: lessonsWithPositions.map((l) => ({
        lessonId: l.lessonId,
        lessonTitle: l.lessonTitle,
        courseTitle: l.courseTitle,
        sectionTitle: l.sectionTitle,
        arithmeticPosition: l.arithmeticPosition,
      })),
    });
  } catch (error) {
    return handleError(c, error);
  }
});

// ============================================
// Course Relationships (module_next)
// ============================================

app.get("/professions/:professionId/course-relationships", async (c) => {
  try {
    const user = c.get("user");
    const professionId = parseId(c.req.param("professionId"));

    // Verify profession belongs to tenant
    const profession = await prisma.profession.findUnique({
      where: { id: professionId },
    });

    if (!profession || profession.tenantId !== user.tenantId) {
      return c.json({ error: "Profession not found" }, 404);
    }

    // Get course IDs for this profession
    const courses = await prisma.course.findMany({
      where: { professionId, isActive: true },
      select: { id: true, title: true, position: true },
    });
    const courseIds = courses.map((c: { id: number }) => c.id);

    const relationships = await prisma.courseRelationship.findMany({
      where: {
        sourceCourseId: { in: courseIds },
        targetCourseId: { in: courseIds },
      },
      include: {
        sourceCourse: { select: { id: true, title: true } },
        targetCourse: { select: { id: true, title: true } },
      },
    });

    return c.json({
      courses,
      relationships: relationships.map((r: (typeof relationships)[number]) => ({
        sourceCourseId: r.sourceCourseId,
        targetCourseId: r.targetCourseId,
        relationshipType: r.relationshipType,
        sourceCourseName: r.sourceCourse.title,
        targetCourseName: r.targetCourse.title,
      })),
    });
  } catch (error) {
    return handleError(c, error);
  }
});

app.post("/course-relationships", async (c) => {
  try {
    const user = c.get("user");
    const body = await c.req.json();

    // Only admins and teachers can create relationships
    if (!user.roles.includes("admin") && !user.roles.includes("teacher")) {
      return c.json({ error: "Forbidden" }, 403);
    }

    const {
      sourceCourseId,
      targetCourseId,
      relationshipType = "module_next",
    } = body;

    // Verify both courses belong to tenant
    const [sourceCourse, targetCourse] = await Promise.all([
      prisma.course.findUnique({ where: { id: sourceCourseId } }),
      prisma.course.findUnique({ where: { id: targetCourseId } }),
    ]);

    if (!sourceCourse || sourceCourse.tenantId !== user.tenantId) {
      return c.json({ error: "Source course not found" }, 404);
    }
    if (!targetCourse || targetCourse.tenantId !== user.tenantId) {
      return c.json({ error: "Target course not found" }, 404);
    }

    const relationship = await prisma.courseRelationship.upsert({
      where: {
        sourceCourseId_targetCourseId_relationshipType: {
          sourceCourseId,
          targetCourseId,
          relationshipType,
        },
      },
      create: { sourceCourseId, targetCourseId, relationshipType },
      update: {},
    });

    return c.json({ relationship }, 201);
  } catch (error) {
    return handleError(c, error);
  }
});

app.delete("/course-relationships", async (c) => {
  try {
    const user = c.get("user");
    const {
      sourceCourseId,
      targetCourseId,
      relationshipType = "module_next",
    } = await c.req.json();

    // Only admins can delete relationships
    if (!user.roles.includes("admin")) {
      return c.json({ error: "Forbidden" }, 403);
    }

    // Both ids come from the body: make sure they are this tenant's courses
    const ownCourses = await prisma.course.count({
      where: {
        id: { in: [Number(sourceCourseId), Number(targetCourseId)] },
        tenantId: user.tenantId,
      },
    });
    if (ownCourses !== 2) {
      return c.json({ error: "Course not found" }, 404);
    }

    await prisma.courseRelationship.delete({
      where: {
        sourceCourseId_targetCourseId_relationshipType: {
          sourceCourseId,
          targetCourseId,
          relationshipType,
        },
      },
    });

    return c.json({ message: "Relationship deleted" });
  } catch (error) {
    return handleError(c, error);
  }
});

// ============================================
// Lesson Relationships (for visual editor)
// ============================================

app.get("/professions/:professionId/lesson-relationships", async (c) => {
  try {
    const user = c.get("user");
    const professionId = parseId(c.req.param("professionId"));

    // Verify profession belongs to tenant
    const profession = await prisma.profession.findUnique({
      where: { id: professionId },
    });

    if (!profession || profession.tenantId !== user.tenantId) {
      return c.json({ error: "Profession not found" }, 404);
    }

    // Get lesson IDs for this profession
    const nodes = await prisma.careerPathNode.findMany({
      where: { professionId },
      select: { lessonId: true },
    });
    const lessonIds = nodes.map((n: { lessonId: number }) => n.lessonId);

    const relationships = await prisma.lessonRelationship.findMany({
      where: {
        sourceLessonId: { in: lessonIds },
        targetLessonId: { in: lessonIds },
      },
      include: {
        sourceLesson: { select: { id: true, title: true } },
        targetLesson: { select: { id: true, title: true } },
      },
    });

    return c.json({
      relationships: relationships.map((r: (typeof relationships)[number]) => ({
        sourceLessonId: r.sourceLessonId,
        targetLessonId: r.targetLessonId,
        relationshipType: r.relationshipType,
        sourceLessonTitle: r.sourceLesson.title,
        targetLessonTitle: r.targetLesson.title,
      })),
    });
  } catch (error) {
    return handleError(c, error);
  }
});

app.post("/lesson-relationships", async (c) => {
  try {
    const user = c.get("user");
    const body = await c.req.json();

    // Only admins and teachers can create relationships
    if (!user.roles.includes("admin") && !user.roles.includes("teacher")) {
      return c.json({ error: "Forbidden" }, 403);
    }

    const {
      sourceLessonId,
      targetLessonId,
      relationshipType = "next",
    } = body;

    // Validate relationship type
    const validTypes = ["next", "branch", "optional"];
    if (!validTypes.includes(relationshipType)) {
      return c.json({ error: "Invalid relationship type. Use: next, branch, or optional" }, 400);
    }

    // Verify both lessons exist and belong to tenant's courses
    const [sourceLesson, targetLesson] = await Promise.all([
      prisma.lesson.findUnique({
        where: { id: sourceLessonId },
        include: { section: { include: { course: true } } },
      }),
      prisma.lesson.findUnique({
        where: { id: targetLessonId },
        include: { section: { include: { course: true } } },
      }),
    ]);

    if (!sourceLesson || sourceLesson.section.course.tenantId !== user.tenantId) {
      return c.json({ error: "Source lesson not found" }, 404);
    }
    if (!targetLesson || targetLesson.section.course.tenantId !== user.tenantId) {
      return c.json({ error: "Target lesson not found" }, 404);
    }

    // Prevent self-referencing
    if (sourceLessonId === targetLessonId) {
      return c.json({ error: "Cannot create relationship to the same lesson" }, 400);
    }

    const relationship = await prisma.lessonRelationship.upsert({
      where: {
        sourceLessonId_targetLessonId_relationshipType: {
          sourceLessonId,
          targetLessonId,
          relationshipType,
        },
      },
      create: { sourceLessonId, targetLessonId, relationshipType },
      update: {},
    });

    return c.json({ relationship }, 201);
  } catch (error) {
    return handleError(c, error);
  }
});

app.delete("/lesson-relationships", async (c) => {
  try {
    const user = c.get("user");
    const {
      sourceLessonId,
      targetLessonId,
      relationshipType,
    } = await c.req.json();

    // Only admins and teachers can delete relationships
    if (!user.roles.includes("admin") && !user.roles.includes("teacher")) {
      return c.json({ error: "Forbidden" }, 403);
    }

    // Verify lesson belongs to tenant
    const sourceLesson = await prisma.lesson.findUnique({
      where: { id: sourceLessonId },
      include: { section: { include: { course: true } } },
    });

    if (!sourceLesson || sourceLesson.section.course.tenantId !== user.tenantId) {
      return c.json({ error: "Lesson not found" }, 404);
    }

    await prisma.lessonRelationship.delete({
      where: {
        sourceLessonId_targetLessonId_relationshipType: {
          sourceLessonId,
          targetLessonId,
          relationshipType,
        },
      },
    });

    return c.json({ message: "Relationship deleted" });
  } catch (error) {
    return handleError(c, error);
  }
});

// Batch create lesson relationships
app.post("/lesson-relationships/batch", async (c) => {
  try {
    const user = c.get("user");
    const { relationships } = await c.req.json();

    if (!user.roles.includes("admin") && !user.roles.includes("teacher")) {
      return c.json({ error: "Forbidden" }, 403);
    }

    if (!Array.isArray(relationships) || relationships.length === 0) {
      return c.json({ error: "relationships must be a non-empty array" }, 400);
    }

    const validTypes = ["next", "branch", "optional"];
    const errors: string[] = [];
    const validRelationships: { sourceLessonId: number; targetLessonId: number; relationshipType: string }[] = [];

    // Validate all relationships
    for (const rel of relationships) {
      if (!rel.sourceLessonId || !rel.targetLessonId) {
        errors.push(`Invalid relationship: missing sourceLessonId or targetLessonId`);
        continue;
      }
      if (rel.sourceLessonId === rel.targetLessonId) {
        errors.push(`Cannot create self-referencing relationship for lesson ${rel.sourceLessonId}`);
        continue;
      }
      if (!validTypes.includes(rel.relationshipType || "next")) {
        errors.push(`Invalid relationship type: ${rel.relationshipType}`);
        continue;
      }
      validRelationships.push({
        sourceLessonId: rel.sourceLessonId,
        targetLessonId: rel.targetLessonId,
        relationshipType: rel.relationshipType || "next",
      });
    }

    // Verify all lessons belong to tenant
    const lessonIds = [...new Set(validRelationships.flatMap(r => [r.sourceLessonId, r.targetLessonId]))];
    const lessons = await prisma.lesson.findMany({
      where: { id: { in: lessonIds } },
      include: { section: { include: { course: true } } },
    });

    const tenantLessonIds = new Set(
      lessons
        .filter(l => l.section.course.tenantId === user.tenantId)
        .map(l => l.id)
    );

    const authorizedRelationships = validRelationships.filter(
      r => tenantLessonIds.has(r.sourceLessonId) && tenantLessonIds.has(r.targetLessonId)
    );

    if (authorizedRelationships.length === 0) {
      return c.json({ error: "No valid relationships to create", errors }, 400);
    }

    // Batch create
    const result = await prisma.lessonRelationship.createMany({
      data: authorizedRelationships,
      skipDuplicates: true,
    });

    return c.json({ created: result.count, errors: errors.length > 0 ? errors : undefined }, 201);
  } catch (error) {
    return handleError(c, error);
  }
});

// Batch delete lesson relationships
app.delete("/lesson-relationships/batch", async (c) => {
  try {
    const user = c.get("user");
    const { relationships } = await c.req.json();

    if (!user.roles.includes("admin") && !user.roles.includes("teacher")) {
      return c.json({ error: "Forbidden" }, 403);
    }

    if (!Array.isArray(relationships) || relationships.length === 0) {
      return c.json({ error: "relationships must be a non-empty array" }, 400);
    }

    // Verify at least one lesson from each relationship belongs to tenant
    const lessonIds = [...new Set(relationships.flatMap((r: { sourceLessonId: number; targetLessonId: number }) => [r.sourceLessonId, r.targetLessonId]))];
    const lessons = await prisma.lesson.findMany({
      where: { id: { in: lessonIds } },
      include: { section: { include: { course: true } } },
    });

    const tenantLessonIds = new Set(
      lessons
        .filter(l => l.section.course.tenantId === user.tenantId)
        .map(l => l.id)
    );

    // Filter authorized relationships
    const authorizedRelationships = relationships.filter(
      (r: { sourceLessonId: number }) => tenantLessonIds.has(r.sourceLessonId)
    );

    if (authorizedRelationships.length === 0) {
      return c.json({ deleted: 0 });
    }

    // Build OR conditions for deleteMany
    const deleteConditions = authorizedRelationships.map((rel: { sourceLessonId: number; targetLessonId: number; relationshipType: string }) => ({
      sourceLessonId: rel.sourceLessonId,
      targetLessonId: rel.targetLessonId,
      relationshipType: rel.relationshipType,
    }));

    const result = await prisma.lessonRelationship.deleteMany({
      where: {
        OR: deleteConditions,
      },
    });

    return c.json({ deleted: result.count });
  } catch (error) {
    return handleError(c, error);
  }
});

// ============================================
// Node Management (positions and manual add/remove)
// ============================================

app.patch("/professions/:professionId/nodes", async (c) => {
  try {
    const user = c.get("user");
    const professionId = parseId(c.req.param("professionId"));
    const { nodes } = await c.req.json();

    // Only admins and teachers can update nodes
    if (!user.roles.includes("admin") && !user.roles.includes("teacher")) {
      return c.json({ error: "Forbidden" }, 403);
    }

    // Verify profession belongs to tenant
    const profession = await prisma.profession.findUnique({
      where: { id: professionId },
    });

    if (!profession || profession.tenantId !== user.tenantId) {
      return c.json({ error: "Profession not found" }, 404);
    }

    // Validate nodes array
    if (!Array.isArray(nodes)) {
      return c.json({ error: "nodes must be an array" }, 400);
    }

    // Batch update positions
    const updates = await Promise.all(
      nodes.map(async (node: { id: number; xPosition: number; yPosition: number }) => {
        return prisma.careerPathNode.update({
          where: {
            id: node.id,
            professionId, // Ensure node belongs to this profession
          },
          data: {
            xPosition: node.xPosition,
            yPosition: node.yPosition,
          },
        });
      }),
    );

    return c.json({ updated: updates.length });
  } catch (error) {
    return handleError(c, error);
  }
});

// Sync lesson positions in linear editor based on graph relationships
// After saving graph changes, this reorders lessons within each section
// so that branch/optional targets appear right after their source lesson
app.post("/professions/:professionId/sync-lesson-positions", async (c) => {
  try {
    const user = c.get("user");
    const professionId = parseId(c.req.param("professionId"));

    if (!user.roles.includes("admin") && !user.roles.includes("teacher")) {
      return c.json({ error: "Forbidden" }, 403);
    }

    const profession = await prisma.profession.findUnique({
      where: { id: professionId },
    });

    if (!profession || profession.tenantId !== user.tenantId) {
      return c.json({ error: "Profession not found" }, 404);
    }

    // Get all nodes for this profession with lesson/section info
    const nodes = await prisma.careerPathNode.findMany({
      where: { professionId },
      include: {
        lesson: {
          include: {
            section: true,
          },
        },
      },
    });

    if (nodes.length === 0) {
      return c.json({ updated: 0 });
    }

    const lessonIds = nodes.map((n) => n.lessonId);

    // Get all relationships between these lessons
    const relationships = await prisma.lessonRelationship.findMany({
      where: {
        sourceLessonId: { in: lessonIds },
        targetLessonId: { in: lessonIds },
      },
    });

    // Group lessons by section
    const sectionLessons: Record<number, { id: number; position: number }[]> = {};
    for (const node of nodes) {
      const sectionId = node.lesson.sectionId;
      if (!sectionLessons[sectionId]) {
        sectionLessons[sectionId] = [];
      }
      sectionLessons[sectionId].push({
        id: node.lessonId,
        position: node.lesson.position,
      });
    }

    // Build relationship maps
    // For branch/optional: source → [targets] (these should be placed after source)
    const branchTargets: Record<number, number[]> = {};
    for (const rel of relationships) {
      if (rel.relationshipType === "branch" || rel.relationshipType === "optional") {
        const targets = branchTargets[rel.sourceLessonId] ?? (branchTargets[rel.sourceLessonId] = []);
        targets.push(rel.targetLessonId);
      }
    }

    // For each section, reorder lessons:
    // 1. Start with lessons in current position order (main chain)
    // 2. For branch/optional targets, move them right after their source
    const updates: { id: number; position: number }[] = [];

    for (const [, lessons] of Object.entries(sectionLessons)) {
      // Sort by current position
      lessons.sort((a, b) => a.position - b.position);

      const sectionLessonIds = new Set(lessons.map((l) => l.id));
      const placed = new Set<number>();
      const orderedIds: number[] = [];

      // Place each lesson, inserting branch/optional targets after their source
      for (const lesson of lessons) {
        if (placed.has(lesson.id)) continue;

        orderedIds.push(lesson.id);
        placed.add(lesson.id);

        // Insert any branch/optional targets that belong to this section
        const targets = branchTargets[lesson.id];
        if (targets) {
          for (const targetId of targets) {
            if (sectionLessonIds.has(targetId) && !placed.has(targetId)) {
              orderedIds.push(targetId);
              placed.add(targetId);
            }
          }
        }
      }

      // Assign new positions
      const lessonMap = new Map(lessons.map((l) => [l.id, l]));
      for (let i = 0; i < orderedIds.length; i++) {
        const lessonId = orderedIds[i]!;
        const originalLesson = lessonMap.get(lessonId);
        const newPosition = i + 1;
        if (originalLesson && originalLesson.position !== newPosition) {
          updates.push({ id: lessonId, position: newPosition });
        }
      }
    }

    // Batch update positions
    if (updates.length > 0) {
      await prisma.$transaction(
        updates.map((u) =>
          prisma.lesson.update({
            where: { id: u.id },
            data: { position: u.position },
          })
        )
      );
    }

    return c.json({ updated: updates.length });
  } catch (error) {
    return handleError(c, error);
  }
});

app.patch("/nodes/:nodeId", async (c) => {
  try {
    const user = c.get("user");
    const nodeId = parseId(c.req.param("nodeId"));
    const body = await c.req.json();

    // Only admins and teachers can update nodes
    if (!user.roles.includes("admin") && !user.roles.includes("teacher")) {
      return c.json({ error: "Forbidden" }, 403);
    }

    // Get node and verify tenant
    const node = await prisma.careerPathNode.findUnique({
      where: { id: nodeId },
      include: { profession: true },
    });

    if (!node || node.profession.tenantId !== user.tenantId) {
      return c.json({ error: "Node not found" }, 404);
    }

    const updateData: { xPosition?: number; yPosition?: number; customIconPath?: string | null } = {};
    if (body.xPosition !== undefined) updateData.xPosition = body.xPosition;
    if (body.yPosition !== undefined) updateData.yPosition = body.yPosition;
    if (body.customIconPath !== undefined) updateData.customIconPath = body.customIconPath;

    const updated = await prisma.careerPathNode.update({
      where: { id: nodeId },
      data: updateData,
    });

    return c.json({ node: updated });
  } catch (error) {
    return handleError(c, error);
  }
});

app.post("/professions/:professionId/nodes", async (c) => {
  try {
    const user = c.get("user");
    const professionId = parseId(c.req.param("professionId"));
    const { lessonId, xPosition = 100, yPosition = 400 } = await c.req.json();

    // Only admins and teachers can add nodes
    if (!user.roles.includes("admin") && !user.roles.includes("teacher")) {
      return c.json({ error: "Forbidden" }, 403);
    }

    // Verify profession belongs to tenant
    const profession = await prisma.profession.findUnique({
      where: { id: professionId },
    });

    if (!profession || profession.tenantId !== user.tenantId) {
      return c.json({ error: "Profession not found" }, 404);
    }

    // Verify lesson exists and belongs to a course in this profession
    const lesson = await prisma.lesson.findUnique({
      where: { id: lessonId },
      include: {
        section: {
          include: {
            course: true,
          },
        },
      },
    });

    if (!lesson) {
      return c.json({ error: "Lesson not found" }, 404);
    }

    if (lesson.section.course.professionId !== professionId) {
      return c.json({ error: "Lesson does not belong to this profession" }, 400);
    }

    // Check if node already exists
    const existing = await prisma.careerPathNode.findUnique({
      where: {
        professionId_lessonId: {
          professionId,
          lessonId,
        },
      },
    });

    if (existing) {
      return c.json({ error: "Node already exists for this lesson" }, 409);
    }

    const node = await prisma.careerPathNode.create({
      data: {
        professionId,
        lessonId,
        xPosition,
        yPosition,
      },
    });

    return c.json({ node }, 201);
  } catch (error) {
    return handleError(c, error);
  }
});

app.delete("/nodes/:nodeId", async (c) => {
  try {
    const user = c.get("user");
    const nodeId = parseId(c.req.param("nodeId"));

    // Only admins and teachers can delete nodes
    if (!user.roles.includes("admin") && !user.roles.includes("teacher")) {
      return c.json({ error: "Forbidden" }, 403);
    }

    // Get node and verify tenant
    const node = await prisma.careerPathNode.findUnique({
      where: { id: nodeId },
      include: { profession: true },
    });

    if (!node || node.profession.tenantId !== user.tenantId) {
      return c.json({ error: "Node not found" }, 404);
    }

    // Delete relationships and node in a transaction to ensure consistency
    await prisma.$transaction(async (tx) => {
      // Delete related lesson relationships
      await tx.lessonRelationship.deleteMany({
        where: {
          OR: [
            { sourceLessonId: node.lessonId },
            { targetLessonId: node.lessonId },
          ],
        },
      });

      // Delete the node
      await tx.careerPathNode.delete({
        where: { id: nodeId },
      });
    });

    return c.json({ message: "Node deleted" });
  } catch (error) {
    return handleError(c, error);
  }
});

// ============================================
// Available Lessons (for adding to graph)
// ============================================

app.get("/professions/:professionId/available-lessons", async (c) => {
  try {
    const user = c.get("user");
    const professionId = parseId(c.req.param("professionId"));

    // Verify profession belongs to tenant
    const profession = await prisma.profession.findUnique({
      where: { id: professionId },
    });

    if (!profession || profession.tenantId !== user.tenantId) {
      return c.json({ error: "Profession not found" }, 404);
    }

    // Get all lessons in this profession
    const courses = await prisma.course.findMany({
      where: { professionId, isActive: true },
      orderBy: { position: "asc" },
      include: {
        sections: {
          where: { isActive: true },
          orderBy: { position: "asc" },
          include: {
            lessons: {
              where: { isActive: true },
              orderBy: { position: "asc" },
            },
          },
        },
      },
    });

    // Get existing nodes
    const existingNodes = await prisma.careerPathNode.findMany({
      where: { professionId },
      select: { lessonId: true },
    });
    const existingLessonIds = new Set(existingNodes.map((n: { lessonId: number }) => n.lessonId));

    // Build response with hierarchy and availability
    type CourseType = (typeof courses)[number];
    type SectionType = CourseType["sections"][number];
    type LessonType = SectionType["lessons"][number];

    const result = courses.map((course: CourseType) => ({
      id: course.id,
      title: course.title,
      sections: course.sections.map((section: SectionType) => ({
        id: section.id,
        title: section.title,
        lessons: section.lessons.map((lesson: LessonType) => ({
          id: lesson.id,
          title: lesson.title,
          inGraph: existingLessonIds.has(lesson.id),
        })),
      })),
    }));

    return c.json({ courses: result });
  } catch (error) {
    return handleError(c, error);
  }
});

// ============================================
// Helper Functions
// ============================================

async function getLessonsWithArithmeticPositions(
  professionId: number,
  tenantId: string,
): Promise<LessonWithPosition[]> {
  const courses = await prisma.course.findMany({
    where: {
      professionId,
      tenantId,
      isActive: true,
    },
    orderBy: { position: "asc" },
    include: {
      sections: {
        where: { isActive: true },
        orderBy: { position: "asc" },
        include: {
          lessons: {
            where: { isActive: true },
            orderBy: { position: "asc" },
          },
        },
      },
    },
  });

  const result: LessonWithPosition[] = [];
  let arithmeticPosition = 1;

  for (const course of courses) {
    for (const section of course.sections) {
      for (const lesson of section.lessons) {
        result.push({
          lessonId: lesson.id,
          lessonTitle: lesson.title,
          sectionId: section.id,
          sectionTitle: section.title,
          sectionPosition: section.position,
          courseId: course.id,
          courseTitle: course.title,
          coursePosition: course.position,
          lessonPosition: lesson.position,
          arithmeticPosition: arithmeticPosition++,
        });
      }
    }
  }

  return result;
}

async function createSequentialRelationships(
  lessons: LessonWithPosition[],
  tenantId: string,
): Promise<number> {
  const lessonIds = lessons.map((l) => l.lessonId);

  // Get ALL existing relationships between graph lessons
  // to avoid overwriting manually created connections
  const existingRelationships = await prisma.lessonRelationship.findMany({
    where: {
      sourceLessonId: { in: lessonIds },
      targetLessonId: { in: lessonIds },
    },
    select: { sourceLessonId: true, targetLessonId: true, relationshipType: true },
  });

  // Track which (source, target) pairs already have any connection
  const existingPairs = new Set(
    existingRelationships.map((r) => `${r.sourceLessonId}-${r.targetLessonId}`),
  );
  // Track which targets already have any incoming connection
  const lessonsWithIncoming = new Set(
    existingRelationships.map((r) => r.targetLessonId),
  );

  // Group lessons by course
  const lessonsByCourse: Record<number, LessonWithPosition[]> = {};
  for (const lesson of lessons) {
    if (!lessonsByCourse[lesson.courseId]) {
      lessonsByCourse[lesson.courseId] = [];
    }
    lessonsByCourse[lesson.courseId]?.push(lesson);
  }

  // Sort lessons within each course by arithmetic position
  for (const courseId in lessonsByCourse) {
    lessonsByCourse[courseId]?.sort(
      (a, b) => a.arithmeticPosition - b.arithmeticPosition,
    );
  }

  const relationshipsToCreate: {
    sourceLessonId: number;
    targetLessonId: number;
    relationshipType: string;
  }[] = [];

  // Create 'next' relationships within each course
  // Only create if no existing connection between the pair AND target has no incoming
  for (const courseId in lessonsByCourse) {
    const courseLessons = lessonsByCourse[courseId];
    if (!courseLessons) continue;
    for (let i = 0; i < courseLessons.length - 1; i++) {
      const currentLesson = courseLessons[i];
      const nextLesson = courseLessons[i + 1];
      if (!currentLesson || !nextLesson) continue;

      // Skip if target lesson already has incoming relationships
      if (lessonsWithIncoming.has(nextLesson.lessonId)) continue;

      // Skip if this pair already has any connection
      const pairKey = `${currentLesson.lessonId}-${nextLesson.lessonId}`;
      if (existingPairs.has(pairKey)) continue;

      relationshipsToCreate.push({
        sourceLessonId: currentLesson.lessonId,
        targetLessonId: nextLesson.lessonId,
        relationshipType: "next",
      });
    }
  }

  // Handle course relationships (module_next)
  const courseIds = Object.keys(lessonsByCourse).map(Number);
  const courseRelationships = await prisma.courseRelationship.findMany({
    where: {
      sourceCourseId: { in: courseIds },
      targetCourseId: { in: courseIds },
      relationshipType: "module_next",
    },
  });

  for (const rel of courseRelationships) {
    const sourceLessons = lessonsByCourse[rel.sourceCourseId];
    const targetLessons = lessonsByCourse[rel.targetCourseId];

    if (sourceLessons?.length && targetLessons?.length) {
      // Connect last lesson of source course to first lesson of target course
      const lastLesson = sourceLessons[sourceLessons.length - 1];
      const firstLesson = targetLessons[0];

      // Skip if target lesson already has incoming relationships or pair already connected
      if (lastLesson && firstLesson && !lessonsWithIncoming.has(firstLesson.lessonId)) {
        const pairKey = `${lastLesson.lessonId}-${firstLesson.lessonId}`;
        if (!existingPairs.has(pairKey)) {
          relationshipsToCreate.push({
            sourceLessonId: lastLesson.lessonId,
            targetLessonId: firstLesson.lessonId,
            relationshipType: "next",
          });
        }
      }
    }
  }

  // Bulk create relationships
  if (relationshipsToCreate.length > 0) {
    await prisma.lessonRelationship.createMany({
      data: relationshipsToCreate,
      skipDuplicates: true,
    });
  }

  return relationshipsToCreate.length;
}

async function calculateGraphPositions(
  lessons: LessonWithPosition[],
  tenantId: string,
): Promise<Record<number, GraphPosition>> {
  if (lessons.length === 0) return {};

  const lessonIds = lessons.map((l) => l.lessonId);

  // Fetch ALL relationships (next, branch, optional)
  const allRelationships = await prisma.lessonRelationship.findMany({
    where: {
      sourceLessonId: { in: lessonIds },
      targetLessonId: { in: lessonIds },
    },
  });

  // Separate main path (next) from side branches (branch, optional)
  const nextRelationships = allRelationships.filter(
    (r) => r.relationshipType === "next",
  );
  const sideRelationships = allRelationships.filter(
    (r) => r.relationshipType === "branch" || r.relationshipType === "optional",
  );

  // Build graph for main path only
  const graph: Record<number, number[]> = {};
  const reverseGraph: Record<number, number[]> = {};

  for (const lessonId of lessonIds) {
    graph[lessonId] = [];
    reverseGraph[lessonId] = [];
  }

  for (const rel of nextRelationships) {
    const sourceGraph = graph[rel.sourceLessonId];
    const targetReverseGraph = reverseGraph[rel.targetLessonId];
    if (sourceGraph) sourceGraph.push(rel.targetLessonId);
    if (targetReverseGraph) targetReverseGraph.push(rel.sourceLessonId);
  }

  // Track which lessons are side branch targets (not on main path)
  const sideBranchTargets = new Set<number>();
  for (const rel of sideRelationships) {
    // A lesson is a side branch if it ONLY has branch/optional incoming, no "next" incoming
    const hasNextIncoming = nextRelationships.some(
      (r) => r.targetLessonId === rel.targetLessonId,
    );
    if (!hasNextIncoming) {
      sideBranchTargets.add(rel.targetLessonId);
    }
  }

  // Find starting nodes (no incoming "next" edges, and not a side branch target)
  let startNodes = lessonIds.filter(
    (id) =>
      (reverseGraph[id]?.length ?? 0) === 0 && !sideBranchTargets.has(id),
  );
  if (startNodes.length === 0 && lessons[0]) {
    startNodes = [lessons[0].lessonId];
  }

  // Calculate levels using BFS on main path
  const levels: Record<number, number> = {};
  const queue: [number, number][] = startNodes.map((id) => [id, 0]);

  while (queue.length > 0) {
    const [currentId, level] = queue.shift()!;
    if (levels[currentId] === undefined || levels[currentId] < level) {
      levels[currentId] = level;
      const neighbors = graph[currentId] || [];
      for (const nextId of neighbors) {
        queue.push([nextId, level + 1]);
      }
    }
  }

  // Handle unvisited nodes (not on main path)
  for (const lesson of lessons) {
    if (levels[lesson.lessonId] === undefined) {
      levels[lesson.lessonId] = lesson.coursePosition;
    }
  }

  // Assign Y positions based on course
  const courseToY: Record<number, number> = {};
  const courseIds = [...new Set(lessons.map((l) => l.courseId))];

  // Get course relationships for Y positioning
  const courseRelationships = await prisma.courseRelationship.findMany({
    where: {
      sourceCourseId: { in: courseIds },
      targetCourseId: { in: courseIds },
      relationshipType: "module_next",
    },
  });

  // Build course dependency graph
  const courseGraph: Record<number, number[]> = {};
  const courseIncoming: Record<number, number> = {};
  for (const cid of courseIds) {
    courseGraph[cid] = [];
    courseIncoming[cid] = 0;
  }
  for (const rel of courseRelationships) {
    const sourceGraph = courseGraph[rel.sourceCourseId];
    if (sourceGraph) {
      sourceGraph.push(rel.targetCourseId);
      const currentCount = courseIncoming[rel.targetCourseId] ?? 0;
      courseIncoming[rel.targetCourseId] = currentCount + 1;
    }
  }

  // Find root courses and assign Y positions
  const rootCourses = courseIds.filter((cid) => courseIncoming[cid] === 0);
  const sortedRoots = rootCourses.sort((a, b) => {
    const aPos = lessons.find((l) => l.courseId === a)?.coursePosition || 0;
    const bPos = lessons.find((l) => l.courseId === b)?.coursePosition || 0;
    return aPos - bPos;
  });

  const topOffset = -GRAPH_LAYOUT.COURSE_GAP * ((sortedRoots.length - 1) / 2);
  for (let i = 0; i < sortedRoots.length; i++) {
    const course = lessons.find((l) => l.courseId === sortedRoots[i]);
    if (course) {
      courseToY[course.courseId] = Math.round(
        GRAPH_LAYOUT.CENTER_Y + topOffset + i * GRAPH_LAYOUT.COURSE_GAP,
      );
    }
  }

  // BFS to assign Y to remaining courses
  const visitedCourses = new Set<number>();
  const courseQueue = [...sortedRoots];

  while (courseQueue.length > 0) {
    const sourceCid = courseQueue.shift()!;
    if (visitedCourses.has(sourceCid)) continue;
    visitedCourses.add(sourceCid);

    const sourceY = courseToY[sourceCid] ?? GRAPH_LAYOUT.CENTER_Y;
    const targets = courseGraph[sourceCid] || [];

    // Sort targets by position
    targets.sort((a, b) => {
      const aPos = lessons.find((l) => l.courseId === a)?.coursePosition || 0;
      const bPos = lessons.find((l) => l.courseId === b)?.coursePosition || 0;
      return aPos - bPos;
    });

    if (targets.length === 1) {
      const targetCid = targets[0];
      if (targetCid !== undefined && courseToY[targetCid] === undefined) {
        courseToY[targetCid] = sourceY;
      }
      if (targetCid !== undefined) courseQueue.push(targetCid);
    } else if (targets.length > 1) {
      const n = targets.length;
      const offsets: number[] = [];
      const k = Math.floor(n / 2);
      for (let i = -k; i <= k; i++) {
        if (n % 2 === 0 && i === 0) continue;
        offsets.push(i * GRAPH_LAYOUT.COURSE_GAP);
      }
      for (let i = 0; i < targets.length; i++) {
        const targetCid = targets[i];
        if (targetCid !== undefined && courseToY[targetCid] === undefined) {
          courseToY[targetCid] = sourceY + (offsets[i] || 0);
        }
        if (targetCid !== undefined) courseQueue.push(targetCid);
      }
    }
  }

  // Assign remaining courses
  for (const cid of courseIds) {
    if (courseToY[cid] === undefined) {
      courseToY[cid] = GRAPH_LAYOUT.CENTER_Y;
    }
  }

  // Calculate X positions based on levels
  const levelToX: Record<number, number> = {};

  // Group lessons by level (excluding side branches for now)
  const lessonsByLevel: Record<number, LessonWithPosition[]> = {};
  for (const lesson of lessons) {
    if (sideBranchTargets.has(lesson.lessonId)) continue;
    const level = levels[lesson.lessonId] || 0;
    if (!lessonsByLevel[level]) {
      lessonsByLevel[level] = [];
    }
    lessonsByLevel[level].push(lesson);
  }

  // Calculate cumulative X positions
  let currentX = GRAPH_LAYOUT.DEFAULT_X;
  const sortedLevels = Object.keys(lessonsByLevel)
    .map(Number)
    .sort((a, b) => a - b);

  for (const level of sortedLevels) {
    const lessonsAtLevel = lessonsByLevel[level];
    if (!lessonsAtLevel) continue;

    const prevLessons = lessonsByLevel[level - 1];
    if (level > 0 && prevLessons) {
      const prevCourses = new Set(prevLessons.map((l) => l.courseId));
      const currCourses = new Set(lessonsAtLevel.map((l) => l.courseId));
      const hasCourseTransition = [...currCourses].some((c) => !prevCourses.has(c));

      // Check for section transition within the same course
      const prevSections = new Set(prevLessons.map((l) => l.sectionId));
      const currSections = new Set(lessonsAtLevel.map((l) => l.sectionId));
      const hasSectionTransition = !hasCourseTransition && [...currSections].some((s) => !prevSections.has(s));

      currentX += hasCourseTransition
        ? GRAPH_LAYOUT.INTER_COURSE_X_SPACING
        : hasSectionTransition
        ? GRAPH_LAYOUT.INTER_SECTION_X_SPACING
        : GRAPH_LAYOUT.BASE_X_SPACING;
    }

    levelToX[level] = currentX;
  }

  // Build final positions for main path nodes
  const positions: Record<number, GraphPosition> = {};
  for (const lesson of lessons) {
    if (sideBranchTargets.has(lesson.lessonId)) continue;
    const level = levels[lesson.lessonId] || 0;
    positions[lesson.lessonId] = {
      x: levelToX[level] || GRAPH_LAYOUT.DEFAULT_X,
      y: courseToY[lesson.courseId] || GRAPH_LAYOUT.CENTER_Y,
    };
  }

  // Position side branch targets relative to their source nodes
  const sourceSideCounts: Record<number, number> = {}; // Track how many side branches per source

  for (const rel of sideRelationships) {
    if (!sideBranchTargets.has(rel.targetLessonId)) continue;
    if (positions[rel.targetLessonId]) continue; // Already positioned

    const sourcePos = positions[rel.sourceLessonId];
    if (!sourcePos) continue;

    // Alternate between up and down for multiple side branches from same source
    const count = sourceSideCounts[rel.sourceLessonId] || 0;
    sourceSideCounts[rel.sourceLessonId] = count + 1;

    // First branch goes up, second goes down, etc.
    const direction = count % 2 === 0 ? -1 : 1;
    const multiplier = Math.floor(count / 2) + 1;

    positions[rel.targetLessonId] = {
      x: sourcePos.x + GRAPH_LAYOUT.SIDE_X_OFFSET,
      y: sourcePos.y + direction * GRAPH_LAYOUT.SIDE_Y_OFFSET * multiplier,
    };
  }

  // Handle any remaining unpositioned lessons (orphans)
  for (const lesson of lessons) {
    if (!positions[lesson.lessonId]) {
      const level = levels[lesson.lessonId] || 0;
      positions[lesson.lessonId] = {
        x: levelToX[level] || GRAPH_LAYOUT.DEFAULT_X,
        y: courseToY[lesson.courseId] || GRAPH_LAYOUT.CENTER_Y,
      };
    }
  }

  return positions;
}

export default app;

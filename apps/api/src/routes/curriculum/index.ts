import { Hono } from "hono";
import { authMiddleware } from "../../middleware/auth";
import { apiKeyAuthMiddleware } from "../../middleware/apiKeyAuth";
import { UserContext } from "../../types/hono";
import coursesRoutes from "./courses";
import enrollmentsRoutes from "./enrollments";
import lessonsRoutes from "./lessons";
import professionsRoutes from "./professions";
import sectionsRoutes from "./sections";
import searchRoutes from "./search";
import projectsRoutes from "./projects";
import assignmentsRoutes from "./assignments";
import activityRoutes from "./activity";
import momentumRoutes from "./momentum";
import careerGraphRoutes from "./career-graph";
import studentsRoutes from "./students";
import analyticsRoutes from "./analytics";
import notificationsRoutes from "./notifications";
import feedbackRoutes from "./feedback";
import glossaryRoutes from "./glossary";

type AuthContext = { Variables: { user: UserContext } };

const curriculum = new Hono<AuthContext>();

// Apply API key auth first (for external integrations like payment webhooks)
// Then JWT auth (for regular users)
curriculum.use("/*", apiKeyAuthMiddleware);
curriculum.use("/*", authMiddleware);

curriculum.route("/courses", coursesRoutes);
curriculum.route("/enrollments", enrollmentsRoutes);
curriculum.route("/lessons", lessonsRoutes);
curriculum.route("/professions", professionsRoutes);
curriculum.route("/sections", sectionsRoutes);
curriculum.route("/search", searchRoutes);
curriculum.route("/projects", projectsRoutes);
curriculum.route("/assignments", assignmentsRoutes);
curriculum.route("/activity", activityRoutes);
curriculum.route("/momentum", momentumRoutes);
curriculum.route("/career-graph", careerGraphRoutes);
curriculum.route("/students", studentsRoutes);
curriculum.route("/analytics", analyticsRoutes);
curriculum.route("/notifications", notificationsRoutes);
curriculum.route("/feedback", feedbackRoutes);
curriculum.route("/glossary", glossaryRoutes);

export default curriculum;

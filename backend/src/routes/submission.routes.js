
import { Router } from "express";

import { verifyJWT } from "../middlewares/auth.middleware.js";

import {
    runCode,
    submitCode,
    getSubmission,
    getSubmissionHistory,
    getSubmissionAnalytics,
} from "../controllers/submission.controller.js";

const router = Router();

// Execute code against public testcases.
router.post("/run", verifyJWT, runCode);

// Submit code against public and hidden testcases.
router.post("/submit", verifyJWT, submitCode);

// Retrieve authenticated user's submission history.
// Keep this route before /:submissionId.
router.get("/history", verifyJWT, getSubmissionHistory);

// Retrieve authenticated user's submission analytics.
router.get("/analytics", verifyJWT, getSubmissionAnalytics);

// Retrieve an individual submission result.
router.get("/:submissionId", verifyJWT, getSubmission);

export default router;

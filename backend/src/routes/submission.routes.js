
import { Router } from "express";

import { verifyJWT } from "../middlewares/auth.middleware.js";
import {
    runCode,
    submitCode,
    getSubmission,
} from "../controllers/submission.controller.js";

const router = Router();

// Execute submitted code against public testcases.
router.post("/run", verifyJWT, runCode);

// Submit code against public and hidden testcases.
router.post("/submit", verifyJWT, submitCode);

// Retrieve an authenticated user's submission result.
router.get("/:submissionId", verifyJWT, getSubmission);

export default router;

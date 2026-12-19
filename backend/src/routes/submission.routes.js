
import { Router } from "express";

import { verifyJWT } from "../middlewares/auth.middleware.js";
import {
    runCode,
    submitCode,
} from "../controllers/submission.controller.js";

const router = Router();

// Execute submitted code against public testcases.
router.post("/run", verifyJWT, runCode);

// Submit code against public and hidden testcases.
router.post("/submit", verifyJWT, submitCode);

export default router;

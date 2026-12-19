
import { Router } from "express";

import { verifyJWT } from "../middlewares/auth.middleware.js";
import { runCode } from "../controllers/submission.controller.js";

const router = Router();

// Execute submitted code against public testcases.
router.post("/run", verifyJWT, runCode);

export default router;

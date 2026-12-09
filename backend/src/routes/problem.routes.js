
import { Router } from "express";

import { verifyJWT } from "../middlewares/auth.middleware.js";
import verifyAdmin from "../middlewares/admin.middleware.js";

import {
  createProblem,
  getAllProblems,
  getProblemBySlug,
  updateProblem,
archiveProblem,
addTestCase,
getProblemTestCases,
  updateTestCase,
  deleteTestCase,
} from "../controllers/problem.controller.js";

const router = Router();

// Public: Get all published problems
router.get("/", getAllProblems);

// Public: Get a published problem by slug
router.get("/:slug", getProblemBySlug);

// Admin-only: Create a problem
router.post("/", verifyJWT, verifyAdmin, createProblem);

// Admin-only: Update a problem
router.patch("/:id", verifyJWT, verifyAdmin, updateProblem);
// Admin-only: Archive a problem
router.delete("/:id", verifyJWT, verifyAdmin, archiveProblem);

// Admin-only: Add a test case to a problem
router.post(
  "/:id/testcases",
  verifyJWT,
  verifyAdmin,
  addTestCase
);

// Admin-only: Get all test cases for a problem
router.get(
  "/:id/testcases",
  verifyJWT,
  verifyAdmin,
  getProblemTestCases
);
// Admin-only: Update a test case
router.patch(
  "/:id/testcases/:testCaseId",
  verifyJWT,
  verifyAdmin,
  updateTestCase
);

// Admin-only: Delete a test case
router.delete(
  "/:id/testcases/:testCaseId",
  verifyJWT,
  verifyAdmin,
  deleteTestCase
);
export default router;

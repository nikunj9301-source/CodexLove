
import { Router } from "express";

import { verifyJWT } from "../middlewares/auth.middleware.js";

import {
  getProblemDiscussions,
  createDiscussion,
  getDiscussionById,
  updateDiscussion,
  deleteDiscussion,
  getDiscussionComments,
  createComment,
  updateComment,
  deleteComment,
} from "../controllers/discussion.controller.js";

const router = Router();

// Problem discussions
router.get("/problems/:slug", getProblemDiscussions);
router.post("/problems/:slug", verifyJWT, createDiscussion);

// Individual discussions
router.get("/:discussionId", getDiscussionById);
router.patch("/:discussionId", verifyJWT, updateDiscussion);
router.delete("/:discussionId", verifyJWT, deleteDiscussion);

// Discussion comments
router.get("/:discussionId/comments", getDiscussionComments);
router.post("/:discussionId/comments", verifyJWT, createComment);

// Individual comments
router.patch(
  "/comments/:commentId",
  verifyJWT,
  updateComment
);

router.delete(
  "/comments/:commentId",
  verifyJWT,
  deleteComment
);

export default router;

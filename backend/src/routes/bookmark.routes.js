import { Router } from "express";

import { verifyJWT } from "../middlewares/auth.middleware.js";

import {
  getBookmarks,
  addBookmark,
  removeBookmark,
} from "../controllers/bookmark.controller.js";

const router = Router();

router.use(verifyJWT);

router.get("/", getBookmarks);

router.post("/problems/:problemId", addBookmark);

router.delete("/problems/:problemId", removeBookmark);

export default router;
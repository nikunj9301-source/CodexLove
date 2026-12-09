import { Router } from "express";
import upload from "../middlewares/multer.middleware.js";
import { verifyJWT } from "../middlewares/auth.middleware.js";
import {
  registerUser,
  getCurrentUser,
  loginUser,
  logoutUser,
  refreshAccessToken,
  changeCurrentPassword,
  updateAccountDetails,
  updateUserAvatar,
} from "../controllers/user.controller.js";

const router = Router();

router.post("/register", registerUser);
router.post("/login", loginUser);
router.get("/current-user", verifyJWT, getCurrentUser);
router.post("/logout", verifyJWT, logoutUser);
router.post("/refresh-token", refreshAccessToken);
router.patch(
  "/change-password",
  verifyJWT,
  changeCurrentPassword
);
router.patch(
  "/update-account",
  verifyJWT,
  updateAccountDetails
);
router.patch(
  "/avatar",
  verifyJWT,
  upload.single("avatar"),
  updateUserAvatar
);

export default router;
import { Router } from "express";

import { verifyJWT } from "../middlewares/auth.middleware.js";
import {
  registerUser,
  getCurrentUser,
  loginUser,
  logoutUser,
  refreshAccessToken,
  changeCurrentPassword,
  updateAccountDetails,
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

export default router;
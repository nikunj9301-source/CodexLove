
import User from "../models/user.model.js";
import ApiError from "../utils/ApiError.js";
import ApiResponse from "../utils/ApiResponse.js";
import asyncHandler from "../utils/asyncHandler.js";
import { createHash } from "node:crypto";

const registerUser = asyncHandler(async (req, res) => {
  const { username, email, fullName, password } = req.body || {};

  // Validate required fields
  if (
    [username, email, fullName, password].some(
      (field) => typeof field !== "string" || !field.trim()
    )
  ) {
    throw new ApiError(400, "All fields are required");
  }

  // Normalize user input
  const normalizedUsername = username.trim().toLowerCase();
  const normalizedEmail = email.trim().toLowerCase();
  const normalizedFullName = fullName.trim();

  // Validate username
  if (!/^[a-z0-9_]{3,30}$/.test(normalizedUsername)) {
    throw new ApiError(
      400,
      "Username must be 3-30 characters and contain only letters, numbers, and underscores"
    );
  }

  // Validate email
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    throw new ApiError(400, "Please provide a valid email address");
  }

  // Validate password
  if (password.length < 8 || Buffer.byteLength(password, "utf8") > 72) {
    throw new ApiError(
      400,
      "Password must be at least 8 characters and no more than 72 UTF-8 bytes"
    );
  }

  // Check existing username or email
  const existingUser = await User.findOne({
    $or: [
      { username: normalizedUsername },
      { email: normalizedEmail },
    ],
  });

  if (existingUser) {
    throw new ApiError(
      409,
      "Username or email is already registered"
    );
  }

  // Create user - Mongoose pre-save hook hashes password
  const user = await User.create({
    username: normalizedUsername,
    email: normalizedEmail,
    fullName: normalizedFullName,
    password,
  });

  // Return only safe user information
  const safeUser = {
    _id: user._id,
    username: user.username,
    email: user.email,
    fullName: user.fullName,
    avatar: user.avatar,
    role: user.role,
    createdAt: user.createdAt,
  };

  return res.status(201).json(
    new ApiResponse(
      201,
      safeUser,
      "User registered successfully"
    )
  );
});

const hashToken = (token) => {
  return createHash("sha256").update(token).digest("hex");
};

const loginUser = asyncHandler(async (req, res) => {
  const { identifier, password } = req.body || {};

  // Validate input
  if (
    typeof identifier !== "string" ||
    !identifier.trim() ||
    typeof password !== "string" ||
    !password
  ) {
    throw new ApiError(400, "Username/email and password are required");
  }

  // Find user by username or email
  const loginIdentifier = identifier.trim().toLowerCase();

  const user = await User.findOne({
    $or: [
      { username: loginIdentifier },
      { email: loginIdentifier },
    ],
  }).select("+password");

  // Use the same error for an unknown account and wrong password
  if (!user || !(await user.isPasswordCorrect(password))) {
    throw new ApiError(401, "Invalid username/email or password");
  }

  if (!user.isActive) {
    throw new ApiError(403, "Your account is inactive");
  }

  // Generate tokens
  const accessToken = user.generateAccessToken();
  const refreshToken = user.generateRefreshToken();

  // Store only the hashed refresh token
  user.refreshToken = hashToken(refreshToken);
  await user.save({ validateBeforeSave: false });

  // Cookie configuration
  const cookieOptions = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
  };

  // Send tokens through HTTP-only cookies
  return res
    .status(200)
    .cookie("accessToken", accessToken, {
      ...cookieOptions,
      maxAge: 15 * 60 * 1000,
    })
    .cookie("refreshToken", refreshToken, {
      ...cookieOptions,
      maxAge: 7 * 24 * 60 * 60 * 1000,
    })
    .json(
      new ApiResponse(
        200,
        {
          _id: user._id,
          username: user.username,
          email: user.email,
          fullName: user.fullName,
          avatar: user.avatar,
          role: user.role,
        },
        "User logged in successfully"
      )
    );
});

export { registerUser, loginUser };

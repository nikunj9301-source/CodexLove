
import User from "../models/user.model.js";
import ApiError from "../utils/ApiError.js";
import ApiResponse from "../utils/ApiResponse.js";
import asyncHandler from "../utils/asyncHandler.js";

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

export { registerUser };

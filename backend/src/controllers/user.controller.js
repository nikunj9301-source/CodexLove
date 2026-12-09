
import User from "../models/user.model.js";
import ApiError from "../utils/ApiError.js";
import ApiResponse from "../utils/ApiResponse.js";
import asyncHandler from "../utils/asyncHandler.js";
import { createHash } from "node:crypto";
import jwt from "jsonwebtoken";
import {
  uploadOnCloudinary,
  deleteFromCloudinary,
} from "../utils/cloudinaryUpload.js";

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


const getCurrentUser = asyncHandler(async (req, res) => {
  // User is attached to req by verifyJWT middleware
  const user = req.user;

  return res.status(200).json(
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
      "Current user fetched successfully"
    )
  );
});


const logoutUser = asyncHandler(async (req, res) => {
  // Remove stored refresh token
  await User.findByIdAndUpdate(
    req.user._id,
    {
      $unset: {
        refreshToken: 1,
      },
    }
  );

  // Cookie configuration must match login configuration
  const cookieOptions = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
  };

  return res
    .status(200)
    .clearCookie("accessToken", cookieOptions)
    .clearCookie("refreshToken", cookieOptions)
    .json(
      new ApiResponse(
        200,
        {},
        "User logged out successfully"
      )
    );
});


const refreshAccessToken = asyncHandler(async (req, res) => {
  // Read refresh token from HTTP-only cookie
  const incomingRefreshToken = req.cookies?.refreshToken;

  if (!incomingRefreshToken) {
    throw new ApiError(401, "Refresh token is missing");
  }

  // Verify refresh token
  let decodedToken;

try {
  decodedToken = jwt.verify(
    incomingRefreshToken,
    process.env.REFRESH_TOKEN_SECRET
  );
} catch (error) {
  console.error("Refresh JWT verification failed:", {
    name: error.name,
    message: error.message,
    refreshTokenReceived: Boolean(incomingRefreshToken),
    refreshSecretConfigured: Boolean(
      process.env.REFRESH_TOKEN_SECRET
    ),
  });

  throw new ApiError(401, "Invalid or expired refresh token");
}

  // Find user and explicitly include stored refresh-token hash
  const user = await User.findById(decodedToken._id)
    .select("+refreshToken");

  if (!user || !user.refreshToken) {
    throw new ApiError(401, "Invalid refresh token");
  }

  if (!user.isActive) {
    throw new ApiError(403, "Your account is inactive");
  }

  // Compare incoming token with stored hash
  if (hashToken(incomingRefreshToken) !== user.refreshToken) {
    throw new ApiError(401, "Refresh token is invalid or already used");
  }

  // Generate new token pair
  const accessToken = user.generateAccessToken();
  const refreshToken = user.generateRefreshToken();

  // Store the hash of the new refresh token
  user.refreshToken = hashToken(refreshToken);

  await user.save({ validateBeforeSave: false });

  // Cookie configuration
  const cookieOptions = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
  };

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
        {},
        "Access token refreshed successfully"
      )
    );
});


const changeCurrentPassword = asyncHandler(async (req, res) => {
  const { oldPassword, newPassword } = req.body || {};

  // Validate input
  if (
    typeof oldPassword !== "string" ||
    !oldPassword ||
    typeof newPassword !== "string" ||
    !newPassword
  ) {
    throw new ApiError(
      400,
      "Old password and new password are required"
    );
  }

  if (
    newPassword.length < 8 ||
    Buffer.byteLength(newPassword, "utf8") > 72
  ) {
    throw new ApiError(
      400,
      "New password must be at least 8 characters and no more than 72 UTF-8 bytes"
    );
  }

  if (oldPassword === newPassword) {
    throw new ApiError(
      400,
      "New password must be different from old password"
    );
  }

  // Fetch authenticated user with password
  const user = await User.findById(req.user._id)
    .select("+password");

  if (!user) {
    throw new ApiError(404, "User not found");
  }

  // Verify current password
  const isPasswordValid =
    await user.isPasswordCorrect(oldPassword);

  if (!isPasswordValid) {
    throw new ApiError(401, "Current password is incorrect");
  }

  // Update password - pre-save hook hashes it
  user.password = newPassword;

  // Generate a fresh token pair
  const accessToken = user.generateAccessToken();
  const refreshToken = user.generateRefreshToken();

  // Rotate stored refresh token hash
  user.refreshToken = hashToken(refreshToken);

  await user.save();

  const cookieOptions = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
  };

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
        {},
        "Password changed successfully"
      )
    );
});


const updateAccountDetails = asyncHandler(async (req, res) => {
  const { username, email, fullName } = req.body || {};

  // Ensure at least one field is provided
  if (
    username === undefined &&
    email === undefined &&
    fullName === undefined
  ) {
    throw new ApiError(400, "At least one field is required");
  }

  // Validate provided fields
  for (const [field, value] of Object.entries({
    username,
    email,
    fullName,
  })) {
    if (value !== undefined &&
        (typeof value !== "string" || !value.trim())) {
      throw new ApiError(400, `${field} must be a non-empty string`);
    }
  }

  const updates = {};

  if (username !== undefined) {
    const normalizedUsername = username.trim().toLowerCase();

    if (!/^[a-z0-9_]{3,30}$/.test(normalizedUsername)) {
      throw new ApiError(
        400,
        "Username must be 3-30 characters and contain only letters, numbers, and underscores"
      );
    }

    updates.username = normalizedUsername;
  }

  if (email !== undefined) {
    const normalizedEmail = email.trim().toLowerCase();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      throw new ApiError(400, "Please provide a valid email address");
    }

    updates.email = normalizedEmail;
  }

  if (fullName !== undefined) {
    updates.fullName = fullName.trim();
  }

  // Check whether username or email belongs to another user
 // Build duplicate conditions only for fields being updated
const duplicateConditions = [];

if (updates.username) {
  duplicateConditions.push({
    username: updates.username,
  });
}

if (updates.email) {
  duplicateConditions.push({
    email: updates.email,
  });
}

// Check duplicates only when username/email is being changed
if (duplicateConditions.length > 0) {
  const duplicateUser = await User.findOne({
    _id: { $ne: req.user._id },
    $or: duplicateConditions,
  });

  if (duplicateUser) {
    throw new ApiError(
      409,
      "Username or email is already in use"
    );
  }
}

  // Update authenticated user
  const user = await User.findById(req.user._id);

  if (!user) {
    throw new ApiError(404, "User not found");
  }

  Object.assign(user, updates);

  await user.save();

  return res.status(200).json(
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
      "Account details updated successfully"
    )
  );
});



const updateUserAvatar = asyncHandler(async (req, res) => {
  if (!req.file) {
    throw new ApiError(400, "Avatar image is required");
  }

  // 1. Upload the new image
  const uploadedImage = await uploadOnCloudinary(
    req.file.buffer,
    "codexlove/avatars"
  );

  if (!uploadedImage?.secure_url || !uploadedImage?.public_id) {
    throw new ApiError(500, "Avatar upload failed");
  }

  let user;

  try {
    // 2. Fetch current user and preserve old public ID
    const existingUser = await User.findById(req.user._id);

    if (!existingUser) {
      throw new ApiError(404, "User not found");
    }

    const oldPublicId = existingUser.avatarPublicId;

    // 3. Update MongoDB with new URL and public ID
    existingUser.avatar = uploadedImage.secure_url;
    existingUser.avatarPublicId = uploadedImage.public_id;

    await existingUser.save();

    user = existingUser;

    // 4. Delete old image only after successful database update
    if (oldPublicId && oldPublicId !== uploadedImage.public_id) {
      try {
        await deleteFromCloudinary(oldPublicId);
      } catch (cleanupError) {
        console.error(
          "Old avatar cleanup failed:",
          cleanupError.message
        );
      }
    }
  } catch (error) {
    // 5. Database update failed: remove newly uploaded image
    try {
      await deleteFromCloudinary(uploadedImage.public_id);
    } catch (cleanupError) {
      console.error(
        "New avatar cleanup failed:",
        cleanupError.message
      );
    }

    throw error;
  }

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        _id: user._id,
        username: user.username,
        email: user.email,
        fullName: user.fullName,
        avatar: user.avatar,
        avatarPublicId: user.avatarPublicId,
        role: user.role,
      },
      "Avatar updated successfully"
    )
  );
});


export { registerUser, 
  loginUser , 
  getCurrentUser , 
  logoutUser , 
  refreshAccessToken , 
  changeCurrentPassword,
   updateAccountDetails,
  updateUserAvatar,
};

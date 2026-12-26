import mongoose from "mongoose";

import ProblemBookmark from "../models/problem-bookmark.model.js";
import Problem from "../models/problem.model.js";

import ApiError from "../utils/ApiError.js";
import ApiResponse from "../utils/ApiResponse.js";
import asyncHandler from "../utils/asyncHandler.js";

const getBookmarks = asyncHandler(async (req, res) => {
  const page = Number(req.query.page || 1);
  const limit = Number(req.query.limit || 10);
  const difficulty = req.query.difficulty || "";

  if (
    !Number.isInteger(page) ||
    page < 1 ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 50
  ) {
    throw new ApiError(400, "Invalid pagination parameters");
  }

  if (
    difficulty &&
    !["Easy", "Medium", "Hard"].includes(difficulty)
  ) {
    throw new ApiError(400, "Invalid difficulty filter");
  }

  const match = {
    user: new mongoose.Types.ObjectId(req.user._id),
  };

  const pipeline = [
    { $match: match },
    {
      $lookup: {
        from: "problems",
        localField: "problem",
        foreignField: "_id",
        as: "problem",
      },
    },
    { $unwind: "$problem" },
    {
      $match: {
        "problem.status": "published",
        ...(difficulty
          ? { "problem.difficulty": difficulty }
          : {}),
      },
    },
    { $sort: { createdAt: -1 } },
    {
      $facet: {
        bookmarks: [
          { $skip: (page - 1) * limit },
          { $limit: limit },
          {
            $project: {
              _id: 1,
              createdAt: 1,
              problem: {
                _id: "$problem._id",
                title: "$problem.title",
                slug: "$problem.slug",
                difficulty: "$problem.difficulty",
                topics: "$problem.topics",
              },
            },
          },
        ],
        total: [{ $count: "count" }],
      },
    },
  ];

  const [result] = await ProblemBookmark.aggregate(pipeline);

  const totalBookmarks = result.total[0]?.count || 0;
  const totalPages = Math.ceil(totalBookmarks / limit);

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        bookmarks: result.bookmarks,
        pagination: {
          currentPage: page,
          limit,
          totalBookmarks,
          totalPages,
          hasNextPage: page < totalPages,
          hasPreviousPage: page > 1,
        },
      },
      "Bookmarks fetched successfully"
    )
  );
});

const addBookmark = asyncHandler(async (req, res) => {
  const { problemId } = req.params;

  if (!mongoose.Types.ObjectId.isValid(problemId)) {
    throw new ApiError(400, "Invalid problem ID");
  }

  const problem = await Problem.findOne({
    _id: problemId,
    status: "published",
  }).select("_id");

  if (!problem) {
    throw new ApiError(404, "Published problem not found");
  }

  let bookmark;

  try {
    bookmark = await ProblemBookmark.findOneAndUpdate(
      {
        user: req.user._id,
        problem: problem._id,
      },
      {
        $setOnInsert: {
          user: req.user._id,
          problem: problem._id,
        },
      },
      {
        upsert: true,
        new: true,
        setDefaultsOnInsert: true,
      }
    );
  } catch (error) {
    if (error.code !== 11000) {
      throw error;
    }

    bookmark = await ProblemBookmark.findOne({
      user: req.user._id,
      problem: problem._id,
    });
  }

  return res.status(200).json(
    new ApiResponse(
      200,
      { bookmark },
      "Problem bookmarked successfully"
    )
  );
});

const removeBookmark = asyncHandler(async (req, res) => {
  const { problemId } = req.params;

  if (!mongoose.Types.ObjectId.isValid(problemId)) {
    throw new ApiError(400, "Invalid problem ID");
  }

  await ProblemBookmark.findOneAndDelete({
    user: req.user._id,
    problem: problemId,
  });

  return res.status(200).json(
    new ApiResponse(
      200,
      { problemId },
      "Bookmark removed successfully"
    )
  );
});

export {
  getBookmarks,
  addBookmark,
  removeBookmark,
};
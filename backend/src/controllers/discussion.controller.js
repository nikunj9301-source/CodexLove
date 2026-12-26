
import mongoose from "mongoose";

import Discussion from "../models/discussion.model.js";
import DiscussionComment from "../models/discussion-comment.model.js";
import Problem from "../models/problem.model.js";

import ApiError from "../utils/ApiError.js";
import ApiResponse from "../utils/ApiResponse.js";
import asyncHandler from "../utils/asyncHandler.js";

const AUTHOR_FIELDS = "fullName username avatar";

const getPagination = (req) => {
  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
  const limit = Math.min(
    50,
    Math.max(1, Number.parseInt(req.query.limit, 10) || 10)
  );

  return { page, limit, skip: (page - 1) * limit };
};

const validateId = (id, label) => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(400, `Invalid ${label}`);
  }
};

const getPublishedProblem = async (slug) => {
  const problem = await Problem.findOne({
    slug,
    status: "published",
  }).select("_id title slug");

  if (!problem) {
    throw new ApiError(404, "Problem not found");
  }

  return problem;
};

const getDiscussion = async (discussionId) => {
  validateId(discussionId, "discussion ID");

  const discussion = await Discussion.findById(discussionId)
    .populate("author", AUTHOR_FIELDS)
    .populate("problem", "title slug status");

  if (!discussion || discussion.problem?.status !== "published") {
    throw new ApiError(404, "Discussion not found");
  }

  return discussion;
};

const ensureOwner = (document, userId, label) => {
  if (!document.author._id.equals(userId)) {
    throw new ApiError(403, `You cannot modify this ${label}`);
  }
};

// GET /api/v1/discussions/problems/:slug
export const getProblemDiscussions = asyncHandler(
  async (req, res) => {
    const problem = await getPublishedProblem(req.params.slug);
    const { page, limit, skip } = getPagination(req);

    const filter = { problem: problem._id };

    const [discussions, total] = await Promise.all([
      Discussion.find(filter)
        .populate("author", AUTHOR_FIELDS)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),

      Discussion.countDocuments(filter),
    ]);

    const commentCounts = await DiscussionComment.aggregate([
      {
        $match: {
          discussion: {
            $in: discussions.map((item) => item._id),
          },
        },
      },
      {
        $group: {
          _id: "$discussion",
          count: { $sum: 1 },
        },
      },
    ]);

    const counts = new Map(
      commentCounts.map((item) => [
        item._id.toString(),
        item.count,
      ])
    );

    const items = discussions.map((item) => ({
      ...item,
      commentCount: counts.get(item._id.toString()) || 0,
    }));

    return res.status(200).json(
      new ApiResponse(
        200,
        {
          problem,
          discussions: items,
          pagination: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit),
          },
        },
        "Discussions fetched successfully"
      )
    );
  }
);

// POST /api/v1/discussions/problems/:slug
export const createDiscussion = asyncHandler(
  async (req, res) => {
    const problem = await getPublishedProblem(req.params.slug);

    const title =
      typeof req.body.title === "string"
        ? req.body.title.trim()
        : "";

    const content =
      typeof req.body.content === "string"
        ? req.body.content.trim()
        : "";

    if (title.length < 5 || title.length > 150) {
      throw new ApiError(
        400,
        "Discussion title must be between 5 and 150 characters"
      );
    }

    if (content.length < 10 || content.length > 10000) {
      throw new ApiError(
        400,
        "Discussion content must be between 10 and 10000 characters"
      );
    }

    const discussion = await Discussion.create({
      problem: problem._id,
      author: req.user._id,
      title,
      content,
    });

    const populated = await Discussion.findById(discussion._id)
      .populate("author", AUTHOR_FIELDS)
      .lean();

    return res.status(201).json(
      new ApiResponse(
        201,
        populated,
        "Discussion created successfully"
      )
    );
  }
);

// GET /api/v1/discussions/:discussionId
export const getDiscussionById = asyncHandler(
  async (req, res) => {
    const discussion = await getDiscussion(
      req.params.discussionId
    );

    return res.status(200).json(
      new ApiResponse(
        200,
        discussion,
        "Discussion fetched successfully"
      )
    );
  }
);

// PATCH /api/v1/discussions/:discussionId
export const updateDiscussion = asyncHandler(
  async (req, res) => {
    const discussion = await getDiscussion(
      req.params.discussionId
    );

    ensureOwner(discussion, req.user._id, "discussion");

    const updates = {};

    if (req.body.title !== undefined) {
      if (typeof req.body.title !== "string") {
        throw new ApiError(400, "Invalid discussion title");
      }

      updates.title = req.body.title.trim();

      if (
        updates.title.length < 5 ||
        updates.title.length > 150
      ) {
        throw new ApiError(
          400,
          "Title must be between 5 and 150 characters"
        );
      }
    }

    if (req.body.content !== undefined) {
      if (typeof req.body.content !== "string") {
        throw new ApiError(400, "Invalid discussion content");
      }

      updates.content = req.body.content.trim();

      if (
        updates.content.length < 10 ||
        updates.content.length > 10000
      ) {
        throw new ApiError(
          400,
          "Content must be between 10 and 10000 characters"
        );
      }
    }

    if (Object.keys(updates).length === 0) {
      throw new ApiError(400, "No valid updates provided");
    }

    Object.assign(discussion, updates);
    await discussion.save();

    const populated = await Discussion.findById(discussion._id)
      .populate("author", AUTHOR_FIELDS)
      .lean();

    return res.status(200).json(
      new ApiResponse(
        200,
        populated,
        "Discussion updated successfully"
      )
    );
  }
);

// DELETE /api/v1/discussions/:discussionId
export const deleteDiscussion = asyncHandler(
  async (req, res) => {
    const discussion = await getDiscussion(
      req.params.discussionId
    );

    ensureOwner(discussion, req.user._id, "discussion");

    await DiscussionComment.deleteMany({
      discussion: discussion._id,
    });

    await discussion.deleteOne();

    return res.status(200).json(
      new ApiResponse(
        200,
        null,
        "Discussion and its comments deleted successfully"
      )
    );
  }
);

// GET /api/v1/discussions/:discussionId/comments
export const getDiscussionComments = asyncHandler(
  async (req, res) => {
    const discussion = await getDiscussion(
      req.params.discussionId
    );

    const { page, limit, skip } = getPagination(req);
    const filter = { discussion: discussion._id };

    const [comments, total] = await Promise.all([
      DiscussionComment.find(filter)
        .populate("author", AUTHOR_FIELDS)
        .sort({ createdAt: 1 })
        .skip(skip)
        .limit(limit)
        .lean(),

      DiscussionComment.countDocuments(filter),
    ]);

    return res.status(200).json(
      new ApiResponse(
        200,
        {
          comments,
          pagination: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit),
          },
        },
        "Comments fetched successfully"
      )
    );
  }
);

// POST /api/v1/discussions/:discussionId/comments
export const createComment = asyncHandler(
  async (req, res) => {
    const discussion = await getDiscussion(
      req.params.discussionId
    );

    const content =
      typeof req.body.content === "string"
        ? req.body.content.trim()
        : "";

    if (content.length < 1 || content.length > 3000) {
      throw new ApiError(
        400,
        "Comment must be between 1 and 3000 characters"
      );
    }

    const comment = await DiscussionComment.create({
      discussion: discussion._id,
      author: req.user._id,
      content,
    });

    const populated = await DiscussionComment.findById(
      comment._id
    )
      .populate("author", AUTHOR_FIELDS)
      .lean();

    return res.status(201).json(
      new ApiResponse(
        201,
        populated,
        "Comment added successfully"
      )
    );
  }
);

// PATCH /api/v1/discussions/comments/:commentId
export const updateComment = asyncHandler(
  async (req, res) => {
    validateId(req.params.commentId, "comment ID");

    const comment = await DiscussionComment.findById(
      req.params.commentId
    ).populate("author", AUTHOR_FIELDS);

    if (!comment) {
      throw new ApiError(404, "Comment not found");
    }

    ensureOwner(comment, req.user._id, "comment");

    const content =
      typeof req.body.content === "string"
        ? req.body.content.trim()
        : "";

    if (content.length < 1 || content.length > 3000) {
      throw new ApiError(
        400,
        "Comment must be between 1 and 3000 characters"
      );
    }

    comment.content = content;
    await comment.save();

    const populated = await DiscussionComment.findById(
      comment._id
    )
      .populate("author", AUTHOR_FIELDS)
      .lean();

    return res.status(200).json(
      new ApiResponse(
        200,
        populated,
        "Comment updated successfully"
      )
    );
  }
);

// DELETE /api/v1/discussions/comments/:commentId
export const deleteComment = asyncHandler(
  async (req, res) => {
    validateId(req.params.commentId, "comment ID");

    const comment = await DiscussionComment.findById(
      req.params.commentId
    );

    if (!comment) {
      throw new ApiError(404, "Comment not found");
    }

    if (!comment.author.equals(req.user._id)) {
      throw new ApiError(
        403,
        "You cannot delete this comment"
      );
    }

    await comment.deleteOne();

    return res.status(200).json(
      new ApiResponse(
        200,
        null,
        "Comment deleted successfully"
      )
    );
  }
);

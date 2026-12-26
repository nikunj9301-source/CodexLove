
import mongoose from "mongoose";

const discussionCommentSchema = new mongoose.Schema(
  {
    discussion: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Discussion",
      required: true,
      index: true,
    },
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    content: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 3000,
    },
  },
  { timestamps: true }
);

discussionCommentSchema.index({ discussion: 1, createdAt: 1 });

const DiscussionComment = mongoose.model(
  "DiscussionComment",
  discussionCommentSchema
);

export default DiscussionComment;

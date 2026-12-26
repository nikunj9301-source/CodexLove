
import mongoose from "mongoose";

const discussionSchema = new mongoose.Schema(
  {
    problem: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Problem",
      required: true,
      index: true,
    },
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 5,
      maxlength: 150,
    },
    content: {
      type: String,
      required: true,
      trim: true,
      minlength: 10,
      maxlength: 10000,
    },
  },
  { timestamps: true }
);

discussionSchema.index({ problem: 1, createdAt: -1 });
discussionSchema.index({ author: 1, createdAt: -1 });

const Discussion = mongoose.model("Discussion", discussionSchema);

export default Discussion;

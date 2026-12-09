
import mongoose from "mongoose";

const testCaseSchema = new mongoose.Schema(
  {
    problemId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Problem",
      required: true,
      index: true,
    },

    input: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
    },

    expectedOutput: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
    },

    isHidden: {
      type: Boolean,
      default: false,
      index: true,
    },

    order: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
  }
);

// Retrieve test cases in their intended order
testCaseSchema.index({ problemId: 1, order: 1 });

const TestCase = mongoose.model("TestCase", testCaseSchema);

export default TestCase;

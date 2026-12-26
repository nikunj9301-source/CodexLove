
import mongoose from "mongoose";

const testCaseResultSchema = new mongoose.Schema(
  {
    testCaseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "TestCase",
      required: true,
    },

    judge0Token: {
      type: String,
      default: null,
    },

    status: {
      type: String,
      enum: ["QUEUED", "PROCESSING", "COMPLETED", "FAILED"],
      default: "QUEUED",
    },

    verdict: {
      type: String,
      enum: [
        "PENDING",
        "ACCEPTED",
        "WRONG_ANSWER",
        "TIME_LIMIT_EXCEEDED",
        "MEMORY_LIMIT_EXCEEDED",
        "RUNTIME_ERROR",
        "COMPILATION_ERROR",
        "INTERNAL_ERROR",
      ],
      default: "PENDING",
    },

    executionTime: {
      type: Number,
      default: 0,
      min: 0,
    },

    memory: {
      type: Number,
      default: 0,
      min: 0,
    },

    // Persist actual output for public testcases only.
    actualOutput: {
      type: mongoose.Schema.Types.Mixed,
      default: undefined,
    },
  },
  { _id: false }
);

const submissionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    problemId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Problem",
      required: true,
    },

    sourceCode: {
      type: String,
      required: true,
      maxlength: 50000,
    },

    language: {
      type: String,
      enum: ["javascript"],
      default: "javascript",
      required: true,
    },

    mode: {
      type: String,
      enum: ["run", "submit"],
      required: true,
    },

    status: {
      type: String,
      enum: ["QUEUED", "PROCESSING", "COMPLETED", "FAILED"],
      default: "QUEUED",
      required: true,
    },

    verdict: {
      type: String,
      enum: [
        "PENDING",
        "ACCEPTED",
        "WRONG_ANSWER",
        "TIME_LIMIT_EXCEEDED",
        "RUNTIME_ERROR",
        "COMPILATION_ERROR",
        "INTERNAL_ERROR",
        "MEMORY_LIMIT_EXCEEDED",
      ],
      default: "PENDING",
    },

    // Identifies the worker that currently owns execution.
    executionLeaseToken: {
      type: String,
      default: null,
    },

    // Ownership expires unless the worker periodically renews it.
    executionLeaseExpiresAt: {
      type: Date,
      default: null,
    },

    totalTestCases: {
      type: Number,
      default: 0,
      min: 0,
    },

    passedTestCases: {
      type: Number,
      default: 0,
      min: 0,
    },

    executionTime: {
      type: Number,
      default: 0,
      min: 0,
    },

    memory: {
      type: Number,
      default: 0,
      min: 0,
    },

    errorMessage: {
      type: String,
      default: null,
      maxlength: 2000,
    },

    testCaseResults: {
      type: [testCaseResultSchema],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

// Submission history indexes
submissionSchema.index({ userId: 1, createdAt: -1 });
submissionSchema.index({ problemId: 1, createdAt: -1 });

// Supports finding submissions with expired execution leases.
submissionSchema.index({
  status: 1,
  executionLeaseExpiresAt: 1,
});

const Submission = mongoose.model("Submission", submissionSchema);

export default Submission;

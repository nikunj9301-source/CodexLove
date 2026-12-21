
import mongoose from "mongoose";

const exampleSchema = new mongoose.Schema(
  {
    input: {
      type: String,
      required: true,
    },

    output: {
      type: String,
      required: true,
    },

    explanation: {
      type: String,
      default: "",
    },
  },
  {
    _id: false,
  }
);

const problemSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150,
    },

    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },

    description: {
      type: String,
      required: true,
    },

    difficulty: {
      type: String,
      enum: ["Easy", "Medium", "Hard"],
      required: true,
      index: true,
    },

    topics: {
      type: [String],
      default: [],
    },

    constraints: {
      type: [String],
      default: [],
    },

    examples: {
      type: [exampleSchema],
      validate: {
        validator: (examples) => examples.length > 0,
        message: "At least one example is required",
      },
    },

    functionName: {
      type: String,
      required: true,
      trim: true,
    },

    starterCode: {
      type: String,
      required: true,
    },

    timeLimit: {
  type: Number,
  default: 2,
  min: [1, "Time limit must be at least 1 second."],
  max: [10, "Time limit cannot exceed 10 seconds."],
  validate: {
    validator: Number.isInteger,
    message: "Time limit must be a whole number of seconds.",
  },
},

memoryLimit: {
  type: Number,
  default: 128,
  min: [64, "Memory limit must be at least 64 MB."],
  max: [512, "Memory limit cannot exceed 512 MB."],
  validate: {
    validator: Number.isInteger,
    message: "Memory limit must be a whole number of MB.",
  },
},

    status: {
      type: String,
      enum: ["draft", "published", "archived"],
      default: "draft",
      index: true,
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

// Useful compound index for problem filtering
problemSchema.index({ status: 1, difficulty: 1 });

const Problem = mongoose.model("Problem", problemSchema);

export default Problem;

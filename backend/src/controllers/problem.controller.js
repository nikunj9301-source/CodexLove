
import Problem from "../models/problem.model.js";
import ApiError from "../utils/ApiError.js";
import ApiResponse from "../utils/ApiResponse.js";
import asyncHandler from "../utils/asyncHandler.js";
import mongoose from "mongoose";
import TestCase from "../models/testcase.model.js";

const createProblem = asyncHandler(async (req, res) => {
  const {
    title,
    slug,
    description,
    difficulty,
    topics,
    constraints,
    examples,
    functionName,
    starterCode,
    timeLimit,
    memoryLimit,
    status,
  } = req.body;

  // Validate required fields
  if (
    !title?.trim() ||
    !slug?.trim() ||
    !description?.trim() ||
    !difficulty ||
    !functionName?.trim() ||
    !starterCode?.trim()
  ) {
    throw new ApiError(400, "Required problem fields are missing");
  }

  // Validate difficulty
  if (!["Easy", "Medium", "Hard"].includes(difficulty)) {
    throw new ApiError(400, "Invalid problem difficulty");
  }

  // Validate slug format
  const normalizedSlug = slug.trim().toLowerCase();

  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(normalizedSlug)) {
    throw new ApiError(400, "Invalid problem slug");
  }

  // Validate optional fields
  if (topics !== undefined && !Array.isArray(topics)) {
    throw new ApiError(400, "Topics must be an array");
  }

  if (constraints !== undefined && !Array.isArray(constraints)) {
    throw new ApiError(400, "Constraints must be an array");
  }

  if (!Array.isArray(examples) || examples.length === 0) {
    throw new ApiError(400, "At least one example is required");
  }

  // Validate example structure
  for (const example of examples) {
    if (
      typeof example.input !== "string" ||
      !example.input.trim() ||
      typeof example.output !== "string" ||
      !example.output.trim()
    ) {
      throw new ApiError(400, "Each example needs input and output");
    }
  }

  // Validate execution limits
  if (
    timeLimit !== undefined &&
    (!Number.isFinite(timeLimit) || timeLimit <= 0)
  ) {
    throw new ApiError(400, "Invalid time limit");
  }

  if (
    memoryLimit !== undefined &&
    (!Number.isFinite(memoryLimit) || memoryLimit <= 0)
  ) {
    throw new ApiError(400, "Invalid memory limit");
  }

  if (
    status !== undefined &&
    !["draft", "published", "archived"].includes(status)
  ) {
    throw new ApiError(400, "Invalid problem status");
  }

  // Publishing requires public and hidden test cases
if (status === "published") {
  throw new ApiError(
    400,
    "Create the problem as a draft, add public and hidden test cases, then publish it"
  );
}
  // Check duplicate slug
  const existingProblem = await Problem.findOne({
    slug: normalizedSlug,
  });

  if (existingProblem) {
    throw new ApiError(409, "Problem slug already exists");
  }

  // Create problem
  const problem = await Problem.create({
    title: title.trim(),
    slug: normalizedSlug,
    description: description.trim(),
    difficulty,
    topics: topics ?? [],
    constraints: constraints ?? [],
    examples,
    functionName: functionName.trim(),
    starterCode,
    timeLimit,
    memoryLimit,
    status: status ?? "draft",
    createdBy: req.user._id,
  });

  return res.status(201).json(
    new ApiResponse(
      201,
      problem,
      "Problem created successfully"
    )
  );
});


const getAllProblems = asyncHandler(async (req, res) => {
  // Read query parameters
  const {
    page = 1,
    limit = 10,
    difficulty,
    topic,
    search,
  } = req.query;

  // Validate pagination
  const pageNumber = Number(page);
  const limitNumber = Number(limit);

  if (
    !Number.isInteger(pageNumber) ||
    pageNumber < 1 ||
    !Number.isInteger(limitNumber) ||
    limitNumber < 1 ||
    limitNumber > 50
  ) {
    throw new ApiError(400, "Invalid pagination parameters");
  }

  // Build database filter
  const filter = {
    status: "published",
  };

  // Filter by difficulty
  if (difficulty) {
    if (!["Easy", "Medium", "Hard"].includes(difficulty)) {
      throw new ApiError(400, "Invalid difficulty filter");
    }

    filter.difficulty = difficulty;
  }

  // Filter by topic (case-insensitive exact match)
  if (topic) {
    filter.topics = {
      $regex: `^${topic.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`,
      $options: "i",
    };
  }

  // Search problem title
  if (search) {
    const escapedSearch = search.replace(
      /[.*+?^${}()|[\]\\]/g,
      "\\$&"
    );

    filter.title = {
      $regex: escapedSearch,
      $options: "i",
    };
  }

  // Count matching problems
  const totalProblems = await Problem.countDocuments(filter);

  // Fetch paginated problems
  const problems = await Problem.find(filter)
    .select(
      "title slug difficulty topics examples status createdAt"
    )
    .sort({ createdAt: -1 })
    .skip((pageNumber - 1) * limitNumber)
    .limit(limitNumber)
    .lean();

  const totalPages = Math.ceil(totalProblems / limitNumber);

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        problems,
        pagination: {
          currentPage: pageNumber,
          limit: limitNumber,
          totalProblems,
          totalPages,
          hasNextPage: pageNumber < totalPages,
          hasPreviousPage: pageNumber > 1,
        },
      },
      "Problems fetched successfully"
    )
  );
});


const getProblemBySlug = asyncHandler(async (req, res) => {
  const { slug } = req.params;

  if (!slug?.trim()) {
    throw new ApiError(400, "Problem slug is required");
  }

  // Fetch only published problems
  const problem = await Problem.findOne({
    slug: slug.trim().toLowerCase(),
    status: "published",
  }).select(
    "title slug description difficulty topics constraints examples functionName starterCode timeLimit memoryLimit createdAt"
  );

  if (!problem) {
    throw new ApiError(404, "Problem not found");
  }

  return res.status(200).json(
    new ApiResponse(
      200,
      problem,
      "Problem fetched successfully"
    )
  );
});


const updateProblem = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const updates = req.body;

  // Validate MongoDB ObjectId
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(400, "Invalid problem ID");
  }

  // Allowed fields for updating
  const allowedFields = [
    "title",
    "slug",
    "description",
    "difficulty",
    "topics",
    "constraints",
    "examples",
    "functionName",
    "starterCode",
    "timeLimit",
    "memoryLimit",
    "status",
  ];

  const requestedFields = Object.keys(updates);

  if (requestedFields.length === 0) {
    throw new ApiError(400, "No update fields provided");
  }

  // Reject fields that are not allowed
  const invalidFields = requestedFields.filter(
    (field) => !allowedFields.includes(field)
  );

  if (invalidFields.length > 0) {
    throw new ApiError(400, "Invalid update fields");
  }

  // Find existing problem
  const problem = await Problem.findById(id);

  if (!problem) {
    throw new ApiError(404, "Problem not found");
  }

  // Validate title
  if (updates.title !== undefined) {
    if (
      typeof updates.title !== "string" ||
      !updates.title.trim() ||
      updates.title.trim().length > 150
    ) {
      throw new ApiError(400, "Invalid problem title");
    }

    problem.title = updates.title.trim();
  }

  // Validate slug
  if (updates.slug !== undefined) {
    if (typeof updates.slug !== "string") {
      throw new ApiError(400, "Invalid problem slug");
    }

    const normalizedSlug = updates.slug.trim().toLowerCase();

    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(normalizedSlug)) {
      throw new ApiError(400, "Invalid problem slug");
    }

    const duplicateSlug = await Problem.findOne({
      slug: normalizedSlug,
      _id: { $ne: id },
    });

    if (duplicateSlug) {
      throw new ApiError(409, "Problem slug already exists");
    }

    problem.slug = normalizedSlug;
  }

  // Validate description
  if (updates.description !== undefined) {
    if (
      typeof updates.description !== "string" ||
      !updates.description.trim()
    ) {
      throw new ApiError(400, "Invalid problem description");
    }

    problem.description = updates.description.trim();
  }

  // Validate difficulty
  if (updates.difficulty !== undefined) {
    if (!["Easy", "Medium", "Hard"].includes(updates.difficulty)) {
      throw new ApiError(400, "Invalid problem difficulty");
    }

    problem.difficulty = updates.difficulty;
  }

  // Validate topics and constraints
  for (const field of ["topics", "constraints"]) {
    if (updates[field] !== undefined) {
      if (
        !Array.isArray(updates[field]) ||
        !updates[field].every(
          (item) => typeof item === "string" && item.trim()
        )
      ) {
        throw new ApiError(400, `${field} must be an array of non-empty strings`);
      }

      problem[field] = updates[field].map((item) => item.trim());
    }
  }

  // Validate examples
  if (updates.examples !== undefined) {
    if (
      !Array.isArray(updates.examples) ||
      updates.examples.length === 0
    ) {
      throw new ApiError(400, "At least one example is required");
    }

    for (const example of updates.examples) {
      if (
        !example ||
        typeof example.input !== "string" ||
        !example.input.trim() ||
        typeof example.output !== "string" ||
        !example.output.trim() ||
        (example.explanation !== undefined &&
          typeof example.explanation !== "string")
      ) {
        throw new ApiError(400, "Invalid example structure");
      }
    }

    problem.examples = updates.examples;
  }

  // Validate function name
  if (updates.functionName !== undefined) {
    if (
      typeof updates.functionName !== "string" ||
      !updates.functionName.trim()
    ) {
      throw new ApiError(400, "Invalid function name");
    }

    problem.functionName = updates.functionName.trim();
  }

  // Validate starter code
  if (updates.starterCode !== undefined) {
    if (
      typeof updates.starterCode !== "string" ||
      !updates.starterCode.trim()
    ) {
      throw new ApiError(400, "Invalid starter code");
    }

    problem.starterCode = updates.starterCode;
  }

  // Validate execution limits
  for (const field of ["timeLimit", "memoryLimit"]) {
    if (updates[field] !== undefined) {
      if (
        typeof updates[field] !== "number" ||
        !Number.isFinite(updates[field]) ||
        updates[field] <= 0
      ) {
        throw new ApiError(400, `Invalid ${field}`);
      }

      problem[field] = updates[field];
    }
  }

  // Validate status
  if (updates.status !== undefined) {
    if (!["draft", "published", "archived"].includes(updates.status)) {
      throw new ApiError(400, "Invalid problem status");
    }

    // Publishing requires public and hidden test cases
    if (updates.status === "published") {
      const publicCount = await TestCase.countDocuments({
        problemId: id,
        isHidden: false,
      });

      const hiddenCount = await TestCase.countDocuments({
        problemId: id,
        isHidden: true,
      });

      if (publicCount < 1 || hiddenCount < 1) {
        throw new ApiError(
          400,
          "Add at least one public and one hidden test case before publishing"
        );
      }
    }

    problem.status = updates.status;
  }

  // Save updated problem
  await problem.save();

  return res.status(200).json(
    new ApiResponse(
      200,
      problem,
      "Problem updated successfully"
    )
  );
});


const archiveProblem = asyncHandler(async (req, res) => {
  const { id } = req.params;

  // Validate MongoDB ObjectId
  if (!/^[0-9a-fA-F]{24}$/.test(id)) {
    throw new ApiError(400, "Invalid problem ID");
  }

  // Find problem
  const problem = await Problem.findById(id);

  if (!problem) {
    throw new ApiError(404, "Problem not found");
  }

  // Prevent archiving an already archived problem
  if (problem.status === "archived") {
    throw new ApiError(400, "Problem is already archived");
  }

  // Soft delete
  problem.status = "archived";

  await problem.save();

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        _id: problem._id,
        title: problem.title,
        slug: problem.slug,
        status: problem.status,
      },
      "Problem archived successfully"
    )
  );
});


const addTestCase = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { input, expectedOutput, isHidden, order } = req.body;

  // Validate problem ID
  if (!/^[0-9a-fA-F]{24}$/.test(id)) {
    throw new ApiError(400, "Invalid problem ID");
  }

  // Validate input and expected output
  if (input === undefined || expectedOutput === undefined) {
    throw new ApiError(400, "Input and expected output are required");
  }

  // Validate hidden flag
  if (isHidden !== undefined && typeof isHidden !== "boolean") {
    throw new ApiError(400, "isHidden must be a boolean");
  }

  // Validate order
  if (
    order !== undefined &&
    (!Number.isInteger(order) || order < 0)
  ) {
    throw new ApiError(400, "Invalid test case order");
  }

  // Check whether problem exists
  const problem = await Problem.findById(id);

  if (!problem) {
    throw new ApiError(404, "Problem not found");
  }

  if (problem.status === "archived") {
    throw new ApiError(400, "Cannot add test cases to an archived problem");
  }

  // Create test case
  const testCase = await TestCase.create({
    problemId: id,
    input,
    expectedOutput,
    isHidden: isHidden ?? false,
    order: order ?? 0,
  });

  return res.status(201).json(
    new ApiResponse(
      201,
      {
        _id: testCase._id,
        problemId: testCase.problemId,
        input: testCase.input,
        expectedOutput: testCase.expectedOutput,
        isHidden: testCase.isHidden,
        order: testCase.order,
      },
      "Test case added successfully"
    )
  );
});


const getProblemTestCases = asyncHandler(async (req, res) => {
  const { id } = req.params;

  // Validate problem ID
  if (!/^[0-9a-fA-F]{24}$/.test(id)) {
    throw new ApiError(400, "Invalid problem ID");
  }

  // Check whether problem exists
  const problem = await Problem.findById(id).select("_id title slug");

  if (!problem) {
    throw new ApiError(404, "Problem not found");
  }

  // Retrieve all test cases in execution order
  const testCases = await TestCase.find({
    problemId: id,
  })
    .sort({ order: 1, createdAt: 1 })
    .select("_id problemId input expectedOutput isHidden order createdAt");

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        problem,
        totalTestCases: testCases.length,
        testCases,
      },
      "Test cases fetched successfully"
    )
  );
});


const updateTestCase = asyncHandler(async (req, res) => {
  const { id, testCaseId } = req.params;

  if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
    throw new ApiError(400, "Invalid update payload");
  }

  const { input, expectedOutput, isHidden, order } = req.body;

  // Validate IDs
  if (
    !/^[0-9a-fA-F]{24}$/.test(id) ||
    !/^[0-9a-fA-F]{24}$/.test(testCaseId)
  ) {
    throw new ApiError(400, "Invalid problem or test case ID");
  }

  const allowedFields = ["input", "expectedOutput", "isHidden", "order"];
  const requestedFields = Object.keys(req.body);

  if (requestedFields.length === 0) {
    throw new ApiError(400, "No update fields provided");
  }

  if (requestedFields.some((field) => !allowedFields.includes(field))) {
    throw new ApiError(400, "Invalid update fields");
  }

  // Check problem
  const problem = await Problem.findById(id);

  if (!problem) {
    throw new ApiError(404, "Problem not found");
  }

  if (problem.status === "archived") {
    throw new ApiError(400, "Cannot update test cases of an archived problem");
  }

  // Find test case belonging to this problem
  const testCase = await TestCase.findOne({
    _id: testCaseId,
    problemId: id,
  });

  if (!testCase) {
    throw new ApiError(404, "Test case not found for this problem");
  }

  // Validate and update input
  if (input !== undefined) {
    testCase.input = input;
  }

  // Validate and update expected output
  if (expectedOutput !== undefined) {
    testCase.expectedOutput = expectedOutput;
  }

  // Validate hidden flag
 // Validate hidden flag and preserve publication requirements
if (isHidden !== undefined) {
  if (typeof isHidden !== "boolean") {
    throw new ApiError(400, "isHidden must be a boolean");
  }

  if (problem.status === "published" && isHidden !== testCase.isHidden) {
    const remainingCases = await TestCase.countDocuments({
  problemId: id,
  _id: { $ne: testCaseId },
  isHidden: !isHidden,
});

    if (remainingCases === 0) {
      throw new ApiError(
        400,
        "A published problem must have at least one public and one hidden test case"
      );
    }
  }

  testCase.isHidden = isHidden;
}

  // Validate order
  if (order !== undefined) {
    if (!Number.isInteger(order) || order < 0) {
      throw new ApiError(400, "Invalid test case order");
    }

    testCase.order = order;
  }

  await testCase.save();

  return res.status(200).json(
    new ApiResponse(
      200,
      testCase,
      "Test case updated successfully"
    )
  );
});

const deleteTestCase = asyncHandler(async (req, res) => {
  const { id, testCaseId } = req.params;

  // Validate IDs
  if (
    !/^[0-9a-fA-F]{24}$/.test(id) ||
    !/^[0-9a-fA-F]{24}$/.test(testCaseId)
  ) {
    throw new ApiError(400, "Invalid problem or test case ID");
  }

  // Check problem
  const problem = await Problem.findById(id);

  if (!problem) {
    throw new ApiError(404, "Problem not found");
  }

  if (problem.status === "archived") {
    throw new ApiError(400, "Cannot delete test cases of an archived problem");
  }

  // Find test case belonging to this problem
  const testCase = await TestCase.findOne({
    _id: testCaseId,
    problemId: id,
  });

  if (!testCase) {
    throw new ApiError(404, "Test case not found for this problem");
  }

  // Preserve publication requirements
  if (problem.status === "published") {
    const remainingCases = await TestCase.countDocuments({
      problemId: id,
      _id: { $ne: testCaseId },
    });

    const remainingPublicCases = await TestCase.countDocuments({
      problemId: id,
      _id: { $ne: testCaseId },
      isHidden: false,
    });

    const remainingHiddenCases = await TestCase.countDocuments({
      problemId: id,
      _id: { $ne: testCaseId },
      isHidden: true,
    });

    if (remainingCases === 0 || remainingPublicCases === 0 || remainingHiddenCases === 0) {
      throw new ApiError(
        400,
        "A published problem must have at least one public and one hidden test case"
      );
    }
  }

  await TestCase.findByIdAndDelete(testCaseId);

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        testCaseId,
        problemId: id,
      },
      "Test case deleted successfully"
    )
  );
});

export { createProblem , getAllProblems , 
    getProblemBySlug , updateProblem ,
archiveProblem ,addTestCase ,
getProblemTestCases,updateTestCase,
deleteTestCase,
};

import mongoose from "mongoose";

import Problem from "../models/problem.model.js";
import TestCase from "../models/testcase.model.js";
import Submission from "../models/submission.model.js";

import ApiError from "../utils/ApiError.js";
import ApiResponse from "../utils/ApiResponse.js";
import asyncHandler from "../utils/asyncHandler.js";

import { addExecutionJob } from "../queues/execution.queue.js";

const MAX_SOURCE_CODE_BYTES = 50_000;

const FUNCTION_NAME_PATTERN = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

export const runCode = asyncHandler(async (req, res) => {
    const {
        problemId,
        sourceCode,
        language = "javascript",
    } = req.body;

    // 1. Validate request data.
    if (!problemId || !mongoose.Types.ObjectId.isValid(problemId)) {
        throw new ApiError(400, "A valid problemId is required.");
    }

    if (typeof sourceCode !== "string" || !sourceCode.trim()) {
        throw new ApiError(400, "Source code is required.");
    }

    if (Buffer.byteLength(sourceCode, "utf8") > MAX_SOURCE_CODE_BYTES) {
        throw new ApiError(400, "Source code cannot exceed 50 KB.");
    }

    if (language !== "javascript") {
        throw new ApiError(400, "Only JavaScript is currently supported.");
    }

    // 2. Find a published problem.
    const problem = await Problem.findOne({
        _id: problemId,
        status: "published",
    }).select("_id functionName");

    if (!problem) {
        throw new ApiError(404, "Published problem not found.");
    }

    if (
        typeof problem.functionName !== "string" ||
        !FUNCTION_NAME_PATTERN.test(problem.functionName)
    ) {
        throw new ApiError(
            500,
            "Problem execution configuration is invalid."
        );
    }

    // 3. Validate public testcases before queueing.
    const testCases = await TestCase.find({
        problemId: problem._id,
        isHidden: false,
    })
        .select("_id input")
        .lean();

    if (testCases.length === 0) {
        throw new ApiError(400, "This problem has no public testcases.");
    }

    if (testCases.some((testCase) => !Array.isArray(testCase.input))) {
        throw new ApiError(
            500,
            "Problem testcase configuration is invalid."
        );
    }

    // 4. Create a queued submission.
    const submission = await Submission.create({
        userId: req.user._id,
        problemId: problem._id,
        sourceCode,
        language,
        mode: "run",
        status: "QUEUED",
        verdict: "PENDING",
        totalTestCases: testCases.length,
        passedTestCases: 0,
    });

    // 5. Add the submission to BullMQ.
    try {
        await addExecutionJob(submission._id);
    } catch (error) {
        console.error("Failed to enqueue submission:", error.message);

        // Only mark it failed if a worker has not already claimed it.
        const failedSubmission = await Submission.findOneAndUpdate(
            {
                _id: submission._id,
                status: "QUEUED",
            },
            {
                $set: {
                    status: "FAILED",
                    verdict: "INTERNAL_ERROR",
                    errorMessage: "Execution queue is temporarily unavailable.",
                },
            },
            {
                returnDocument: "after",
            }
        );

        if (!failedSubmission) {
            // A worker may have claimed the job despite an enqueue error.
            const currentSubmission = await Submission.findById(
                submission._id
            ).select("status");

            if (
                currentSubmission &&
                currentSubmission.status !== "QUEUED"
            ) {
                return res.status(202).json(
                    new ApiResponse(
                        202,
                        {
                            submissionId: submission._id,
                            problemId: problem._id,
                            mode: "run",
                            status: currentSubmission.status,
                            verdict: "PENDING",
                        },
                        "Submission accepted for execution."
                    )
                );
            }
        }

        throw new ApiError(
            503,
            "Execution queue is temporarily unavailable. Please try again."
        );
    }

    // 6. Return immediately. The worker executes the code asynchronously.
    return res.status(202).json(
        new ApiResponse(
            202,
            {
                submissionId: submission._id,
                problemId: problem._id,
                mode: "run",
                status: "QUEUED",
                verdict: "PENDING",
                totalTestCases: testCases.length,
                passedTestCases: 0,
            },
            "Submission queued for execution."
        )
    );
});


export const submitCode = asyncHandler(async (req, res) => {
    const {
        problemId,
        sourceCode,
        language = "javascript",
    } = req.body;

    // 1. Validate request data.
    if (!problemId || !mongoose.Types.ObjectId.isValid(problemId)) {
        throw new ApiError(400, "A valid problemId is required.");
    }

    if (typeof sourceCode !== "string" || !sourceCode.trim()) {
        throw new ApiError(400, "Source code is required.");
    }

    if (Buffer.byteLength(sourceCode, "utf8") > MAX_SOURCE_CODE_BYTES) {
        throw new ApiError(400, "Source code cannot exceed 50 KB.");
    }

    if (language !== "javascript") {
        throw new ApiError(400, "Only JavaScript is currently supported.");
    }

    // 2. Find a published problem.
    const problem = await Problem.findOne({
        _id: problemId,
        status: "published",
    }).select("_id functionName");

    if (!problem) {
        throw new ApiError(404, "Published problem not found.");
    }

    if (
        typeof problem.functionName !== "string" ||
        !FUNCTION_NAME_PATTERN.test(problem.functionName)
    ) {
        throw new ApiError(
            500,
            "Problem execution configuration is invalid."
        );
    }

    // 3. Retrieve both public and hidden testcases.
    const testCases = await TestCase.find({
        problemId: problem._id,
    })
        .select("_id input isHidden")
        .lean();

    const hasPublicTestCases = testCases.some(
        (testCase) => testCase.isHidden === false
    );

    const hasHiddenTestCases = testCases.some(
        (testCase) => testCase.isHidden === true
    );

    if (!hasPublicTestCases || !hasHiddenTestCases) {
        throw new ApiError(
            400,
            "This problem must have public and hidden testcases."
        );
    }

    if (testCases.some((testCase) => !Array.isArray(testCase.input))) {
        throw new ApiError(
            500,
            "Problem testcase configuration is invalid."
        );
    }

    // 4. Create a queued submission.
    const submission = await Submission.create({
        userId: req.user._id,
        problemId: problem._id,
        sourceCode,
        language,
        mode: "submit",
        status: "QUEUED",
        verdict: "PENDING",
        totalTestCases: testCases.length,
        passedTestCases: 0,
    });

    // 5. Add the submission to BullMQ.
    try {
        await addExecutionJob(submission._id);
    } catch (error) {
        console.error("Failed to enqueue submission:", error.message);

        const failedSubmission = await Submission.findOneAndUpdate(
            {
                _id: submission._id,
                status: "QUEUED",
            },
            {
                $set: {
                    status: "FAILED",
                    verdict: "INTERNAL_ERROR",
                    errorMessage: "Execution queue is temporarily unavailable.",
                },
            },
            {
                returnDocument: "after",
            }
        );

        if (!failedSubmission) {
            const currentSubmission = await Submission.findById(
                submission._id
            ).select("status verdict");

            if (
                currentSubmission &&
                currentSubmission.status !== "QUEUED"
            ) {
                return res.status(202).json(
                    new ApiResponse(
                        202,
                        {
                            submissionId: submission._id,
                            problemId: problem._id,
                            mode: "submit",
                            status: currentSubmission.status,
                            verdict: currentSubmission.verdict,
                        },
                        "Submission accepted for execution."
                    )
                );
            }
        }

        throw new ApiError(
            503,
            "Execution queue is temporarily unavailable. Please try again."
        );
    }

    // 6. Return immediately. The worker executes all testcases.
    return res.status(202).json(
        new ApiResponse(
            202,
            {
                submissionId: submission._id,
                problemId: problem._id,
                mode: "submit",
                status: "QUEUED",
                verdict: "PENDING",
                totalTestCases: testCases.length,
                passedTestCases: 0,
            },
            "Submission queued for execution."
        )
    );
});

export const getSubmission = asyncHandler(async (req, res) => {
    const { submissionId } = req.params;

    // 1. Validate the submission ID.
    if (!mongoose.Types.ObjectId.isValid(submissionId)) {
        throw new ApiError(400, "Invalid submission ID.");
    }

    // 2. Find the submission belonging to the authenticated user.
    const submission = await Submission.findOne({
        _id: submissionId,
        userId: req.user._id,
    })
        .select(
            "_id problemId language mode status verdict totalTestCases passedTestCases executionTime memory errorMessage testCaseResults createdAt updatedAt"
        )
        .lean();

    if (!submission) {
        throw new ApiError(404, "Submission not found.");
    }

    // 3. Retrieve only public testcase IDs for this problem.
    const publicTestCases = await TestCase.find({
        problemId: submission.problemId,
        isHidden: false,
    })
        .select("_id")
        .lean();

    const publicTestCaseIds = new Set(
        publicTestCases.map((testCase) => testCase._id.toString())
    );

    // 4. Keep only results belonging to public testcases.
    const publicResults = (submission.testCaseResults || [])
        .filter((result) =>
            publicTestCaseIds.has(result.testCaseId.toString())
        )
        .map((result) => {
            const safeResult = {
                testCaseId: result.testCaseId,
                status: result.status,
                verdict: result.verdict,
                executionTime: result.executionTime,
                memory: result.memory,
            };

            // Actual output is available only for public testcases.
            if (
                Object.prototype.hasOwnProperty.call(
                    result,
                    "actualOutput"
                )
            ) {
                safeResult.actualOutput = result.actualOutput;
            }

            return safeResult;
        });

    // 5. Avoid exposing internal execution infrastructure errors.
    const safeErrorMessage =
        submission.verdict === "INTERNAL_ERROR"
            ? "An internal execution error occurred."
            : submission.errorMessage;

    // 6. Return only explicitly permitted fields.
    return res.status(200).json(
        new ApiResponse(
            200,
            {
                submissionId: submission._id,
                problemId: submission.problemId,
                language: submission.language,
                mode: submission.mode,
                status: submission.status,
                verdict: submission.verdict,
                totalTestCases: submission.totalTestCases,
                passedTestCases: submission.passedTestCases,
                executionTime: submission.executionTime,
                memory: submission.memory,
                errorMessage: safeErrorMessage,
                testCaseResults: publicResults,
                createdAt: submission.createdAt,
                updatedAt: submission.updatedAt,
            },
            "Submission retrieved successfully."
        )
    );
});


export const getSubmissionHistory = asyncHandler(async (req, res) => {
    // 1. Read pagination parameters.
    const {
        page = 1,
        limit = 10,
    } = req.query;

    const pageNumber = Number(page);
    const limitNumber = Number(limit);

    // 2. Validate pagination.
    if (
        !Number.isInteger(pageNumber) ||
        pageNumber < 1 ||
        !Number.isInteger(limitNumber) ||
        limitNumber < 1 ||
        limitNumber > 50
    ) {
        throw new ApiError(400, "Invalid pagination parameters");
    }

    // 3. Restrict history to the authenticated user.
    const filter = {
        userId: req.user._id,
    };

    // 4. Fetch submissions and count in parallel.
    const [submissions, totalSubmissions] = await Promise.all([
        Submission.find(filter)
            .select(
                "_id problemId language mode status verdict totalTestCases passedTestCases executionTime memory createdAt"
            )
            .populate({
                path: "problemId",
                select: "title slug",
            })
            .sort({ createdAt: -1 })
            .skip((pageNumber - 1) * limitNumber)
            .limit(limitNumber)
            .lean(),

        Submission.countDocuments(filter),
    ]);

    // 5. Format a safe response.
    const history = submissions.map((submission) => ({
        submissionId: submission._id,
        problemId: submission.problemId?._id ?? submission.problemId,
        problemTitle: submission.problemId?.title ?? "Problem unavailable",
        problemSlug: submission.problemId?.slug ?? null,
        language: submission.language,
        mode: submission.mode,
        status: submission.status,
        verdict: submission.verdict,
        totalTestCases: submission.totalTestCases,
        passedTestCases: submission.passedTestCases,
        executionTime: submission.executionTime,
        memory: submission.memory,
        createdAt: submission.createdAt,
    }));

    // 6. Calculate pagination metadata.
    const totalPages = Math.ceil(totalSubmissions / limitNumber);

    return res.status(200).json(
        new ApiResponse(
            200,
            {
                submissions: history,
                pagination: {
                    currentPage: pageNumber,
                    limit: limitNumber,
                    totalSubmissions,
                    totalPages,
                    hasNextPage: pageNumber < totalPages,
                    hasPreviousPage: pageNumber > 1,
                },
            },
            "Submission history fetched successfully."
        )
    );
});

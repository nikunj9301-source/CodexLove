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

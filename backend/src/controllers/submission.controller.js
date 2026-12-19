
import mongoose from "mongoose";
import { isDeepStrictEqual } from "node:util";

import Problem from "../models/problem.model.js";
import TestCase from "../models/testcase.model.js";
import Submission from "../models/submission.model.js";

import ApiError from "../utils/ApiError.js";
import ApiResponse from "../utils/ApiResponse.js";
import asyncHandler from "../utils/asyncHandler.js";

import { executeJavaScript } from "../services/execution/docker.service.js";

import {
  createExecutionHarness,
  parseExecutionResult,
} from "../services/execution/execution-harness.service.js";

const MAX_SOURCE_CODE_BYTES = 50_000;

const FUNCTION_NAME_PATTERN = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

// Normalize values to JSON-compatible data before comparing.
function normalizeOutput(value) {
  return JSON.parse(JSON.stringify(value));
}

function outputsMatch(actual, expected) {
  try {
    return isDeepStrictEqual(
      normalizeOutput(actual),
      normalizeOutput(expected)
    );
  } catch {
    return false;
  }
}

export const runCode = asyncHandler(async (req, res) => {
  const { problemId, sourceCode, language = "javascript" } = req.body;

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
  throw new ApiError(500, "Problem execution configuration is invalid.");
}

  // 3. Fetch public testcases only.
  const testCases = await TestCase.find({
    problemId: problem._id,
    isHidden: false,
  })
    .sort({ order: 1, createdAt: 1 })
    .select("_id input expectedOutput")
    .lean();

  if (testCases.length === 0) {
    throw new ApiError(400, "This problem has no public testcases.");
  }

  // Validate all testcase inputs before creating a submission.
  if (testCases.some((testCase) => !Array.isArray(testCase.input))) {
    throw new ApiError(
      500,
      "Problem testcase configuration is invalid."
    );
  }

  // 4. Create a submission record.
  const submission = await Submission.create({
    userId: req.user._id,
    problemId: problem._id,
    sourceCode,
    language,
    mode: "run",
    status: "PROCESSING",
    verdict: "PENDING",
    totalTestCases: testCases.length,
  });

  const results = [];
  let passedTestCases = 0;
  let totalExecutionTime = 0;
  let finalVerdict = "ACCEPTED";
  let errorMessage = null;
  let infrastructureFailure = false;

  try {
    // 5. Execute public testcases one by one.
    for (const testCase of testCases) {
      const harness = createExecutionHarness({
        sourceCode,
        functionName: problem.functionName,
        input: testCase.input,
      });

      const dockerResult = await executeJavaScript(harness.source);

      totalExecutionTime += dockerResult.durationMs;

      let testcaseVerdict;
      let actualOutput;

      if (dockerResult.timedOut) {
        testcaseVerdict = "TIME_LIMIT_EXCEEDED";
        errorMessage = "Execution time limit exceeded.";
      } else if (dockerResult.outputLimitExceeded) {
        testcaseVerdict = "RUNTIME_ERROR";
        errorMessage = "Execution output exceeded the allowed limit.";
      } else if (dockerResult.exitCode !== 0) {
        if (dockerResult.stderr.includes("SyntaxError")) {
          testcaseVerdict = "COMPILATION_ERROR";
          errorMessage = "Submitted JavaScript contains a syntax error.";
        } else {
          testcaseVerdict = "INTERNAL_ERROR";
          errorMessage = "Execution environment failed.";
          infrastructureFailure = true;
        }
      } else {
        let executionResult;

        try {
          executionResult = parseExecutionResult(
            dockerResult.stdout,
            harness.resultMarker
          );
        } catch {
          testcaseVerdict = "INTERNAL_ERROR";
          errorMessage = "Could not read the execution result.";
          infrastructureFailure = true;
        }

        if (executionResult) {
          if (!executionResult.ok) {
            testcaseVerdict = "RUNTIME_ERROR";
            errorMessage = (
  executionResult.error?.message || "Runtime error occurred."
).slice(0, 1000);
          } else {
            actualOutput = executionResult.result;

            testcaseVerdict = outputsMatch(
              actualOutput,
              testCase.expectedOutput
            )
              ? "ACCEPTED"
              : "WRONG_ANSWER";
          }
        }
      }

      if (testcaseVerdict === "ACCEPTED") {
        passedTestCases += 1;
      } else if (finalVerdict === "ACCEPTED") {
        finalVerdict = testcaseVerdict;
      }

      results.push({
        testCaseId: testCase._id,
        verdict: testcaseVerdict,
        actualOutput,
        executionTime: dockerResult.durationMs,
      });

      // Stop if execution infrastructure has failed.
      if (infrastructureFailure) {
        break;
      }
    }

    if (infrastructureFailure) {
      finalVerdict = "INTERNAL_ERROR";
    }

    // 6. Persist final submission results.
    submission.status = infrastructureFailure ? "FAILED" : "COMPLETED";
    submission.verdict = finalVerdict;
    submission.totalTestCases = testCases.length;
    submission.passedTestCases = passedTestCases;
    submission.executionTime = totalExecutionTime;
    submission.errorMessage = errorMessage;

    submission.testCaseResults = results.map((result) => ({
  testCaseId: result.testCaseId,
  status:
    result.verdict === "INTERNAL_ERROR"
      ? "FAILED"
      : "COMPLETED",
  verdict: result.verdict,
  executionTime: result.executionTime,
}));

    await submission.save();

    // 7. Return results. Expected outputs are never included.
    return res.status(200).json(
      new ApiResponse(
        200,
        {
          submissionId: submission._id,
          problemId: problem._id,
          mode: "run",
          status: submission.status,
          verdict: submission.verdict,
          totalTestCases: submission.totalTestCases,
          passedTestCases: submission.passedTestCases,
          executionTime: submission.executionTime,
          testCaseResults: results,
        },
        "Code execution completed."
      )
    );
  } catch (error) {
    submission.status = "FAILED";
    submission.verdict = "INTERNAL_ERROR";
    submission.errorMessage = "An internal execution error occurred.";

    await submission.save();

    throw error;
  }
});

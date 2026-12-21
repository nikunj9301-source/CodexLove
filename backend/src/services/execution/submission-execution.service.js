
import { isDeepStrictEqual } from "node:util";

import Problem from "../../models/problem.model.js";
import TestCase from "../../models/testcase.model.js";
import Submission from "../../models/submission.model.js";

import { executeJavaScript } from "./docker.service.js";
import {
    createExecutionHarness,
    parseExecutionResult,
} from "./execution-harness.service.js";

const FUNCTION_NAME_PATTERN = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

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

function getTestcaseVerdict(dockerResult, harness) {
    if (dockerResult.memoryLimitExceeded) {
        return {
            verdict: "MEMORY_LIMIT_EXCEEDED",
            errorMessage: "Execution memory limit exceeded.",
        };
    }

    if (dockerResult.timedOut) {
        return {
            verdict: "TIME_LIMIT_EXCEEDED",
            errorMessage: "Execution time limit exceeded.",
        };
    }

    if (dockerResult.outputLimitExceeded) {
        return {
            verdict: "RUNTIME_ERROR",
            errorMessage: "Execution output exceeded the allowed limit.",
        };
    }

    if (dockerResult.exitCode !== 0) {
        if (dockerResult.stderr.includes("SyntaxError")) {
            return {
                verdict: "COMPILATION_ERROR",
                errorMessage: "Submitted JavaScript contains a syntax error.",
            };
        }

        return {
            verdict: "INTERNAL_ERROR",
            errorMessage: "Execution environment failed.",
            infrastructureFailure: true,
        };
    }

    let executionResult;

    try {
        executionResult = parseExecutionResult(
            dockerResult.stdout,
            harness.resultMarker
        );
    } catch {
        return {
            verdict: "INTERNAL_ERROR",
            errorMessage: "Could not read the execution result.",
            infrastructureFailure: true,
        };
    }

    if (!executionResult.ok) {
        return {
            verdict: "RUNTIME_ERROR",
            errorMessage: (
                executionResult.error?.message ||
                "Runtime error occurred."
            ).slice(0, 1000),
        };
    }

    return {
        verdict: null,
        actualOutput: executionResult.result,
    };
}

export async function executeSubmission(submissionId) {
    // 1. Atomically claim a queued submission.
    const submission = await Submission.findOneAndUpdate(
        {
            _id: submissionId,
            status: "QUEUED",
        },
        {
            $set: {
                status: "PROCESSING",
                verdict: "PENDING",
            },
        },
       {
    returnDocument: "after",
}
    );

    // Another worker may already have claimed or completed this job.
    if (!submission) {
        return {
            skipped: true,
            reason: "Submission is not queued.",
        };
    }

    try {
        // 2. Retrieve trusted problem configuration.
        const problem = await Problem.findOne({
            _id: submission.problemId,
            status: "published",
        }).select("_id functionName timeLimit memoryLimit");

                if (
            !problem ||
            typeof problem.functionName !== "string" ||
            !FUNCTION_NAME_PATTERN.test(problem.functionName)
        ) {
            throw new Error("Problem execution configuration is invalid.");
        }

        // Validate trusted problem resource limits.
        if (
            !Number.isInteger(problem.timeLimit) ||
            problem.timeLimit < 1 ||
            problem.timeLimit > 10 ||
            !Number.isInteger(problem.memoryLimit) ||
            problem.memoryLimit < 64 ||
            problem.memoryLimit > 512
        ) {
            throw new Error("Problem resource limits are invalid.");
        }

        // 3. Select testcases based on execution mode.
        const testcaseFilter = {
            problemId: problem._id,
        };

        if (submission.mode === "run") {
            testcaseFilter.isHidden = false;
        } else if (submission.mode !== "submit") {
            throw new Error("Invalid submission mode.");
        }

        const testCases = await TestCase.find(testcaseFilter)
            .sort({ order: 1, createdAt: 1 })
            .select("_id input expectedOutput isHidden")
            .lean();

        if (testCases.length === 0) {
            throw new Error("No testcases are configured for this problem.");
        }

        if (testCases.some((testCase) => !Array.isArray(testCase.input))) {
            throw new Error("Problem testcase configuration is invalid.");
        }

        // 4. Execute testcases sequentially.
        const results = [];
        let passedTestCases = 0;
        let totalExecutionTime = 0;
        let finalVerdict = "ACCEPTED";
        let errorMessage = null;
        let infrastructureFailure = false;

        for (const testCase of testCases) {
            const harness = createExecutionHarness({
                sourceCode: submission.sourceCode,
                functionName: problem.functionName,
                input: testCase.input,
            });

            const dockerResult = await executeJavaScript(harness.source, {
             timeLimit: problem.timeLimit,
             memoryLimit: problem.memoryLimit,
            }  );

            totalExecutionTime += dockerResult.durationMs;

            const evaluation = getTestcaseVerdict(
                dockerResult,
                harness
            );

            const testcaseVerdict =
                evaluation.verdict ||
                (
                    outputsMatch(
                        evaluation.actualOutput,
                        testCase.expectedOutput
                    )
                        ? "ACCEPTED"
                        : "WRONG_ANSWER"
                );

            if (testcaseVerdict === "ACCEPTED") {
                passedTestCases += 1;
            } else if (finalVerdict === "ACCEPTED") {
                finalVerdict = testcaseVerdict;
                errorMessage = evaluation.errorMessage || null;
            }

            if (evaluation.infrastructureFailure) {
                infrastructureFailure = true;
                finalVerdict = "INTERNAL_ERROR";
                break;
            }

            // Do not persist hidden expected or actual outputs.
            const testcaseResult = {
    testCaseId: testCase._id,
    status: "COMPLETED",
    verdict: testcaseVerdict,
    executionTime: dockerResult.durationMs,
};

// Never persist actual outputs from hidden testcases.
if (!testCase.isHidden && evaluation.actualOutput !== undefined) {
    testcaseResult.actualOutput = evaluation.actualOutput;
}

results.push(testcaseResult);
        }

        // 5. Persist final results.
        submission.status = infrastructureFailure
            ? "FAILED"
            : "COMPLETED";

        submission.verdict = finalVerdict;
        submission.totalTestCases = testCases.length;
        submission.passedTestCases = passedTestCases;
        submission.executionTime = totalExecutionTime;
        submission.errorMessage = errorMessage;
        submission.testCaseResults = results;

        await submission.save();

        return {
            skipped: false,
            submissionId: submission._id,
            status: submission.status,
            verdict: submission.verdict,
            passedTestCases,
            totalTestCases: testCases.length,
        };

    } catch (error) {
        submission.status = "FAILED";
        submission.verdict = "INTERNAL_ERROR";
        submission.errorMessage =
            "An internal execution error occurred.";

        await submission.save();

        throw error;
    }
}

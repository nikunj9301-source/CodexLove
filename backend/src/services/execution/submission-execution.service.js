import { isDeepStrictEqual } from "node:util";
import { randomUUID } from "node:crypto";

import Problem from "../../models/problem.model.js";
import TestCase from "../../models/testcase.model.js";
import Submission from "../../models/submission.model.js";

import { executeJavaScript } from "./docker.service.js";
import {
    createExecutionHarness,
    parseExecutionResult,
} from "./execution-harness.service.js";

const FUNCTION_NAME_PATTERN = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

const EXECUTION_LEASE_DURATION_MS = 20_000;
const EXECUTION_HEARTBEAT_INTERVAL_MS = 5_000;
const EXECUTION_LEASE_POLL_INTERVAL_MS = 1_000;

class ExecutionLeaseLostError extends Error {
    constructor() {
        super("Execution lease is no longer owned by this worker.");
        this.name = "ExecutionLeaseLostError";
    }
}

class PermanentExecutionError extends Error {
    constructor(message) {
        super(message);
        this.name = "PermanentExecutionError";
    }
}

function sleep(durationMs) {
    return new Promise((resolve) => {
        setTimeout(resolve, durationMs);
    });
}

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
            verdict: "RUNTIME_ERROR",
            errorMessage: "Submitted code terminated unexpectedly.",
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
            verdict: "RUNTIME_ERROR",
            errorMessage: "Submitted code did not produce a valid execution result.",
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

// Atomically claim a queued submission or reclaim one whose lease expired.
async function claimSubmission(submissionId, leaseToken) {
    while (true) {
        const now = new Date();

        const submission = await Submission.findOneAndUpdate(
            {
                _id: submissionId,
                $or: [
                    { status: "QUEUED" },
                    {
                        status: "PROCESSING",
                        executionLeaseExpiresAt: { $lte: now },
                    },
                    {
                        status: "PROCESSING",
                        executionLeaseExpiresAt: null,
                    },
                ],
            },
            {
                $set: {
                    status: "PROCESSING",
                    verdict: "PENDING",
                    executionLeaseToken: leaseToken,
                    executionLeaseExpiresAt: new Date(
                        Date.now() + EXECUTION_LEASE_DURATION_MS
                    ),
                },
            },
            {
                returnDocument: "after",
            }
        );

        if (submission) {
            return submission;
        }

        const currentSubmission = await Submission.findById(submissionId)
            .select("status executionLeaseExpiresAt")
            .lean();

        if (
            !currentSubmission ||
            currentSubmission.status !== "PROCESSING"
        ) {
            return null;
        }

        const leaseExpiresAt = currentSubmission.executionLeaseExpiresAt;

        if (!leaseExpiresAt) {
            continue;
        }

        const remainingLeaseMs =
            new Date(leaseExpiresAt).getTime() - Date.now();

        if (remainingLeaseMs <= 0) {
            continue;
        }

        await sleep(
            Math.min(
                EXECUTION_LEASE_POLL_INTERVAL_MS,
                remainingLeaseMs
            )
        );
    }
}

// Renew ownership periodically and abort Docker execution if ownership is lost.
function startExecutionLeaseHeartbeat(submissionId, leaseToken) {
    const abortController = new AbortController();

    let leaseLost = false;
    let heartbeatPromise = null;

    async function renewLease() {
        if (leaseLost) {
            throw new ExecutionLeaseLostError();
        }

        if (heartbeatPromise) {
            await heartbeatPromise;

            if (leaseLost) {
                throw new ExecutionLeaseLostError();
            }

            return;
        }

        const operation = (async () => {
            const now = new Date();

            const result = await Submission.updateOne(
                {
                    _id: submissionId,
                    status: "PROCESSING",
                    executionLeaseToken: leaseToken,
                    executionLeaseExpiresAt: { $gt: now },
                },
                {
                    $set: {
                        executionLeaseExpiresAt: new Date(
                            Date.now() + EXECUTION_LEASE_DURATION_MS
                        ),
                    },
                }
            );

            if (result.matchedCount !== 1) {
                throw new ExecutionLeaseLostError();
            }
        })();

        heartbeatPromise = operation;

        try {
            await operation;
        } catch (error) {
            leaseLost = true;

            if (!abortController.signal.aborted) {
                abortController.abort(
                    error instanceof ExecutionLeaseLostError
                        ? error
                        : new ExecutionLeaseLostError()
                );
            }

            throw error;
        } finally {
            if (heartbeatPromise === operation) {
                heartbeatPromise = null;
            }
        }
    }

    const timer = setInterval(() => {
        renewLease().catch(() => {});
    }, EXECUTION_HEARTBEAT_INTERVAL_MS);

    timer.unref?.();

    return {
        signal: abortController.signal,

        async assertOwned() {
            await renewLease();

            if (leaseLost) {
                throw new ExecutionLeaseLostError();
            }
        },

        get isLost() {
            return leaseLost;
        },

        async stop() {
            clearInterval(timer);

            if (heartbeatPromise) {
                await heartbeatPromise.catch(() => {});
            }
        },
    };
}

export async function executeSubmission(
    submissionId,
    {
        attemptsMade = 0,
        maxAttempts = 3,
    } = {}
) {
    if (
        !Number.isInteger(attemptsMade) ||
        attemptsMade < 0 ||
        !Number.isInteger(maxAttempts) ||
        maxAttempts < 1 ||
        attemptsMade >= maxAttempts
    ) {
        throw new RangeError("Invalid execution attempt configuration.");
    }

    const leaseToken = randomUUID();

    // 1. Claim the submission or wait for the current owner.
    const submission = await claimSubmission(
        submissionId,
        leaseToken
    );

    if (!submission) {
        return {
            skipped: true,
            reason: "Submission is no longer awaiting execution.",
        };
    }

    const lease = startExecutionLeaseHeartbeat(
        submission._id,
        leaseToken
    );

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
            throw new PermanentExecutionError(
                "Problem execution configuration is invalid."
            );
        }

        if (
            !Number.isInteger(problem.timeLimit) ||
            problem.timeLimit < 1 ||
            problem.timeLimit > 10 ||
            !Number.isInteger(problem.memoryLimit) ||
            problem.memoryLimit < 64 ||
            problem.memoryLimit > 512
        ) {
            throw new PermanentExecutionError(
                "Problem resource limits are invalid."
            );
        }

        // 3. Select testcases according to execution mode.
        const testcaseFilter = {
            problemId: problem._id,
        };

        if (submission.mode === "run") {
            testcaseFilter.isHidden = false;
        } else if (submission.mode !== "submit") {
            throw new PermanentExecutionError(
                "Invalid submission mode."
            );
        }

        const testCases = await TestCase.find(testcaseFilter)
            .sort({ order: 1, createdAt: 1 })
            .select("_id input expectedOutput isHidden")
            .lean();

        if (testCases.length === 0) {
            throw new PermanentExecutionError(
                "No testcases are configured for this problem."
            );
        }

        if (testCases.some((testCase) => !Array.isArray(testCase.input))) {
            throw new PermanentExecutionError(
                "Problem testcase configuration is invalid."
            );
        }

        // 4. Execute testcases sequentially.
        const results = [];
        let passedTestCases = 0;
        let totalExecutionTime = 0;
        let peakMemoryUsage = null;
        let finalVerdict = "ACCEPTED";
        let errorMessage = null;

        for (const testCase of testCases) {
            await lease.assertOwned();

            const harness = createExecutionHarness({
                sourceCode: submission.sourceCode,
                functionName: problem.functionName,
                input: testCase.input,
            });

            const dockerResult = await executeJavaScript(harness.source, {
                submissionId: String(submission._id),
                leaseToken,
                timeLimit: problem.timeLimit,
                memoryLimit: problem.memoryLimit,
                signal: lease.signal,
            });

            await lease.assertOwned();

            const evaluation = getTestcaseVerdict(
                dockerResult,
                harness
            );

            // Infrastructure failures must reach BullMQ as thrown errors.
            // Do not persist partial testcase results from this attempt.
            if (evaluation.infrastructureFailure) {
                throw new Error(
                    evaluation.errorMessage ||
                    "Execution infrastructure failed."
                );
            }

            totalExecutionTime += dockerResult.durationMs;

            if (
                Number.isFinite(dockerResult.memoryUsageMb) &&
                dockerResult.memoryUsageMb > 0
            ) {
                peakMemoryUsage =
                    peakMemoryUsage === null
                        ? dockerResult.memoryUsageMb
                        : Math.max(peakMemoryUsage, dockerResult.memoryUsageMb);
            }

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

            // Never persist hidden expected or actual outputs.
            const testcaseResult = {
                testCaseId: testCase._id,
                status: "COMPLETED",
                verdict: testcaseVerdict,
                executionTime: dockerResult.durationMs,
                memory: dockerResult.memoryUsageMb ?? 0,
            };

            if (
                !testCase.isHidden &&
                evaluation.actualOutput !== undefined
            ) {
                testcaseResult.actualOutput = evaluation.actualOutput;
            }

            results.push(testcaseResult);
        }

        // 5. Persist final results only while this worker owns the lease.
        await lease.assertOwned();

        const persistenceResult = await Submission.updateOne(
            {
                _id: submission._id,
                status: "PROCESSING",
                executionLeaseToken: leaseToken,
                executionLeaseExpiresAt: { $gt: new Date() },
            },
            {
                $set: {
                    status: "COMPLETED",
                    verdict: finalVerdict,
                    totalTestCases: testCases.length,
                    passedTestCases,
                    executionTime: totalExecutionTime,
                    memory: peakMemoryUsage ?? 0,
                    errorMessage,
                    testCaseResults: results,
                },
                $unset: {
                    executionLeaseToken: "",
                    executionLeaseExpiresAt: "",
                },
            }
        );

        if (persistenceResult.matchedCount !== 1) {
            throw new ExecutionLeaseLostError();
        }

        return {
            skipped: false,
            submissionId: submission._id,
            status: "COMPLETED",
            verdict: finalVerdict,
            passedTestCases,
            totalTestCases: testCases.length,
        };
    } catch (error) {
        // Never modify a submission after losing ownership.
        if (
            error instanceof ExecutionLeaseLostError ||
            lease.isLost
        ) {
            throw new ExecutionLeaseLostError();
        }

        const isPermanentFailure =
            error instanceof PermanentExecutionError;

        const hasAttemptsRemaining =
            attemptsMade + 1 < maxAttempts;

        if (!isPermanentFailure && hasAttemptsRemaining) {
            // Release the lease and return the submission to QUEUED.
            // BullMQ will schedule the next attempt using its backoff.
            const releaseResult = await Submission.updateOne(
                {
                    _id: submission._id,
                    status: "PROCESSING",
                    executionLeaseToken: leaseToken,
                    executionLeaseExpiresAt: { $gt: new Date() },
                },
                {
                    $set: {
                        status: "QUEUED",
                        verdict: "PENDING",
                        errorMessage: null,
                    },
                    $unset: {
                        executionLeaseToken: "",
                        executionLeaseExpiresAt: "",
                    },
                }
            );

            if (releaseResult.matchedCount !== 1) {
                throw new ExecutionLeaseLostError();
            }

            console.error("Retryable execution failure:", {
                submissionId: String(submission._id),
                attempt: attemptsMade + 1,
                maxAttempts,
                error: error.message,
            });

            throw error;
        }

        // Permanent failure or final retry exhausted.
        try {
            const failureResult = await Submission.updateOne(
                {
                    _id: submission._id,
                    status: "PROCESSING",
                    executionLeaseToken: leaseToken,
                    executionLeaseExpiresAt: { $gt: new Date() },
                },
                {
                    $set: {
                        status: "FAILED",
                        verdict: "INTERNAL_ERROR",
                        errorMessage:
                            "An internal execution error occurred.",
                    },
                    $unset: {
                        executionLeaseToken: "",
                        executionLeaseExpiresAt: "",
                    },
                }
            );

            if (failureResult.matchedCount !== 1) {
                throw new ExecutionLeaseLostError();
            }
        } catch (persistenceError) {
            if (persistenceError instanceof ExecutionLeaseLostError) {
                throw persistenceError;
            }

            console.error(
                "Could not persist execution failure:",
                persistenceError.message
            );

            // Allow BullMQ to retry if failure persistence itself failed.
            throw persistenceError;
        }

        if (!isPermanentFailure) {
            console.error("Execution retries exhausted:", {
                submissionId: String(submission._id),
                attempts: attemptsMade + 1,
                error: error.message,
            });
        } else {
            console.error("Permanent execution failure:", {
                submissionId: String(submission._id),
                error: error.message,
            });
        }

        if (isPermanentFailure) {
            return {
                skipped: false,
                submissionId: submission._id,
                status: "FAILED",
                verdict: "INTERNAL_ERROR",
                permanentFailure: true,
            };
        }

        throw error;
    } finally {
        await lease.stop();
    }
}
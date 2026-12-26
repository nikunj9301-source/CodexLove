import dotenv from "dotenv";

// Load environment variables before importing application modules.
dotenv.config();

const { Worker } = await import("bullmq");
const { default: connectDB } = await import("../config/db.js");
const { default: mongoose } = await import("mongoose");
const { default: Submission } = await import(
    "../models/submission.model.js"
);
const { executeSubmission } = await import(
    "../services/execution/submission-execution.service.js"
);
const {
    listManagedExecutionContainers,
    removeManagedExecutionContainer,
} = await import("../services/execution/docker.service.js");

const QUEUE_NAME = "codexlove-execution";
const JOB_NAME = "execute-submission";
const WORKER_CONCURRENCY = 1;
const EXECUTION_CLEANUP_INTERVAL_MS = 60_000;

const REDIS_HOST = process.env.REDIS_HOST || "127.0.0.1";
const REDIS_PORT = Number(process.env.REDIS_PORT || 6379);

let worker;
let cleanupTimer;
let cleanupPromise = null;
let isShuttingDown = false;

function validateRedisConfig() {
    if (
        !Number.isInteger(REDIS_PORT) ||
        REDIS_PORT < 1 ||
        REDIS_PORT > 65535
    ) {
        throw new Error("Invalid REDIS_PORT configuration");
    }
}

async function cleanupOrphanedExecutionContainers() {
    // Do not begin cleanup after shutdown has started.
    if (isShuttingDown) {
        return;
    }

    // Prevent overlapping cleanup runs.
    if (cleanupPromise) {
        return cleanupPromise;
    }

    cleanupPromise = (async () => {
        const containers = await listManagedExecutionContainers();

        let removed = 0;
        let preserved = 0;

        for (const container of containers) {
            try {
                const activeSubmission = await Submission.exists({
                    _id: container.submissionId,
                    status: "PROCESSING",
                    executionLeaseToken: container.leaseToken,
                    executionLeaseExpiresAt: {
                        $gt: new Date(),
                    },
                });

                if (activeSubmission) {
                    preserved++;
                    continue;
                }

                await removeManagedExecutionContainer(
                    container.containerId
                );

                removed++;
                console.log(
                    "Removed orphaned execution container:",
                    container.containerId
                );
            } catch (error) {
                // Fail closed: never remove a container if ownership
                // cannot be checked or removal cannot be verified.
                preserved++;

                console.error(
                    "Execution container cleanup skipped:",
                    {
                        containerId: container.containerId,
                        error: error.message,
                    }
                );
            }
        }

        if (containers.length > 0) {
            console.log("Execution container cleanup finished:", {
                discovered: containers.length,
                removed,
                preserved,
            });
        }
    })();

    try {
        await cleanupPromise;
    } finally {
        cleanupPromise = null;
    }
}

async function shutdown(signal) {
    if (isShuttingDown) return;

    isShuttingDown = true;

    if (cleanupTimer) {
        clearInterval(cleanupTimer);
        cleanupTimer = null;
    }

    console.log(`${signal} received. Shutting down execution worker...`);

    try {
        if (worker) {
            // Wait for active jobs to finish before closing.
            await worker.close();
            console.log("BullMQ worker closed gracefully");
        }

        // Allow an already-running cleanup operation to finish
        // before disconnecting MongoDB.
        if (cleanupPromise) {
            await cleanupPromise;
        }

        await mongoose.disconnect();
        console.log("MongoDB connection closed gracefully");

        console.log("Execution worker shutdown completed");
    } catch (error) {
        console.error("Worker shutdown error:", error.message);
        process.exitCode = 1;
    }
}

async function startWorker() {
    validateRedisConfig();

        // Connect to MongoDB before accepting execution jobs.
    await connectDB();

        // Remove containers left behind by workers that no longer own
    // their execution leases.
    // Do not accept jobs if startup cleanup cannot verify ownership.
    await cleanupOrphanedExecutionContainers();

    worker = new Worker(
        QUEUE_NAME,
        async (job) => {
            if (job.name !== JOB_NAME) {
                throw new Error(`Unsupported execution job: ${job.name}`);
            }

            const submissionId = job.data?.submissionId;

            if (
                typeof submissionId !== "string" ||
                !/^[a-f\d]{24}$/i.test(submissionId)
            ) {
                throw new Error("Invalid submissionId in execution job");
            }

                        console.log("Processing submission:", {
                submissionId,
                attempt: job.attemptsMade + 1,
                maxAttempts: job.opts.attempts || 1,
            });

            // Pass BullMQ's actual attempt information so the execution
            // service can decide whether another retry is available.
            return executeSubmission(submissionId, {
                attemptsMade: job.attemptsMade,
                maxAttempts: job.opts.attempts || 1,
            });
        },
        {
            connection: {
                host: REDIS_HOST,
                port: REDIS_PORT,
                maxRetriesPerRequest: null,
            },
            concurrency: WORKER_CONCURRENCY,
        }
    );

    worker.on("completed", (job, result) => {
        console.log("Execution job completed:", {
            jobId: job.id,
            submissionId: job.data?.submissionId,
            status: result?.status,
            verdict: result?.verdict,
            passedTestCases: result?.passedTestCases,
            totalTestCases: result?.totalTestCases,
            skipped: result?.skipped,
        });
    });

        worker.on("failed", async (job, error) => {
        const submissionId = job?.data?.submissionId;

        console.error("Execution job failed:", {
            jobId: job?.id,
            submissionId,
            attemptsMade: job?.attemptsMade,
            maxAttempts: job?.opts?.attempts || 1,
            error: error.message,
        });

        if (
            typeof submissionId !== "string" ||
            !/^[a-f\d]{24}$/i.test(submissionId)
        ) {
            return;
        }

        try {
            // A failed event also occurs when BullMQ schedules a retry.
            // Reconcile only jobs that have permanently entered failed state.
            const jobState = await job.getState();

            if (jobState !== "failed") {
                console.log("Execution job will be retried:", {
                    jobId: job.id,
                    submissionId,
                    jobState,
                });

                return;
            }

            const now = new Date();

            // Never overwrite a submission that is still owned by an
            // active execution worker.
            const result = await Submission.updateOne(
                {
                    _id: submissionId,
                    $or: [
                        {
                            status: "QUEUED",
                        },
                        {
                            status: "PROCESSING",
                            executionLeaseExpiresAt: null,
                        },
                        {
                            status: "PROCESSING",
                            executionLeaseExpiresAt: {
                                $lte: now,
                            },
                        },
                    ],
                },
                {
                    $set: {
                        status: "FAILED",
                        verdict: "INTERNAL_ERROR",
                        errorMessage:
                            "Execution could not be completed after automatic recovery attempts.",
                    },
                    $unset: {
                        executionLeaseToken: "",
                        executionLeaseExpiresAt: "",
                    },
                }
            );

            if (result.modifiedCount === 1) {
                console.error(
                    "Permanently failed execution reconciled:",
                    submissionId
                );
            } else {
                console.log(
                    "No submission reconciliation needed:",
                    {
                        submissionId,
                        matchedCount: result.matchedCount,
                        modifiedCount: result.modifiedCount,
                    }
                );
            }
        } catch (reconciliationError) {
            console.error(
                "Terminal execution failure reconciliation failed:",
                {
                    submissionId,
                    error: reconciliationError.message,
                }
            );
        }
    });

    worker.on("error", (error) => {
        console.error("BullMQ worker error:", error.message);
    });

    worker.on("stalled", (jobId) => {
        console.error("Execution job stalled:", jobId);
    });

    // Confirm Redis connectivity and worker readiness.
    await worker.waitUntilReady();

       console.log("Execution worker is ready");
    console.log(`Queue: ${QUEUE_NAME}`);
    console.log(`Concurrency: ${WORKER_CONCURRENCY}`);

    cleanupTimer = setInterval(() => {
        void cleanupOrphanedExecutionContainers().catch((error) => {
            console.error(
                "Periodic execution container cleanup failed:",
                error.message
            );
        });
    }, EXECUTION_CLEANUP_INTERVAL_MS);

    cleanupTimer.unref();
}

process.on("SIGINT", () => {
    void shutdown("SIGINT");
});

process.on("SIGTERM", () => {
    void shutdown("SIGTERM");
});

try {
    await startWorker();
} catch (error) {
    console.error("Execution worker startup failed:", error.message);

    try {
        if (worker) {
            await worker.close();
        }
    } catch (shutdownError) {
        console.error("Worker cleanup failed:", shutdownError.message);
    }

    await mongoose.disconnect().catch(() => {});
    process.exitCode = 1;
}

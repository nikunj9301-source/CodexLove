import dotenv from "dotenv";

// Load environment variables before importing application modules.
dotenv.config();

const { Worker } = await import("bullmq");
const { default: connectDB } = await import("../config/db.js");
const { default: mongoose } = await import("mongoose");
const { executeSubmission } = await import(
    "../services/execution/submission-execution.service.js"
);

const QUEUE_NAME = "codexlove-execution";
const JOB_NAME = "execute-submission";
const WORKER_CONCURRENCY = 1;

const REDIS_HOST = process.env.REDIS_HOST || "127.0.0.1";
const REDIS_PORT = Number(process.env.REDIS_PORT || 6379);

let worker;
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

async function shutdown(signal) {
    if (isShuttingDown) return;

    isShuttingDown = true;

    console.log(`${signal} received. Shutting down execution worker...`);

    try {
        if (worker) {
            // Wait for active jobs to finish before closing.
            await worker.close();
            console.log("BullMQ worker closed gracefully");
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

            console.log(`Processing submission: ${submissionId}`);

            // The execution service handles claiming, running,
            // evaluating, and persisting the submission.
            return executeSubmission(submissionId);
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

    worker.on("failed", (job, error) => {
        console.error("Execution job failed:", {
            jobId: job?.id,
            submissionId: job?.data?.submissionId,
            error: error.message,
        });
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

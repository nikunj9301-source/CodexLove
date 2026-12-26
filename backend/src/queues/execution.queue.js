
import { Queue } from "bullmq";

const REDIS_HOST = process.env.REDIS_HOST || "127.0.0.1";
const REDIS_PORT = Number(process.env.REDIS_PORT || 6379);

if (
    !Number.isInteger(REDIS_PORT) ||
    REDIS_PORT < 1 ||
    REDIS_PORT > 65535
) {
    throw new Error("Invalid REDIS_PORT configuration");
}

// Dedicated BullMQ execution queue
export const executionQueue = new Queue("codexlove-execution", {
    connection: {
        host: REDIS_HOST,
        port: REDIS_PORT,
        maxRetriesPerRequest: 1,
    },

    defaultJobOptions: {
        // Three total processing attempts for retryable failures.
        attempts: 3,

        // Exponential backoff: 2 seconds, then 4 seconds.
        backoff: {
            type: "exponential",
            delay: 2000,
        },

        removeOnComplete: {
            age: 3600,
            count: 1000,
        },

        removeOnFail: {
            age: 86400,
            count: 5000,
        },
    },
});

// Add a submission to the execution queue
export const addExecutionJob = async (submissionId) => {
    if (!submissionId) {
        throw new Error("A submissionId is required");
    }

    return executionQueue.add(
        "execute-submission",
        {
            submissionId: String(submissionId),
        },
        {
            jobId: String(submissionId),
        }
    );
};

// Gracefully close the queue connection
export const closeExecutionQueue = async () => {
    await executionQueue.close();
};

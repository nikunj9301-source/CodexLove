
import dotenv from "dotenv";

// Load environment variables first
dotenv.config();

// Import modules after loading environment variables
const { default: app } = await import("./app.js");
const { PORT } = await import("./constants/index2.js");
const { default: connectDB } = await import("./config/db.js");
const { default: createRedisConnection } = await import("./config/redis.js");
const { closeExecutionQueue } = await import("./queues/execution.queue.js");

const { default: mongoose } = await import("mongoose");
const { createServer } = await import("node:http");

const server = createServer(app);

let redis;
let isShuttingDown = false;
let isStartupComplete = false;

// Start HTTP server
const startHttpServer = () => {
    return new Promise((resolve, reject) => {
        const onError = (error) => {
            server.off("listening", onListening);
            reject(error);
        };

        const onListening = () => {
            server.off("error", onError);
            resolve();
        };

        server.once("error", onError);
        server.once("listening", onListening);

        server.listen(PORT);
    });
};

// Graceful shutdown
const shutdown = async (signal) => {
    if (isShuttingDown) return;

    isShuttingDown = true;

    console.log(`${signal} received. Shutting down CodexLove...`);

    try {
        // Stop accepting new HTTP connections
        if (server.listening) {
            await new Promise((resolve) => {
                server.close((error) => {
                    if (error) {
                        console.error("HTTP server close error:", error.message);
                    }
                    resolve();
                });
            });

            console.log("HTTP server closed");
        }

        // Close BullMQ queue
        await closeExecutionQueue();
        console.log("Execution queue closed");

        // Close Redis connection
        if (redis) {
            await redis.quit();
            console.log("Redis connection closed gracefully");
        }

        // Close MongoDB connection
        await mongoose.disconnect();
        console.log("MongoDB connection closed gracefully");

        console.log("CodexLove shutdown completed");
    } catch (error) {
        console.error("Shutdown error:", error.message);
        process.exitCode = 1;
    }
};

// Operating system shutdown signals
process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

// Start application
try {
    // Validate port
    if (
        !Number.isInteger(Number(PORT)) ||
        Number(PORT) < 1 ||
        Number(PORT) > 65535
    ) {
        throw new Error("Invalid PORT configuration");
    }

    // Connect MongoDB
    await connectDB();

    // Connect Redis
    redis = createRedisConnection();

    const redisResponse = await redis.ping();

    if (redisResponse !== "PONG") {
        throw new Error("Redis health check failed");
    }

    console.log("Redis health check successful");

    // Start HTTP server
    await startHttpServer();

    isStartupComplete = true;

    console.log(`CodexLove server running on port ${PORT}`);

} catch (error) {
    console.error("\nCodexLove startup failed:", error.message);

    if (error.code === "EADDRINUSE") {
        console.error(
            `\nPort ${PORT} is already occupied.`
        );

        console.error(
            `Find the process using: lsof -nP -iTCP:${PORT} -sTCP:LISTEN`
        );

        console.error(
            "Stop the existing CodexLove process before starting another."
        );
    }

    if (redis) {
        try {
            await redis.quit();
        } catch {
            redis.disconnect();
        }
    }

    try {
        await closeExecutionQueue();
    } catch (queueError) {
        console.error("Queue cleanup error:", queueError.message);
    }

    await mongoose.disconnect();

    process.exitCode = 1;
}

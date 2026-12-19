
import dotenv from "dotenv";

// Load environment variables first
dotenv.config();

// Import modules after loading environment variables
const { default: app } = await import("./app.js");
const { PORT } = await import("./constants/index2.js");
const { default: connectDB } = await import("./config/db.js");
const { default: createRedisConnection } = await import("./config/redis.js");

const { default: mongoose } = await import("mongoose");
const { createServer } = await import("node:http");

const server = createServer(app);

let redis;
let isShuttingDown = false;

// Start HTTP server and handle startup errors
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

// Graceful shutdown handler
const shutdown = async (signal) => {
    if (isShuttingDown) return;

    isShuttingDown = true;

    console.log(`${signal} received. Shutting down CodexLove...`);

    try {
        // Stop accepting new HTTP connections
        if (server.listening) {
            await new Promise((resolve, reject) => {
                server.close((error) => {
                    if (error) reject(error);
                    else resolve();
                });
            });
        }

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

// Handle operating system shutdown signals
process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

// Start application
try {
    // Connect MongoDB first
    await connectDB();

    // Establish Redis connection
    redis = createRedisConnection();

    // Verify Redis is reachable
    const redisResponse = await redis.ping();

    if (redisResponse !== "PONG") {
        throw new Error("Redis health check failed");
    }

    console.log("Redis health check successful");

    // Start HTTP server safely
    await startHttpServer();

    console.log(`CodexLove server running on port ${PORT}`);

} catch (error) {
    console.error("CodexLove startup failed:", error.message);

    if (redis) {
        try {
            await redis.quit();
        } catch {
            redis.disconnect();
        }
    }

    await mongoose.disconnect();

    process.exit(1);
}


import IORedis from "ioredis";

const createRedisConnection = () => {
    const host = process.env.REDIS_HOST || "127.0.0.1";
    const port = Number(process.env.REDIS_PORT || 6379);

    if (!Number.isInteger(port) || port < 1 || port > 65535) {
        throw new Error("Invalid REDIS_PORT configuration");
    }

    const redis = new IORedis({
        host,
        port,
        maxRetriesPerRequest: null,
        enableReadyCheck: true,
    });

    redis.on("connect", () => {
        console.log("Redis connection established");
    });

    redis.on("ready", () => {
        console.log("Redis is ready to accept commands");
    });

    redis.on("error", (error) => {
        console.error("Redis connection error:", error.message);
    });

    redis.on("close", () => {
        console.log("Redis connection closed");
    });

    return redis;
};

export default createRedisConnection;

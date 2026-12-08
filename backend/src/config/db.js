
import mongoose from "mongoose";

const connectDB = async () => {
    try {
        // Validate required environment variables
        if (!process.env.MONGODB_URI) {
            throw new Error("MONGODB_URI is missing from environment variables");
        }

        if (!process.env.DB_NAME) {
            throw new Error("DB_NAME is missing from environment variables");
        }

        // Establish MongoDB Atlas connection
        const connectionInstance = await mongoose.connect(
            process.env.MONGODB_URI,
            {
                dbName: process.env.DB_NAME,
            }
        );

        console.log(
            `MongoDB connected successfully: ${connectionInstance.connection.host}`
        );

        return connectionInstance;

    } catch (error) {
        console.error("MongoDB connection failed:", error.message);
        throw error;
    }
};

export default connectDB;

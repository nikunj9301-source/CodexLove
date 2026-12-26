import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import mongoose from "mongoose";
import errorMiddleware from "./middlewares/error.middleware.js";


const app = express();

// CORS configuration
app.use(cors({
 origin: process.env.CORS_ORIGIN || "http://localhost:5173",
  credentials: true,
}));

// Middleware
app.use(express.json({ limit: "64kb" }));
app.use(express.urlencoded({ extended: true, limit: "16kb" }));
app.use(express.static("public"));
app.use(cookieParser());

import userRouter from "./routes/user.routes.js";
import problemRouter from "./routes/problem.routes.js";
import submissionRouter from "./routes/submission.routes.js";
import discussionRouter from "./routes/discussion.routes.js";
import bookmarkRouter from "./routes/bookmark.routes.js";

app.use("/api/v1/users", userRouter);
app.use("/api/v1/problems", problemRouter);
app.use("/api/v1/submissions", submissionRouter);
app.use("/api/v1/discussions", discussionRouter);
app.use("/api/v1/bookmarks", bookmarkRouter);
// Health check API
app.get("/api/v1/health", (req, res) => {
  const dbConnected = mongoose.connection.readyState === 1;

  res.status(dbConnected ? 200 : 503).json({
    success: dbConnected,
    message: dbConnected
      ? "CodexLove backend and database are healthy!"
      : "Database connection unavailable",
    services: {
      backend: "running",
      database: dbConnected ? "connected" : "disconnected",
    },
    timestamp: new Date().toISOString(),
  });
});



app.use(errorMiddleware);

export default app;
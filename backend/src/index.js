import dotenv from "dotenv";


// Load environment variables
dotenv.config();


// Import modules after loading environment variables
const { default: app } = await import("./app.js");
const { PORT } = await import("./constants/index2.js");
const { default: connectDB } = await import("./config/db.js");

// Connect database before starting Express
try {
    await connectDB();

    app.listen(PORT, () => {
        console.log(`CodexLove server running on port ${PORT}`);
    });

} catch (error) {
    console.error("CodexLove startup failed:", error.message);
    process.exit(1);
}

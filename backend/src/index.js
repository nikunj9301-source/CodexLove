import dotenv from "dotenv";


// Load environment variables
dotenv.config();


import app from "./app.js";
import { PORT } from "./constants/index2.js";

app.listen(PORT, () => {
    console.log(`CodexLove server running on port ${PORT}`);
});
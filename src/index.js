import "dotenv/config"
import app from "./app.js";
import connectDB from "./db/db.js";
import startOrderExpiryJob from "./utils/orderExpiryJob.js";

const PORT = process.env.PORT || 3000;


await connectDB();

startOrderExpiryJob() 

app.listen(PORT, () => {
  console.log(`Server listening on http://localhost:${PORT}`);
});
import cron from "node-cron";
import { expirePendingOrders } from "../controllers/order.controller.js";

const startOrderExpiryJob = () => {
  cron.schedule("*/1 * * * *", async () => {
    console.log("Checking expired orders...");

    try {
      const result = await expirePendingOrders();

      console.log("Order expiry result:", result);
    } catch (error) {
      console.error("Order expiry job failed:", error);
    }
  });

  console.log("Order expiry job started.");
};

export default startOrderExpiryJob;
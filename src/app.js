import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser"

import userRoutes from "./routes/user.routes.js";
import productRoutes from "./routes/product.routes.js";
import cartRoutes from "./routes/cart.routes.js";
import orderRoutes from "./routes/order.routes.js"
import returnRoutes from "./routes/return.routes.js" 
import paymentRoutes from "./routes/payment.routes.js" 
import storeSettingsRoutes from "./routes/storeSettings.routes.js"

const app = express();

app.use(cors({
  origin: ["http://localhost:5173"], 
  credentials: true
}));

app.use(
  "/api/payments/webhook",
  express.raw({ type: "application/json" })
);


app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser()) 

app.get("/", (_req, res) => {
  res.json({ message: "E-commerce API is running" });
});

app.use("/api/users", userRoutes);
app.use("/api/products", productRoutes);
app.use("/api/carts", cartRoutes);
app.use("/api/orders", orderRoutes) 
app.use("/api/return-order", returnRoutes)
app.use("/api/payments", paymentRoutes) 
app.use("/api/storeSettings", storeSettingsRoutes)

export default app;

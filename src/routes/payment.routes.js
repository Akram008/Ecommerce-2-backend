import { Router } from "express";
import { authenticate } from "../middlewares/auth.middleware.js";
import { createRazorpayOrder, razorpayWebhook, verifyRazorpayPayment } from "../controllers/payment.controller.js";

const router = Router() 

router.post('/create-order', authenticate, createRazorpayOrder) 
router.post("/verify-payment", authenticate, verifyRazorpayPayment)
router.post("/webhook", razorpayWebhook);

export default router 
import mongoose from "mongoose";
import Order from "../models/order.model.js";
import razorpay from "../config/razorpay.js";
import crypto from "crypto";

export const createRazorpayOrder = async (req, res) => {
  try {
    const { orderId } = req.body;

    // 1. Validate MongoDB Order ID
    if (!mongoose.Types.ObjectId.isValid(orderId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid order ID"
      });
    }

    // 2. Find order belonging to logged-in customer
    const order = await Order.findOne({
      _id: orderId,
      user: req.user._id
    });

    if (!order) {
      return res.status(404).json({
        success: false,
        message: "Order not found"
      });
    }

    // 3. Check payment method
    if (!["UPI", "CARD"].includes(order.paymentMethod)) {
      return res.status(400).json({
        success: false,
        message: "Razorpay payment is not required for this order"
      });
    }

    // 4. Check payment status
    if (order.paymentStatus === "Paid") {
      return res.status(400).json({
        success: false,
        message: "Order has already been paid"
      });
    }

    if (order.paymentStatus !== "Pending") {
      return res.status(400).json({
        success: false,
        message: "Payment cannot be initiated for this order"
      });
    }

    if (["Cancelled", "Returned"].includes(order.orderStatus)) {
      return res.status(400).json({
        success: false,
        message: "Payment cannot be initiated for this order"
      });
    }

    // 5. Reuse existing Razorpay order if available
    if (order.paymentDetails?.providerOrderId) {
      return res.status(200).json({
        success: true,
        message: "Existing Razorpay order retrieved",
        keyId: process.env.RAZORPAY_KEY_ID,
        razorpayOrderId: order.paymentDetails.providerOrderId,
        amount: Math.round(order.totalAmount * 100),
        currency: "INR",
        mongoOrderId: order._id
      });
    }

    // 6. Convert rupees into paise
    const amountInPaise = Math.round(order.totalAmount * 100);

    if (!Number.isSafeInteger(amountInPaise) || amountInPaise <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid order amount"
      });
    }

    // 7. Create Razorpay order
    const razorpayOrder = await razorpay.orders.create({
      amount: amountInPaise,
      currency: "INR",
      receipt: order._id.toString(),
      notes: {
        mongoOrderId: order._id.toString(),
        customerId: req.user._id.toString()
      }
    });

    // 8. Save Razorpay order details in MongoDB
    order.paymentDetails = {
      ...order.paymentDetails?.toObject?.(),
      provider: "Razorpay",
      providerOrderId: razorpayOrder.id,
      providerPaymentId: null
    };

    await order.save();

    // 9. Send details to frontend
    return res.status(201).json({
      success: true,
      message: "Razorpay order created successfully",
      keyId: process.env.RAZORPAY_KEY_ID,
      razorpayOrderId: razorpayOrder.id,
      amount: razorpayOrder.amount,
      currency: razorpayOrder.currency,
      mongoOrderId: order._id
    });

  } catch (error) {
    console.error("Create Razorpay order error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to create payment order"
    });
  }
};


export const verifyRazorpayPayment = async (req, res) => {
  try {
    const {
      mongoOrderId,
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
    } = req.body;

    // 1. Validate required fields
    if (
      !mongoOrderId ||
      !razorpay_order_id ||
      !razorpay_payment_id ||
      !razorpay_signature
    ) {
      return res.status(400).json({
        success: false,
        message: "Payment verification details are required",
      });
    }

    if (!mongoose.Types.ObjectId.isValid(mongoOrderId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid order ID",
      });
    }

    // 2. Find the customer's order
    const order = await Order.findOne({
      _id: mongoOrderId,
      user: req.user._id,
    });

    if (!order) {
      return res.status(404).json({
        success: false,
        message: "Order not found",
      });
    }

    // 3. Check payment method
    if (!["UPI", "CARD"].includes(order.paymentMethod)) {
      return res.status(400).json({
        success: false,
        message: "Invalid payment method for Razorpay",
      });
    }

    // 4. Prevent duplicate payment processing
    if (order.paymentStatus === "Paid") {
      return res.status(200).json({
        success: true,
        message: "Payment has already been verified",
        order,
      });
    }

    if (
      order.paymentStatus !== "Pending" ||
      ["Cancelled", "Returned"].includes(order.orderStatus)
    ) {
      return res.status(400).json({
        success: false,
        message: "This order cannot be paid",
      });
    }

    // 5. Verify Razorpay order ID
    if (
      order.paymentDetails?.providerOrderId !== razorpay_order_id
    ) {
      return res.status(400).json({
        success: false,
        message: "Razorpay order ID mismatch",
      });
    }

    // 6. Generate expected signature
    const expectedSignature = crypto
      .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest("hex");

    // 7. Compare signatures safely
    const expectedBuffer = Buffer.from(expectedSignature, "hex");
    const receivedBuffer = Buffer.from(razorpay_signature, "hex");

    if (
      expectedBuffer.length !== receivedBuffer.length ||
      !crypto.timingSafeEqual(expectedBuffer, receivedBuffer)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid payment signature",
      });
    }

    // 8. Fetch payment directly from Razorpay
    const payment = await razorpay.payments.fetch(
      razorpay_payment_id
    );

    // 9. Verify payment details
    const expectedAmount = Math.round(order.totalAmount * 100);

    if (
      payment.order_id !== razorpay_order_id ||
      payment.amount !== expectedAmount ||
      payment.currency !== "INR" ||
      payment.status !== "captured"
    ) {
      return res.status(400).json({
        success: false,
        message: "Payment is not successfully captured",
      });
    }

    // 10. Update order payment details
    order.paymentStatus = "Paid";
    order.paidAt = new Date();
    order.orderStatus = "Confirmed";

    order.paymentDetails.provider = "Razorpay";
    order.paymentDetails.providerPaymentId = razorpay_payment_id;

    await order.save();

    return res.status(200).json({
      success: true,
      message: "Payment verified successfully",
      order,
    });

  } catch (error) {
    console.error("Razorpay verification error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to verify payment",
    });
  }
};


export const razorpayWebhook = async (req, res) => {
  const session = await mongoose.startSession();

  try {
    // 1. Get webhook signature and event ID
    const receivedSignature = req.headers["x-razorpay-signature"];
    const eventId = req.headers["x-razorpay-event-id"];

    if (!receivedSignature || !eventId || !Buffer.isBuffer(req.body)) {
      return res.status(400).json({
        success: false,
        message: "Invalid webhook request",
      });
    }

    // 2. Verify webhook signature using the raw request body
    const expectedSignature = crypto
      .createHmac("sha256", process.env.RAZORPAY_WEBHOOK_SECRET)
      .update(req.body)
      .digest("hex");

    const expectedBuffer = Buffer.from(expectedSignature, "hex");
    const receivedBuffer = Buffer.from(receivedSignature, "hex");

    if (
      expectedBuffer.length !== receivedBuffer.length ||
      !crypto.timingSafeEqual(expectedBuffer, receivedBuffer)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid webhook signature",
      });
    }

    // 3. Parse the verified payload
    const webhookData = JSON.parse(req.body.toString("utf8"));
    const eventType = webhookData.event;

    // We only process captured payments.
    // Other events are acknowledged but do not change order status.
    if (eventType !== "payment.captured") {
      return res.status(200).json({
        success: true,
        message: "Webhook event acknowledged",
      });
    }

    const payment = webhookData.payload?.payment?.entity;

    if (
      !payment?.id ||
      !payment?.order_id ||
      payment.status !== "captured"
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid captured payment payload",
      });
    }

    // 4. Process event and order update atomically
    await session.withTransaction(async () => {
      // Unique eventId prevents duplicate processing
      await PaymentWebhookEvent.create(
        [
          {
            eventId,
            eventType,
            processed: false,
          },
        ],
        { session }
      );

      const expectedAmount = payment.amount;

      // Find the matching order
      const order = await Order.findOne({
        "paymentDetails.providerOrderId": payment.order_id,
        paymentMethod: { $in: ["UPI", "CARD"] },
      }).session(session);

      if (!order) {
        const error = new Error("Matching order not found");
        error.statusCode = 404;
        throw error;
      }

      // Verify amount and currency
      if (
        Math.round(order.totalAmount * 100) !== expectedAmount ||
        payment.currency !== "INR"
      ) {
        const error = new Error("Payment amount or currency mismatch");
        error.statusCode = 400;
        throw error;
      }

      // Do not overwrite an already verified payment
      if (order.paymentStatus === "Paid") {
        if (
          order.paymentDetails?.providerPaymentId !== payment.id
        ) {
          const error = new Error(
            "Order is already paid using a different payment"
          );
          error.statusCode = 409;
          throw error;
        }
      } else {
        // Do not revive cancelled or returned orders
        if (
          order.paymentStatus !== "Pending" ||
          ["Cancelled", "Returned"].includes(order.orderStatus)
        ) {
          const error = new Error(
            "Order cannot be updated by this payment"
          );
          error.statusCode = 409;
          throw error;
        }

        order.paymentStatus = "Paid";
        order.paidAt = new Date();
        order.orderStatus = "Confirmed";

        order.paymentDetails.provider = "Razorpay";
        order.paymentDetails.providerPaymentId = payment.id;

        await order.save({ session });
      }

      // Mark webhook event as processed
      await PaymentWebhookEvent.updateOne(
        { eventId },
        { $set: { processed: true } },
        { session }
      );
    });

    return res.status(200).json({
      success: true,
      message: "Webhook processed successfully",
    });

  } catch (error) {
    // Razorpay may retry duplicate events.
    if (error.code === 11000) {
      return res.status(200).json({
        success: true,
        message: "Duplicate webhook event ignored",
      });
    }

    console.error("Razorpay webhook error:", error);

    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || "Webhook processing failed",
    });

  } finally {
    await session.endSession();
  }
};


import mongoose from "mongoose";
import crypto from "crypto";

import Order from "../models/order.model.js";
import Cart from "../models/cart.model.js";
import Product from "../models/product.model.js";
import StoreSettings from "../models/storeSettings.model.js";

export const createOrder = async (req, res) => {
  const session = await mongoose.startSession();

  try {
    const userId = req.user._id;
    const { shippingAddress, paymentMethod } = req.body;

    // 1. Validate request
    if (!shippingAddress || !paymentMethod) {
      return res.status(400).json({
        success: false,
        message: "Shipping address and payment method are required"
      });
    }

    if (!["COD", "UPI", "CARD"].includes(paymentMethod)) {
      return res.status(400).json({
        success: false,
        message: "Invalid payment method"
      });
    }

    let createdOrder;

    await session.withTransaction(async () => {
      // Get current store settings
      const settings = await StoreSettings.findOne().session(session);

      // Use safe defaults if settings haven't been initialized
      const shippingSettings = settings?.shipping || {
        enabled: true,
        flatRate: 0,
        freeShippingThreshold: 0,
      };

      const paymentSettings = settings?.payments || {
        COD: true,
        UPI: true,
        CARD: true,
      };

      const taxSettings = settings?.tax || {
        gstRegistered: false,
        gstEnabled: false,
      };

      if (!paymentSettings[paymentMethod]) {
        const error = new Error(
          `${paymentMethod} payment is currently unavailable`
        );
      
        error.statusCode = 400;
        throw error;
      }

      // 2. Find user's cart
      const cart = await Cart.findOne({ user: userId })
        .populate("items.product")
        .session(session);

      if (!cart || cart.items.length === 0) {
        const error = new Error("Your cart is empty");
        error.statusCode = 400;
        throw error;
      }

      // 3. Validate products and calculate subtotal
      let subtotal = 0;
      const orderItems = [];

      for (const item of cart.items) {
        const product = item.product;

        if (!product) {
          const error = new Error("A product in your cart no longer exists");
          error.statusCode = 400;
          throw error;
        }

        if (product.stock < item.quantity) {
          const error = new Error(
            `${product.name} has insufficient stock`
          );
          error.statusCode = 400;
          throw error;
        }

        const itemSubtotal = product.price * item.quantity;

        subtotal += itemSubtotal;

        // Product snapshot
        orderItems.push({
          product: product._id,
          name: product.name,
          image: product.images?.[0] || "",
          price: product.price,
          quantity: item.quantity,
          subtotal: itemSubtotal
        });
      }

      // 4. Calculate final amount

      const discount = 0;

      // Calculate shipping
      let shippingCharge = 0;

      if (shippingSettings.enabled) {
        const threshold = shippingSettings.freeShippingThreshold;
        const flatRate = shippingSettings.flatRate;

        if (threshold > 0 && subtotal >= threshold) {
          shippingCharge = 0;
        } else {
          shippingCharge = flatRate;
        }
      }

      // GST calculation is not enabled yet
      const tax = 0;

      // Prevent orders from being created with GST enabled
      // until the actual GST calculation is implemented.
      if (taxSettings.gstEnabled) {
        const error = new Error(
          "GST checkout calculation is not configured yet"
        );

        error.statusCode = 503;
        throw error;
      }

      // Calculate final amount
      const totalAmount =
        subtotal + shippingCharge + tax - discount;

      // 5. Generate order number
      const orderNumber =
        `ORD-${Date.now()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;

      // 6. Create order
      const orders = await Order.create(
        [
          {
            orderNumber,
            user: userId,
            orderItems,
            shippingAddress,
            subtotal,
            discount,
            shippingCharge,
            tax,
            totalAmount,
            paymentMethod,
            paymentStatus: "Pending",
            paymentExpiresAt:
              paymentMethod === "COD"
                ? null
                : new Date(Date.now() + 15 * 60 * 1000),      
            stockRestoredAt: null,
            orderStatus: paymentMethod === "COD"
              ? "Confirmed"
              : "Pending"
          }
        ],
        { session }
      );

      createdOrder = orders[0];

      // 7. Deduct product stock
      for (const item of cart.items) {
        const result = await Product.updateOne(
          {
            _id: item.product._id,
            stock: { $gte: item.quantity }
          },
          {
            $inc: { stock: -item.quantity }
          },
          { session }
        );

        if (result.modifiedCount !== 1) {
          const error = new Error(
            `${item.product.name} is no longer available in the requested quantity`
          );
          error.statusCode = 409;
          throw error;
        }
      }

      // 8. Clear cart
      cart.items = [];
      await cart.save({ session });

    });

    // 9. Send response
    return res.status(201).json({
      success: true,
      message: "Order created successfully",
      order: createdOrder
    });

  } catch (error) {
    console.error("Create Order Error:", error);

    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.statusCode
        ? error.message
        : "Internal server error"
    });

  } finally {
    await session.endSession();
  }
};

export const buyNow = async (req, res) => {
    const session = await mongoose.startSession();
  
    try {
      const userId = req.user._id;
  
      const {
        productId,
        quantity,
        shippingAddress,
        paymentMethod
      } = req.body;
  
      if (!mongoose.Types.ObjectId.isValid(productId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid product ID"
        });
      }
  
      if (!Number.isInteger(quantity) || quantity < 1) {
        return res.status(400).json({
          success: false,
          message: "Invalid quantity"
        });
      }
  
      if (!shippingAddress || !paymentMethod) {
        return res.status(400).json({
          success: false,
          message: "Shipping address and payment method are required"
        });
      }
  
      if (!["COD", "UPI", "CARD"].includes(paymentMethod)) {
        return res.status(400).json({
          success: false,
          message: "Invalid payment method"
        });
      }
  
      let createdOrder;
  
      await session.withTransaction(async () => {
  
        // Find product
        const product = await Product.findById(productId)
          .session(session);
  
        if (!product) {
          const error = new Error("Product not found");
          error.statusCode = 404;
          throw error;
        }
  
        if (product.stock < quantity) {
          const error = new Error("Insufficient stock");
          error.statusCode = 400;
          throw error;
        }
  
        // Calculate amount
        const subtotal = product.price * quantity;
  
        const discount = 0;
        const shippingCharge = 0;
        const tax = 0;
  
        const totalAmount =
          subtotal + shippingCharge + tax - discount;
  
        // Create order
        const orders = await Order.create(
          [{
            orderNumber: `ORD-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
            user: userId,
  
            orderItems: [{
              product: product._id,
              name: product.name,
              image: product.images?.[0] || "",
              price: product.price,
              quantity,
              subtotal
            }],
  
            shippingAddress,
            subtotal,
            discount,
            shippingCharge,
            tax,
            totalAmount,
            paymentMethod,
            paymentStatus: "Pending",
            orderStatus: paymentMethod === "COD"
              ? "Confirmed"
              : "Pending"
          }],
          { session }
        );
  
        createdOrder = orders[0];
  
        // Deduct stock atomically
        const stockUpdate = await Product.updateOne(
          {
            _id: productId,
            stock: { $gte: quantity }
          },
          {
            $inc: { stock: -quantity }
          },
          { session }
        );
  
        if (stockUpdate.modifiedCount !== 1) {
          const error = new Error("Product stock changed. Please try again.");
          error.statusCode = 409;
          throw error;
        }
      });
  
      return res.status(201).json({
        success: true,
        message: "Order placed successfully",
        order: createdOrder
      });
  
    } catch (error) {
      console.error("Buy Now Error:", error);
  
      return res.status(error.statusCode || 500).json({
        success: false,
        message: error.statusCode
          ? error.message
          : "Internal server error"
      });
  
    } finally {
      await session.endSession();
    }
};

export const getMyOrders = async (req, res) => {
    try {
      const userId = req.user._id;
  
      const {
        page = 1,
        limit = 10
      } = req.query;
  
      const pageNumber = Number(page);
      const limitNumber = Number(limit);
  
      if (
        !Number.isInteger(pageNumber) ||
        !Number.isInteger(limitNumber) ||
        pageNumber < 1 ||
        limitNumber < 1 ||
        limitNumber > 50
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid pagination values"
        });
      }
  
      const skip = (pageNumber - 1) * limitNumber;
  
      const [orders, totalOrders] = await Promise.all([
        Order.find({ user: userId })
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(limitNumber),
  
        Order.countDocuments({ user: userId })
      ]);
  
      return res.status(200).json({
        success: true,
        totalOrders,
        currentPage: pageNumber,
        totalPages: Math.ceil(totalOrders / limitNumber),
        orders
      });
  
    } catch (error) {
      console.error("Get My Orders Error:", error);
  
      return res.status(500).json({
        success: false,
        message: "Internal server error"
      });
    }
};

export const getOrderById = async (req, res) => {
    try {
      const { id } = req.params;
  
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({
          success: false,
          message: "Invalid order ID"
        });
      }
  
      const order = await Order.findOne({
        _id: id,
        user: req.user._id
      });
  
      if (!order) {
        return res.status(404).json({
          success: false,
          message: "Order not found"
        });
      }
  
      return res.status(200).json({
        success: true,
        order
      });
  
    } catch (error) {
      console.error(error);
  
      return res.status(500).json({
        success: false,
        message: "Internal server error"
      });
    }
};

export const cancelOrder = async (req, res) => {
    const session = await mongoose.startSession();
  
    try {
      const { id } = req.params;
      const userId = req.user._id;
  
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({
          success: false,
          message: "Invalid order ID"
        });
      }
  
      await session.withTransaction(async () => {
  
        // Find order belonging to logged-in user
        const order = await Order.findOne({
          _id: id,
          user: userId
        }).session(session);
  
        if (!order) {
          const error = new Error("Order not found");
          error.statusCode = 404;
          throw error;
        }
  
        // Check cancellation eligibility
        if (!["Pending", "Confirmed", "Processing"].includes(order.orderStatus)) {
          const error = new Error(
            "This order cannot be cancelled"
          );
          error.statusCode = 400;
          throw error;
        }
  
        // Restore product stock
        for (const item of order.orderItems) {
          await Product.updateOne(
            { _id: item.product },
            {
              $inc: { stock: item.quantity }
            },
            { session }
          );
        }
  
        // Update order status
        order.orderStatus = "Cancelled";
  
        await order.save({ session });
      });
  
      return res.status(200).json({
        success: true,
        message: "Order cancelled successfully"
      });
  
    } catch (error) {
      console.error("Cancel Order Error:", error);
  
      return res.status(error.statusCode || 500).json({
        success: false,
        message: error.statusCode
          ? error.message
          : "Internal server error"
      });
  
    } finally {
      await session.endSession();
    }
};


export const getAllOrders = async (req, res) => {
    try {
      const {
        status,
        paymentStatus,
        paymentMethod,
        search,
        page = 1,
        limit = 10,
        sort = "newest"
      } = req.query;
  
      // 1. Build filter
      const filter = {};
  
      if (status) {
        filter.orderStatus = status;
      }
  
      if (paymentStatus) {
        filter.paymentStatus = paymentStatus;
      }
  
      if (paymentMethod) {
        filter.paymentMethod = paymentMethod;
      }
  
      if (search) {
        filter.orderNumber = {
          $regex: search,
          $options: "i"
        };
      }
  
      // 2. Sorting
      let sortOption = {};
  
      switch (sort) {
        case "oldest":
          sortOption.createdAt = 1;
          break;
  
        case "newest":
        default:
          sortOption.createdAt = -1;
          break;
      }
  
      // 3. Pagination validation
      const pageNumber = Number(page);
      const limitNumber = Number(limit);
  
      if (
        !Number.isInteger(pageNumber) ||
        !Number.isInteger(limitNumber) ||
        pageNumber < 1 ||
        limitNumber < 1 ||
        limitNumber > 50
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid pagination values"
        });
      }
  
      const skip = (pageNumber - 1) * limitNumber;
  
      // 4. Fetch orders and total count
      const [orders, totalOrders] = await Promise.all([
        Order.find(filter)
          .populate("user", "name email")
          .sort(sortOption)
          .skip(skip)
          .limit(limitNumber),
  
        Order.countDocuments(filter)
      ]);
  
      // 5. Response
      return res.status(200).json({
        success: true,
        totalOrders,
        currentPage: pageNumber,
        totalPages: Math.ceil(totalOrders / limitNumber),
        orders
      });
  
    } catch (error) {
      console.error("Get All Orders Error:", error);
  
      return res.status(500).json({
        success: false,
        message: "Internal server error"
      });
    }
};



export const updateOrderStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { orderStatus } = req.body;

    // Validate order ID
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid order ID"
      });
    }

    // Allowed statuses
    const allowedStatuses = [
      "Confirmed",
      "Processing",
      "Shipped",
      "Delivered"
    ];

    if (!allowedStatuses.includes(orderStatus)) {
      return res.status(400).json({
        success: false,
        message: "Invalid order status"
      });
    }

    // Find order
    const order = await Order.findById(id);

    if (!order) {
      return res.status(404).json({
        success: false,
        message: "Order not found"
      });
    }

    // Define valid transitions
    const statusTransitions = {
      Pending: ["Confirmed"],
      Confirmed: ["Processing"],
      Processing: ["Shipped"],
      Shipped: ["Delivered"]
    };

    const allowedNextStatuses =
      statusTransitions[order.orderStatus] || [];

    if (!allowedNextStatuses.includes(orderStatus)) {
      return res.status(400).json({
        success: false,
        message: `Cannot change order status from ${order.orderStatus} to ${orderStatus}`
      });
    }

    // Update status
    order.orderStatus = orderStatus;

    await order.save();

    return res.status(200).json({
      success: true,
      message: "Order status updated successfully",
      order
    });

  } catch (error) {
    console.error("Update Order Status Error:", error);

    return res.status(500).json({
      success: false,
      message: "Internal server error"
    });
  }
};

export const shipOrder = async (req, res) => {
  try {
    const { id } = req.params;

    const {
      courierName,
      trackingNumber,
      trackingUrl,
      estimatedDelivery
    } = req.body;

    // Validate order ID
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid order ID"
      });
    }

    // Validate shipping details
    if (!courierName || !trackingNumber) {
      return res.status(400).json({
        success: false,
        message: "Courier name and tracking number are required"
      });
    }

    // Find order
    const order = await Order.findById(id);

    if (!order) {
      return res.status(404).json({
        success: false,
        message: "Order not found"
      });
    }

    // Check order status
    if (
      !["Confirmed", "Processing"].includes(order.orderStatus)
    ) {
      return res.status(400).json({
        success: false,
        message: "This order cannot be shipped"
      });
    }

    // Check payment eligibility
    if (
      order.paymentMethod !== "COD" &&
      order.paymentStatus !== "Paid"
    ) {
      return res.status(400).json({
        success: false,
        message: "Payment must be completed before shipping"
      });
    }

    // Update shipping details
    order.shipping = {
      courierName,
      trackingNumber,
      trackingUrl: trackingUrl || null,
      shippedAt: new Date(),
      estimatedDelivery: estimatedDelivery || null
    };

    order.orderStatus = "Shipped";

    await order.save();

    return res.status(200).json({
      success: true,
      message: "Order shipped successfully",
      order
    });

  } catch (error) {
    console.error("Ship Order Error:", error);

    return res.status(500).json({
      success: false,
      message: "Internal server error"
    });
  }
};

export const deliverOrder = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid order ID"
      });
    }

    const order = await Order.findById(id);

    if (!order) {
      return res.status(404).json({
        success: false,
        message: "Order not found"
      });
    }

    if (order.orderStatus !== "Shipped") {
      return res.status(400).json({
        success: false,
        message: "Only shipped orders can be marked as delivered"
      });
    }

    if (!order.shipping?.shippedAt) {
      return res.status(400).json({
        success: false,
        message: "Shipping information is missing"
      });
    }

    if (
      order.paymentMethod !== "COD" &&
      order.paymentStatus !== "Paid"
    ) {
      return res.status(400).json({
        success: false,
        message: "Payment has not been completed"
      });
    }

    order.orderStatus = "Delivered";
    order.shipping.deliveredAt = new Date();

    await order.save();

    return res.status(200).json({
      success: true,
      message: "Order marked as delivered",
      order
    });

  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message
    });
  }
};


export const confirmCodPayment = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid order ID"
      });
    }

    const order = await Order.findById(id);

    if (!order) {
      return res.status(404).json({
        success: false,
        message: "Order not found"
      });
    }

    if (order.paymentMethod !== "COD") {
      return res.status(400).json({
        success: false,
        message: "This is not a COD order"
      });
    }

    if (order.orderStatus !== "Delivered") {
      return res.status(400).json({
        success: false,
        message: "Order must be delivered before confirming COD payment"
      });
    }

    if (order.paymentStatus === "Paid") {
      return res.status(400).json({
        success: false,
        message: "Payment has already been confirmed"
      });
    }

    if (order.paymentStatus !== "Pending") {
      return res.status(400).json({
        success: false,
        message: "Payment cannot be confirmed in its current state"
      });
    }

    order.paymentStatus = "Paid";
    order.paidAt = new Date();

    await order.save();

    return res.status(200).json({
      success: true,
      message: "COD payment confirmed successfully",
      order
    });

  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

export const getAdminDashboardStats = async (req, res) => {
  try {
    const totalOrders = await Order.countDocuments();

    const pendingOrders = await Order.countDocuments({
      orderStatus: "Pending",
    });

    const deliveredOrders = await Order.countDocuments({
      orderStatus: "Delivered",
    });

    const salesResult = await Order.aggregate([
      {
        $match: {
          orderStatus: "Delivered",
        },
      },
      {
        $group: {
          _id: null,
          totalSales: {
            $sum: "$totalAmount",
          },
        },
      },
    ]);

    const totalSales = salesResult[0]?.totalSales || 0;

    return res.status(200).json({
      success: true,
      stats: {
        totalOrders,
        pendingOrders,
        deliveredOrders,
        totalSales,
      },
    });
  } catch (error) {
    console.error("Dashboard stats error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch dashboard statistics",
    });
  }
};


export const expirePendingOrders = async () => {
  const now = new Date();

  try {
    // 1. Find expired online orders
    const expiredOrders = await Order.find({
      paymentMethod: { $in: ["UPI", "CARD"] },
      paymentStatus: "Pending",
      orderStatus: "Pending",
      paymentExpiresAt: { $lte: now },
      stockRestoredAt: null,
    })
      .select("_id")
      .lean();

    if (expiredOrders.length === 0) {
      return {
        success: true,
        expiredCount: 0,
      };
    }

    let expiredCount = 0;

    // 2. Process each order independently
    for (const expiredOrder of expiredOrders) {
      const session = await mongoose.startSession();

      try {
        await session.withTransaction(async () => {
          // 3. Claim the order for expiry
          // Only one process can successfully update this order.
          const order = await Order.findOneAndUpdate(
            {
              _id: expiredOrder._id,
              paymentMethod: { $in: ["UPI", "CARD"] },
              paymentStatus: "Pending",
              orderStatus: "Pending",
              paymentExpiresAt: { $lte: now },
              stockRestoredAt: null,
            },
            {
              $set: {
                orderStatus: "Cancelled",
                paymentStatus: "Failed",
                stockRestoredAt: now,
              },
            },
            {
              new: true,
              session,
            }
          );

          // Another process may already have handled this order.
          if (!order) return;

          // 4. Aggregate quantities by product
          const stockToRestore = new Map();

          for (const item of order.orderItems) {
            const productId = String(item.product);

            const currentQuantity =
              stockToRestore.get(productId) || 0;

            stockToRestore.set(
              productId,
              currentQuantity + item.quantity
            );
          }

          // 5. Restore product stock
          for (const [productId, quantity] of stockToRestore) {
            const result = await Product.updateOne(
              { _id: productId },
              {
                $inc: {
                  stock: quantity,
                },
              },
              { session }
            );

            if (result.matchedCount !== 1) {
              throw new Error(
                `Product ${productId} not found while restoring stock`
              );
            }
          }

          expiredCount++;
        });
      } catch (error) {
        console.error(
          `Failed to expire order ${expiredOrder._id}:`,
          error
        );
      } finally {
        await session.endSession();
      }
    }

    return {
      success: true,
      expiredCount,
    };

  } catch (error) {
    console.error("Expire pending orders error:", error);
    throw error;
  }
};

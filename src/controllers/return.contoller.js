
import mongoose from "mongoose";
import { randomBytes } from "crypto";

import Order from "../models/order.model.js";
import Return from "../models/return.model.js";


export const returnOrder = async (req, res) => {
  try {
    const { orderId, items } = req.body;

    // 1. Validate order ID
    if (!mongoose.Types.ObjectId.isValid(orderId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid order ID"
      });
    }

    // 2. Validate items array
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Please provide at least one item to return"
      });
    }

    // 3. Find order belonging to logged-in user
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

    // 4. Order must be delivered
    if (order.orderStatus !== "Delivered") {
      return res.status(400).json({
        success: false,
        message: "Only delivered orders can be returned"
      });
    }

    // 5. Check return window
    const RETURN_WINDOW_DAYS = 7;

    const deliveredAt = order.shipping?.deliveredAt;

    if (!deliveredAt) {
      return res.status(400).json({
        success: false,
        message: "Delivery date is unavailable"
      });
    }

    const daysSinceDelivery =
      (Date.now() - new Date(deliveredAt).getTime()) /
      (1000 * 60 * 60 * 24);

    if (
      daysSinceDelivery < 0 ||
      daysSinceDelivery > RETURN_WINDOW_DAYS
    ) {
      return res.status(400).json({
        success: false,
        message: "Return window has expired"
      });
    }

    // 6. Prevent duplicate orderItemIds in one request
    const itemIds = items.map(item => String(item.orderItemId));

    if (new Set(itemIds).size !== itemIds.length) {
      return res.status(400).json({
        success: false,
        message: "Duplicate order items are not allowed"
      });
    }

    // 7. Find previous return requests for this order
    const previousReturns = await Return.find({
      order: orderId,
      returnStatus: { $ne: "Rejected" }
    });

    // 8. Prepare return items
    const returnItems = [];

    for (const requestedItem of items) {

      const {
        orderItemId,
        quantity,
        reason,
        description
      } = requestedItem;

      // Validate order item ID
      if (!mongoose.Types.ObjectId.isValid(orderItemId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid order item ID"
        });
      }

      // Validate quantity
      if (
        !Number.isInteger(quantity) ||
        quantity <= 0
      ) {
        return res.status(400).json({
          success: false,
          message: "Return quantity must be a positive integer"
        });
      }

      // Validate reason
      if (!reason || !reason.trim()) {
        return res.status(400).json({
          success: false,
          message: "Return reason is required"
        });
      }

      // Find the item inside the original order
      const orderItem = order.orderItems.find(
        item => item._id.toString() === orderItemId
      );

      if (!orderItem) {
        return res.status(400).json({
          success: false,
          message: "This item does not belong to the specified order"
        });
      }

      // Calculate previously requested return quantity
      const previouslyRequestedQuantity = previousReturns.reduce(
        (total, returnRequest) => {

          const previousItem = returnRequest.items.find(
            item =>
              item.orderItemId.toString() === orderItemId
          );

          return total + (previousItem?.quantity || 0);
        },
        0
      );

      // Calculate remaining eligible quantity
      const remainingQuantity =
        orderItem.quantity - previouslyRequestedQuantity;

      if (quantity > remainingQuantity) {
        return res.status(400).json({
          success: false,
          message: `Only ${remainingQuantity} unit(s) are eligible for return`
        });
      }

      // Store original product details from the order
      returnItems.push({
        orderItemId: orderItem._id,
        product: orderItem.product,
        name: orderItem.name,
        image: orderItem.image || null,
        quantity,
        unitPrice: orderItem.price,
        reason: reason.trim(),
        description: description?.trim() || ""
      });
    }

    // 9. Generate return number
    const returnNumber =
      `RET-${Date.now()}-${randomBytes(3).toString("hex").toUpperCase()}`;

    // 10. Create return request
    const newReturn = await Return.create({
      returnNumber,
      order: order._id,
      user: req.user._id,
      items: returnItems,
      returnStatus: "Requested",
      refundStatus: "NotApplicable",
      refundAmount: 0
    });

    return res.status(201).json({
      success: true,
      message: "Return request submitted successfully",
      return: newReturn
    });

  } catch (error) {
    console.error("Return order error:", error);

    return res.status(500).json({
      success: false,
      message: "Something went wrong while submitting return request"
    });
  }
};


export const getMyReturns = async (req, res) => {
    try {
      // 1. Pagination parameters
      const page = Math.max(1, Number(req.query.page) || 1);
      const limit = Math.min(
        50,
        Math.max(1, Number(req.query.limit) || 10)
      );
  
      const skip = (page - 1) * limit;
  
      // 2. Find return requests belonging to logged-in user
      const [returns, totalReturns] = await Promise.all([
        Return.find({
          user: req.user._id
        })
          .populate("order", "orderNumber totalAmount orderStatus")
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(limit)
          .lean(),
  
        Return.countDocuments({
          user: req.user._id
        })
      ]);
  
      // 3. Return response
      return res.status(200).json({
        success: true,
        returns,
        pagination: {
          totalReturns,
          currentPage: page,
          totalPages: Math.ceil(totalReturns / limit),
          limit
        }
      });
  
    } catch (error) {
      console.error("Get my returns error:", error);
  
      return res.status(500).json({
        success: false,
        message: "Unable to fetch your return requests"
      });
    }
};
  

export const getAllReturns = async (req, res) => {
    try {
      const {
        returnStatus,
        refundStatus,
        search,
        sort = "newest"
      } = req.query;
  
      // 1. Pagination
      const page = Math.max(1, Number(req.query.page) || 1);
  
      const limit = Math.min(
        50,
        Math.max(1, Number(req.query.limit) || 10)
      );
  
      const skip = (page - 1) * limit;
  
      // 2. Build filter
      const filter = {};
  
      if (returnStatus) {
        filter.returnStatus = returnStatus;
      }
  
      if (refundStatus) {
        filter.refundStatus = refundStatus;
      }
  
      // 3. Search by return number
      if (search) {
        filter.returnNumber = {
          $regex: search,
          $options: "i"
        };
      }
  
      // 4. Sorting
      const sortOption =
        sort === "oldest"
          ? { createdAt: 1 }
          : { createdAt: -1 };
  
      // 5. Fetch returns and total count
      const [returns, totalReturns] = await Promise.all([
        Return.find(filter)
          .populate("user", "name email")
          .populate("order", "orderNumber totalAmount orderStatus")
          .sort(sortOption)
          .skip(skip)
          .limit(limit)
          .lean(),
  
        Return.countDocuments(filter)
      ]);
  
      // 6. Response
      return res.status(200).json({
        success: true,
        returns,
        pagination: {
          totalReturns,
          currentPage: page,
          totalPages: Math.ceil(totalReturns / limit),
          limit
        }
      });
  
    } catch (error) {
      console.error("Get all returns error:", error);
  
      return res.status(500).json({
        success: false,
        message: "Unable to fetch return requests"
      });
    }
};
  

export const updateReturnStatus = async (req, res) => {
    try {
      const { id } = req.params;
  
      const {
        status,
        courierName,
        trackingNumber,
        inspectionNotes
      } = req.body;
  
      // 1. Validate Return ID
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({
          success: false,
          message: "Invalid return ID"
        });
      }
  
      // 2. Validate requested status
      const validStatuses = [
        "Approved",
        "Rejected",
        "PickupScheduled",
        "PickedUp",
        "Received",
        "InspectionPassed",
        "InspectionFailed"
      ];
  
      if (!validStatuses.includes(status)) {
        return res.status(400).json({
          success: false,
          message: "Invalid return status"
        });
      }
  
      // 3. Find return request
      const returnRequest = await Return.findById(id);
  
      if (!returnRequest) {
        return res.status(404).json({
          success: false,
          message: "Return request not found"
        });
      }
  
      // 4. Define allowed status transitions
      const allowedTransitions = {
        Requested: ["Approved", "Rejected"],
        Approved: ["PickupScheduled"],
        PickupScheduled: ["PickedUp"],
        PickedUp: ["Received"],
        Received: ["InspectionPassed", "InspectionFailed"]
      };
  
      const allowedNextStatuses =
        allowedTransitions[returnRequest.returnStatus] || [];
  
      if (!allowedNextStatuses.includes(status)) {
        return res.status(400).json({
          success: false,
          message: `Cannot change return status from ${returnRequest.returnStatus} to ${status}`
        });
      }
  
      // 5. Validate pickup details
      if (status === "PickupScheduled") {
        if (!courierName?.trim() || !trackingNumber?.trim()) {
          return res.status(400).json({
            success: false,
            message: "Courier name and tracking number are required"
          });
        }
  
        returnRequest.pickup.courierName = courierName.trim();
        returnRequest.pickup.trackingNumber = trackingNumber.trim();
      }
  
      // 6. Record pickup date
      if (status === "PickedUp") {
        returnRequest.pickup.pickedUpAt = new Date();
      }
  
      // 7. Record inspection details
      if (
        status === "InspectionPassed" ||
        status === "InspectionFailed"
      ) {
        returnRequest.inspection.inspectedAt = new Date();
  
        returnRequest.inspection.notes =
          inspectionNotes?.trim() || "";
      }
  
      // 8. Update return status
      returnRequest.returnStatus = status;
  
      await returnRequest.save();
  
      return res.status(200).json({
        success: true,
        message: `Return status updated to ${status}`,
        return: returnRequest
      });
  
    } catch (error) {
      console.error("Update return status error:", error);
  
      return res.status(500).json({
        success: false,
        message: "Unable to update return status"
      });
    }
};
  
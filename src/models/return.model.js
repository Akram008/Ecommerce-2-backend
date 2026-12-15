
import mongoose from "mongoose";

const returnItemSchema = new mongoose.Schema({
  // Reference to the specific item inside Order.orderItems
  orderItemId: {
    type: mongoose.Schema.Types.ObjectId,
    required: true
  },

  product: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Product",
    required: true
  },

  // Product details copied from the original order
  name: {
    type: String,
    required: true
  },

  image: {
    type: String,
    default: null
  },

  // How many units the customer wants to return
  quantity: {
    type: Number,
    required: true,
    min: 1
  },

  unitPrice: {
    type: Number,
    required: true
  },

  reason: {
    type: String,
    required: true
  },

  description: {
    type: String,
    default: ""
  }

}, { _id: true });


const returnSchema = new mongoose.Schema({

  returnNumber: {
    type: String,
    unique: true
  },

  order: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Order",
    required: true
  },

  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true
  },

  items: {
    type: [returnItemSchema],
    required: true
  },

  returnStatus: {
    type: String,
    enum: [
      "Requested",
      "Approved",
      "Rejected",
      "PickupScheduled",
      "PickedUp",
      "Received",
      "InspectionPassed",
      "InspectionFailed",
      "Completed"
    ],
    default: "Requested"
  },

  refundInitiatedAt: {
    type: Date,
    default: null
  },

  refundProcessedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    default: null
  },

  refundFailureReason: {
    type: String,
    default: null
  },

  refundStatus: {
    type: String,
    enum: [
      "NotApplicable",
      "Pending",
      "Processing",
      "Completed",
      "Failed"
    ],
    default: "NotApplicable"
  },

  refundAmount: {
    type: Number,
    default: 0,
    min: 0
  },

  refundReference: {
    type: String,
    default: null
  },

  refundMethod: {
    type: String,
    enum: ["OriginalPaymentMethod", "UPI", "BankTransfer", null],
    default: null
  },

  refundCompletedAt: {
    type: Date,
    default: null
  },

  pickup: {
    courierName: {
      type: String,
      default: null
    },
    trackingNumber: {
      type: String,
      default: null
    },
    pickedUpAt: {
      type: Date,
      default: null
    }
  },

  inspection: {
    inspectedAt: {
      type: Date,
      default: null
    },
    notes: {
      type: String,
      default: ""
    }
  }

}, { timestamps: true });

const Return = mongoose.model("Return", returnSchema);

export default Return;

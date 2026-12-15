import mongoose from "mongoose";

const orderItemsSchema = new mongoose.Schema(
    {
        product: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "Product",
          required: true
        },
        name: {
          type: String,
          required: true
        },
        image: {
          url: { type: String, required: true, trim: true },
          alt: { type: String, trim: true, default: "" },
        },
        price: {
          type: Number,
          required: true
        },
        quantity: {
          type: Number,
          required: true
        },
        subtotal: {
          type: Number,
          required: true
        }
    }, 
    {_id: true} 
)

const shippingSchema = new mongoose.Schema (
    {
      courierName: {
        type: String,
        default: null
      },

      trackingNumber: {
        type: String,
        default: null
      },

      trackingUrl: {
        type: String,
        default: null
      },

      shippedAt: {
        type: Date,
        default: null
      },

      estimatedDelivery: {
        type: Date,
        default: null
      },

      deliveredAt: {
        type: Date,
        default: null
      }
    }
)

const orderSchema = new mongoose.Schema(
  {
    orderNumber: {
      type: String,
      unique: true,
      required: true
    },

    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },

    orderItems: [orderItemsSchema],

    shippingAddress: {
      fullName: String,
      phone: String,
      addressLine: String,
      city: String,
      state: String,
      pincode: String,
      country: String
    },

    shipping: shippingSchema,

    subtotal: {
      type: Number,
      required: true
    },

    discount: {
      type: Number,
      default: 0
    },

    shippingCharge: {
      type: Number,
      default: 0
    },

    tax: {
      type: Number,
      default: 0
    },

    totalAmount: {
      type: Number,
      required: true
    },

    paymentMethod: {
      type: String,
      enum: ["COD", "UPI", "CARD"],
      required: true
    },

    paymentStatus: {
      type: String,
      enum: ["Pending", "Paid", "Failed", "Refunded"],
      default: "Pending"
    },

    paymentExpiresAt: {
      type: Date,
      default: null,
    },
    
    stockRestoredAt: {
      type: Date,
      default: null,
    },

    paymentDetails: {
      provider: {
        type: String,
        enum: ["Razorpay", "Other", null],
        default: null
      },

      providerOrderId: {
        type: String,
        default: null
      },

      providerPaymentId: {
        type: String,
        default: null
      }
    },

    paidAt: {
      type: "Date", 
      default: null 
    },

    orderStatus: {
      type: String,
      enum: [
        "Pending",
        "Confirmed",
        "Processing",
        "Shipped",
        "Delivered",
        "Cancelled",
        "Returned"
      ],
      default: "Pending"
    }, 


    refundDetails: {
      providerRefundId: {
        type: String,
        default: null,
      },

      idempotencyKey: {
        type: String,
        default: null,
      },

      amount: {
        type: Number,
        default: 0,
        min: 0,
      },

      status: {
        type: String,
        enum: [
          "NotInitiated",
          "Pending",
          "Processed",
          "Failed",
        ],
        default: "NotInitiated",
      },

      reason: {
        type: String,
        default: "",
      },

      initiatedAt: {
        type: Date,
        default: null,
      },

      processedAt: {
        type: Date,
        default: null,
      },

      failureReason: {
        type: String,
        default: null,
      },
    },


  },
  { timestamps: true }
);

const Order = mongoose.model("Order", orderSchema);

export default Order;
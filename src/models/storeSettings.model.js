import mongoose from "mongoose";

const storeSettingsSchema = new mongoose.Schema(
  {
    store: {
      name: {
        type: String,
        default: "My Store",
        trim: true,
      },
      email: {
        type: String,
        default: "",
        trim: true,
        lowercase: true,
      },
      phone: {
        type: String,
        default: "",
        trim: true,
      },
      address: {
        type: String,
        default: "",
        trim: true,
      },
      logo: {
        type: String,
        default: "",
      },
    },

    shipping: {
      enabled: {
        type: Boolean,
        default: true,
      },
      flatRate: {
        type: Number,
        default: 0,
        min: 0,
      },
      freeShippingThreshold: {
        type: Number,
        default: 0,
        min: 0,
      },
    },

    payments: {
      COD: {
        type: Boolean,
        default: true,
      },
      UPI: {
        type: Boolean,
        default: true,
      },
      CARD: {
        type: Boolean,
        default: true,
      },
    },

    tax: {
      gstRegistered: {
        type: Boolean,
        default: false,
      },
      gstin: {
        type: String,
        default: "",
        trim: true,
        uppercase: true,
      },
      gstEnabled: {
        type: Boolean,
        default: false,
      },
    },
  },
  {
    timestamps: true,
  }
);

const StoreSettings = mongoose.model(
  "StoreSettings",
  storeSettingsSchema
);

export default StoreSettings;

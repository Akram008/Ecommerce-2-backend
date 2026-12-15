import StoreSettings from "../models/storeSettings.model.js";

// GET STORE SETTINGS
export const getStoreSettings = async (req, res) => {
  try {
    let settings = await StoreSettings.findOne();

    // Create default settings if none exist
    if (!settings) {
      settings = await StoreSettings.create({});
    }

    return res.status(200).json({
      success: true,
      message: "Store settings fetched successfully",
      settings,
    });

  } catch (error) {
    console.error("Get Store Settings Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch store settings",
    });
  }
};


// UPDATE STORE SETTINGS
export const updateStoreSettings = async (req, res) => {
  try {
    const { store, shipping, payments, tax } = req.body;

    const updateData = {};

    // Helper: validate and add string fields
    const addString = (object, key, path) => {
      if (object && Object.hasOwn(object, key)) {
        if (typeof object[key] !== "string") {
          throw new Error(`${path} must be a string`);
        }

        updateData[path] = object[key].trim();
      }
    };

    // Helper: validate and add boolean fields
    const addBoolean = (object, key, path) => {
      if (object && Object.hasOwn(object, key)) {
        if (typeof object[key] !== "boolean") {
          throw new Error(`${path} must be a boolean`);
        }

        updateData[path] = object[key];
      }
    };

    // Helper: validate and add numeric fields
    const addNumber = (object, key, path) => {
      if (object && Object.hasOwn(object, key)) {
        const value = object[key];

        if (
          value === "" ||
          value === null ||
          !Number.isFinite(Number(value)) ||
          Number(value) < 0
        ) {
          throw new Error(`${path} must be a valid non-negative number`);
        }

        updateData[path] = Number(value);
      }
    };

    // Store fields
    addString(store, "name", "store.name");
    addString(store, "email", "store.email");
    addString(store, "phone", "store.phone");
    addString(store, "address", "store.address");
    addString(store, "logo", "store.logo");

    // Shipping fields
    addBoolean(shipping, "enabled", "shipping.enabled");
    addNumber(shipping, "flatRate", "shipping.flatRate");
    addNumber(
      shipping,
      "freeShippingThreshold",
      "shipping.freeShippingThreshold"
    );

    // Payment fields
    addBoolean(payments, "COD", "payments.COD");
    addBoolean(payments, "UPI", "payments.UPI");
    addBoolean(payments, "CARD", "payments.CARD");

    // Tax fields
    addBoolean(tax, "gstRegistered", "tax.gstRegistered");
    addString(tax, "gstin", "tax.gstin");
    addBoolean(tax, "gstEnabled", "tax.gstEnabled");

    if (Object.keys(updateData).length === 0) {
      return res.status(400).json({
        success: false,
        message: "No valid settings provided",
      });
    }

    // Retrieve existing settings to validate the combined tax configuration
    const existingSettings = await StoreSettings.findOne();

    const gstRegistered =
      updateData["tax.gstRegistered"] ??
      existingSettings?.tax?.gstRegistered ??
      false;

    const gstin =
      updateData["tax.gstin"] ??
      existingSettings?.tax?.gstin ??
      "";

    const gstEnabled =
      updateData["tax.gstEnabled"] ??
      existingSettings?.tax?.gstEnabled ??
      false;

    if (gstEnabled && (!gstRegistered || !gstin.trim())) {
      return res.status(400).json({
        success: false,
        message: "GST must be registered and a GSTIN must be provided before enabling GST",
      });
    }

    // Update existing settings or create the first settings document
    const settings = await StoreSettings.findOneAndUpdate(
      {},
      { $set: updateData },
      {
        returnDocument: "after",
        upsert: true,
        runValidators: true,
        setDefaultsOnInsert: true,
      }
    );

    return res.status(200).json({
      success: true,
      message: "Store settings updated successfully",
      settings,
    });

  } catch (error) {
    console.error("Update Store Settings Error:", error);

    return res.status(400).json({
      success: false,
      message: error.message || "Failed to update store settings",
    });
  }
};


export const getCheckoutSettings = async (req, res) => {
    try {
      const settings = await StoreSettings.findOne()
        .select("shipping.enabled shipping.flatRate shipping.freeShippingThreshold payments")
        .lean();
  
      return res.status(200).json({
        success: true,
        checkoutSettings: {
          shipping: settings?.shipping || {
            enabled: true,
            flatRate: 0,
            freeShippingThreshold: 0,
          },
          payments: settings?.payments || {
            COD: true,
            UPI: true,
            CARD: true,
          },
        },
      });
  
    } catch (error) {
      console.error("Checkout Settings Error:", error);
  
      return res.status(500).json({
        success: false,
        message: "Failed to fetch checkout settings",
      });
    }
  };
  

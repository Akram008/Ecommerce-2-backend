import Product from "../models/product.model.js";
import Order from "../models/order.model.js";

import uploadToCloudinary from "../utils/cloudinary.js";

export const createProduct = async (req, res) => {
  try {
    const {
      name,
      slug,
      description,
      brand,
      category,
      sku,
      price,
      compareAtPrice,
      currency,
      stock,
      variants,
      tags,
      isPublished,
    } = req.body;

    const imagePath = req.file?.path

    if (!name || price === undefined || price === "" || !category) {
      return res.status(400).json({
        message: "name, price, and category are required",
      });
    }

    if (!req.file) {
      return res.status(400).json({
        message: "Product image is required",
      });
    }

    const imageRes = await uploadToCloudinary(imagePath) 

    const imageUrl = imageRes.secure_url


    const parseArrayField = (value, fieldName) => {
      if (!value) return [];

      try {
        const parsed = JSON.parse(value);

        if (!Array.isArray(parsed)) {
          throw new Error(`${fieldName} must be an array`);
        }

        return parsed;
      } catch {
        throw new Error(`Invalid ${fieldName} format`);
      }
    };

    const variantsArray = parseArrayField(variants, "variants");
    const tagsArray = parseArrayField(tags, "tags");

    const published = isPublished === true || isPublished === "true";

    const product = await Product.create({
      name,
      slug,
      description,
      brand,
      category,
      sku,
      price,
      compareAtPrice,
      currency,
      stock,
      images: [{url: imageUrl}],
      variants: variantsArray,
      tags: tagsArray,
      isPublished: published,
    });

    return res.status(201).json({
      message: "Product created",
      product,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: "Product slug or SKU already exists" });
    }

    if (error.message.startsWith("Invalid ")) {
      return res.status(400).json({
        message: error.message,
      });
    }

    if (error.name === "ValidationError") {
      return res.status(400).json({ message: error.message });
    }

    return res.status(500).json({ message: "Failed to create product" });
  }
};

export const getAllProducts = async (req, res) => {
  try {
      const products = await Product.find()
          .sort({ createdAt: -1 })
          .lean();

      return res.status(200).json({
          success: true,
          count: products.length,
          products
      });

  } catch (error) {
      console.error("Get All Products Error:", error);

      return res.status(500).json({
          success: false,
          message: "Failed to fetch products",
          error: error.message
      });
  }
};

export const getProductById = async (req, res) => {
  try {
    const { id } = req.params;

    const product = await Product.findById(id)

    if (!product) {
      return res.status(404).json({
        success: false,
        message: "Product not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Product fetched successfully",
      product,
    });

  } catch (error) {
    console.error("Get Product By ID Error:", error);

    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};

export const removeProduct = async (req, res) => {
  try {
    const { id } = req.params;

    const product = await Product.findByIdAndUpdate(
      id,
      { isDeleted: true },
      { new: true }
    );

    if (!product) {
      return res.status(404).json({
        success: false,
        message: "Product not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Product deleted successfully",
    });

  } catch (error) {
    console.error("Remove Product Error:", error);

    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};


export const updateProduct = async (req, res) => {
  try {
    const { id } = req.params;

    const product = await Product.findById(id);

    if (!product) {
      return res.status(404).json({
        success: false,
        message: "Product not found",
      });
    }

    const updateData = {};

    // Fields that can be updated
    const allowedFields = [
      "name",
      "slug",
      "description",
      "brand",
      "category",
      "sku",
      "price",
      "compareAtPrice",
      "currency",
      "stock",
    ];

    allowedFields.forEach((field) => {
      if (req.body[field] !== undefined) {
        updateData[field] = req.body[field];
      }
    });

    // Convert numeric fields
    ["price", "stock", "compareAtPrice"].forEach((field) => {
      if (updateData[field] !== undefined) {
        if (updateData[field] === "") {
          if (field === "compareAtPrice") {
            updateData[field] = undefined;
          } else {
            throw new Error(`${field} cannot be empty`);
          }
        } else {
          updateData[field] = Number(updateData[field]);
        }
      }
    });

    // Parse variants
    if (req.body.variants !== undefined) {
      const variants =
        typeof req.body.variants === "string"
          ? JSON.parse(req.body.variants)
          : req.body.variants;

      if (!Array.isArray(variants)) {
        throw new Error("Invalid variants format");
      }

      updateData.variants = variants;
    }

    // Parse tags
    if (req.body.tags !== undefined) {
      const tags =
        typeof req.body.tags === "string"
          ? JSON.parse(req.body.tags)
          : req.body.tags;

      if (!Array.isArray(tags)) {
        throw new Error("Invalid tags format");
      }

      updateData.tags = tags;
    }

    // Parse published status
    if (req.body.isPublished !== undefined) {
      updateData.isPublished =
        req.body.isPublished === true ||
        req.body.isPublished === "true";
    }

    // Generate slug if name changed and slug wasn't supplied
    if (
      updateData.name &&
      updateData.slug === undefined
    ) {
      updateData.slug = updateData.name
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "");
    }

    // Normalize SKU
    if (updateData.sku !== undefined) {
      updateData.sku = updateData.sku.toUpperCase().trim();
    }

    // Optional image upload
    if (req.file) {
      const imageRes = await uploadToCloudinary(
        req.file.path
      );

      updateData.images = [
        {
          url: imageRes.secure_url,
          alt: updateData.name || product.name,
        },
      ];
    }

    const updatedProduct = await Product.findByIdAndUpdate(
      id,
      { $set: updateData },
      {
        new: true,
        runValidators: true,
      }
    );

    return res.status(200).json({
      success: true,
      message: "Product updated successfully",
      product: updatedProduct,
    });
  } catch (error) {
    console.error("Update Product Error:", error);

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Product slug or SKU already exists",
      });
    }

    if (
      error instanceof SyntaxError ||
      error.message.startsWith("Invalid ") ||
      error.message.includes("cannot be empty")
    ) {
      return res.status(400).json({
        success: false,
        message: error.message,
      });
    }

    if (error.name === "ValidationError" ||
        error.name === "CastError") {
      return res.status(400).json({
        success: false,
        message: error.message,
      });
    }

    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};


export const getProductsByFilter = async (req, res) => {
  try {
    const {
      category,
      brand,
      minPrice,
      maxPrice,
      search,
      sort,
      page = 1,
      limit = 12,
    } = req.query;

    // Build filter object
    const filter = {
      isDeleted: { $ne: true },
    };

    if (category) {
      filter.category = category;
    }

    if (brand) {
      filter.brand = brand;
    }

    if (search) {
      search.startsWith("SKU-") ? filter.sku = search : filter.name = { $regex: search, $options: "i" };
    }

    if (minPrice || maxPrice) {
      filter.price = {};

      if (minPrice) filter.price.$gte = Number(minPrice);
      if (maxPrice) filter.price.$lte = Number(maxPrice);
    }

    // Sorting
    let sortOption = {};

    switch (sort) {
      case "price-low":
        sortOption.price = 1;
        break;

      case "price-high":
        sortOption.price = -1;
        break;

      case "newest":
        sortOption.createdAt = -1;
        break;

      case "oldest":
        sortOption.createdAt = 1;
        break;

      default:
        sortOption.createdAt = -1;
    }

    // Pagination
    const skip = (Number(page) - 1) * Number(limit);

    const [products, totalProducts] = await Promise.all([
      Product.find(filter)
        .sort(sortOption)
        .skip(skip)
        .limit(Number(limit)),

      Product.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      totalProducts,
      currentPage: Number(page),
      totalPages: Math.ceil(totalProducts / Number(limit)),
      products,
    });

  } catch (error) {
    console.error("Get Products By Filter Error:", error);

    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};

export const getBestSellingProducts = async (req, res) => {
  try {
    const products = await Order.aggregate([
      {
        $match: {
          orderStatus: "Delivered",
          paymentStatus: "Paid"
        }
      },
      {
        $unwind: "$orderItems"
      },
      {
        $group: {
          _id: "$orderItems.product",
          totalSold: {
            $sum: "$orderItems.quantity"
          }
        }
      },
      {
        $sort: {
          totalSold: -1
        }
      },
      {
        $limit: 8
      },
      {
        $lookup: {
          from: Product.collection.name,
          localField: "_id",
          foreignField: "_id",
          as: "product"
        }
      },
      {
        $unwind: "$product"
      },
      {
        $replaceRoot: {
          newRoot: {
            $mergeObjects: [
              "$product",
              { totalSold: "$totalSold" }
            ]
          }
        }
      }
    ]);

    return res.status(200).json({
      success: true,
      message: "Best-selling products fetched successfully",
      products
    });

  } catch (error) {
    console.error("Get best sellers error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch best-selling products"
    });
  }
};

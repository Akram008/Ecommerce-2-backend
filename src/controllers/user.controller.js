import User from "../models/user.model.js";
import mongoose from "mongoose";
import Order from "../models/order.model.js";
import { generateToken } from "../utils/jwt.js";

export const createUser = async (req, res) => {
  try {
    const { name, email, password, phone, role, addresses } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({
        message: "name, email, and password are required",
      });
    }

    const user = await User.create({
      name,
      email,
      password,
      phone,
      role,
      addresses,
    });

    const token = generateToken(user);

    const options = {
      httpOnly: true, 
      secure: false, 
      sameSite: "lax"       
    }

    res.cookie("token", token, options) 

    return res.status(201).json({
      message: "User created",
      user,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: "Email is already registered" });
    }

    if (error.name === "ValidationError") {
      return res.status(400).json({ message: error.message });
    }

    return res.status(500).json({ message: "Failed to create user", error: error});
  }
};

export const loginUser = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        message: "email and password are required",
      });
    }

    const user = await User.findOne({ email: email.trim() }).select(
      "+password"
    );

    if (!user || !user.isActive) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    const token = generateToken(user);
    const safeUser = user.toJSON();

    const options = {
      httpOnly: true, 
      secure: false, 
      sameSite: "lax" 
    }

    res.cookie("token", token, options) 

    return res.status(200).json({
      message: "Login successful",
      user: safeUser,
    });
  } catch (error) {
    return res.status(500).json({ message: "Failed to login" });
  }
};

export const getLoggedInUser = async (req, res) => {
  try {
    // Get the logged-in user's ID from protect middleware
    const userId = req.user._id;

    // Fetch user details from database
    const user = await User.findById(userId).select("-password");

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found"
      });
    }

    return res.status(200).json({
      success: true,
      message: "User fetched successfully",
      user
    });

  } catch (error) {
    console.error("Get logged-in user error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch user details"
    });
  }
};

export const logoutUser = async(req, res)=>{
  try {
    const options = {
      httpOnly: true, 
      secure: false, 
      sameSite: "lax" 
    }
  
    res.clearCookie("token", options)
    return res.status(200).json({message: "User Successfully LoggedOut!"}) 
  } catch (error) {
    return res.status(500).json({message: error?.message || "Failed to logout!"}) 
  } 
}

export const getAllUsers = async (req, res) => {
  try {
    const {
      search = "",
      page = 1,
      limit = 10,
    } = req.query;

    const currentPage = Math.max(1, Number(page) || 1);
    const pageSize = Math.min(50, Math.max(1, Number(limit) || 10));

    const pipeline = [
      {
        $match: {
          role: "customer",
          ...(search.trim()
            ? {
                $or: [
                  { name: { $regex: search.trim(), $options: "i" } },
                  { email: { $regex: search.trim(), $options: "i" } },
                ],
              }
            : {}),
        },
      },
      {
        $lookup: {
          from: "orders",
          localField: "_id",
          foreignField: "user",
          as: "customerOrders",
        },
      },
      {
        $addFields: {
          orderCount: { $size: "$customerOrders" },
        },
      },
      {
        $project: {
          name: 1,
          email: 1,
          phone: 1,
          isActive: 1,
          createdAt: 1,
          orderCount: 1,
        },
      },
      {
        $sort: { createdAt: -1 },
      },
      {
        $facet: {
          users: [
            { $skip: (currentPage - 1) * pageSize },
            { $limit: pageSize },
          ],
          totalCount: [{ $count: "count" }],
        },
      },
    ];

    const [result] = await User.aggregate(pipeline);

    const users = result.users || [];
    const totalUsers = result.totalCount[0]?.count || 0;

    return res.status(200).json({
      success: true,
      message: "Customers fetched successfully",
      users,
      pagination: {
        totalUsers,
        currentPage,
        totalPages: Math.ceil(totalUsers / pageSize),
        limit: pageSize,
      },
    });

  } catch (error) {
    console.error("Get All Users Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch customers",
    });
  }
};

export const getCustomerDetails = async (req, res) => {
  try {
    const { id } = req.params;
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10));

    // Validate MongoDB ObjectId
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid customer ID",
      });
    }

    // Fetch customer details
    const customer = await User.findOne({
      _id: id,
      role: "customer",
    }).select("-password");

    if (!customer) {
      return res.status(404).json({
        success: false,
        message: "Customer not found",
      });
    }

    // Fetch customer's order history
    const [orders, totalOrders] = await Promise.all([
      Order.find({ user: id })
        .select(
          "orderNumber orderItems totalAmount paymentMethod paymentStatus orderStatus createdAt"
        )
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),

      Order.countDocuments({ user: id }),
    ]);

    return res.status(200).json({
      success: true,
      customer,
      orders,
      pagination: {
        totalOrders,
        currentPage: page,
        totalPages: Math.ceil(totalOrders / limit),
        limit,
      },
    });

  } catch (error) {
    console.error("Get Customer Details Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch customer details",
    });
  }
};

export const updateCustomerStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { isActive } = req.body;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid customer ID",
      });
    }

    if (typeof isActive !== "boolean") {
      return res.status(400).json({
        success: false,
        message: "isActive must be a boolean",
      });
    }

    const customer = await User.findOneAndUpdate(
      {
        _id: id,
        role: "customer",
      },
      {
        $set: { isActive },
      },
      {
        new: true,
        runValidators: true,
      }
    ).select("name email isActive");

    if (!customer) {
      return res.status(404).json({
        success: false,
        message: "Customer not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: `Customer account ${
        isActive ? "activated" : "deactivated"
      } successfully`,
      customer,
    });

  } catch (error) {
    console.error("Update Customer Status Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update customer status",
    });
  }
};

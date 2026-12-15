import { Router } from "express";
import { createUser, getAllUsers, getCustomerDetails, getLoggedInUser, loginUser, logoutUser, updateCustomerStatus } from "../controllers/user.controller.js";
import { authenticate, authorize } from "../middlewares/auth.middleware.js";

const router = Router();

router.post("/create-user", createUser);
router.post("/login", loginUser);
router.get("/loggedin-user", authenticate, getLoggedInUser) 
router.post("/logout", authenticate, logoutUser) 
router.get("/admin/customers", authenticate, authorize("admin") ,getAllUsers)
router.patch("/admin/customers/:id/status", authenticate, authorize("admin") ,updateCustomerStatus)
router.get("/admin/customers/:id", authenticate, authorize("admin") ,getCustomerDetails)

export default router;

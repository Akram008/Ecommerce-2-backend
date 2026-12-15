import { Router } from "express";
import { createProduct, getAllProducts, getBestSellingProducts, getProductById, getProductsByFilter, removeProduct, updateProduct } from "../controllers/product.controller.js";
import upload from "../middlewares/multer.middleware.js";
import { authenticate, authorize } from "../middlewares/auth.middleware.js";

const router = Router();

router.post("/create-product", authenticate, authorize("admin"), upload.single("file"), createProduct);
router.get('/get-products', getAllProducts) 
router.get("/filter", getProductsByFilter) 
router.get("/admin/get-all-products", authenticate, authorize("admin"), getProductsByFilter)
router.get("/best-sellers", getBestSellingProducts) 
router.get("/:id", getProductById);
router.delete("/remove-product/:id", authenticate, authorize("admin"), removeProduct)
router.patch("/update-product/:id", authenticate, authorize("admin"), upload.single("file"), updateProduct)

export default router;

import { Router } from "express";
import { authenticate } from "../middlewares/auth.middleware.js";
import {
  addItemToCart,
  clearCart,
  createCart,
  getCart,
  removeCartItem,
  updateCartItem,
} from "../controllers/cart.controller.js";

const router = Router();

router.use(authenticate);

router.post("/create-cart",  authenticate, createCart);
router.get("/get-cart", authenticate, getCart);
router.post("/add-item", authenticate, addItemToCart);
router.patch("/update-item", authenticate, updateCartItem);
router.delete("/remove-item", authenticate, removeCartItem);
router.delete("/clear-cart", authenticate, clearCart);

export default router;

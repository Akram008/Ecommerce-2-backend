import {Router} from 'express'
import { authenticate, authorize } from '../middlewares/auth.middleware.js'
import { buyNow, cancelOrder, confirmCodPayment, createOrder, deliverOrder, getAdminDashboardStats, getAllOrders, getMyOrders, getOrderById, shipOrder, updateOrderStatus } from '../controllers/order.controller.js'

const router = Router() 

router.post("/create-order", authenticate, createOrder)
router.post("/buy-now", authenticate, buyNow)
router.get('/get-my-orders', authenticate, getMyOrders) 

router.get("/get-all-order", authenticate, authorize("admin"), getAllOrders)
router.get("/admin-stats", authenticate, authorize("admin"), getAdminDashboardStats) 
router.patch("/:id/status", authenticate, authorize("admin"), updateOrderStatus) 
router.patch("/:id/ship", authenticate, authorize("admin"), shipOrder) 
router.patch("/:id/deliver", authenticate, authorize("admin"), deliverOrder) 
router.patch("/:id/confirm-cod-payment", authenticate, authorize("admin"), confirmCodPayment) 

router.patch("/:id/cancel-order", authenticate, cancelOrder) 
router.get("/:id", authenticate, getOrderById) 

export default router
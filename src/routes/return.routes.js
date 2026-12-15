import {Router} from "express" 
import { getAllReturns, getMyReturns, returnOrder, updateReturnStatus } from "../controllers/return.contoller.js"
import { authenticate, authorize } from "../middlewares/auth.middleware.js";

const router = Router() 

router.post("/", authenticate, returnOrder)
router.get("/my-returns", authenticate, getMyReturns) 
router.get('/get-all-returns', authenticate, authorize("admin"), getAllReturns)
router.patch("/:id/status", authenticate, authorize("admin"), updateReturnStatus) 

export default router 
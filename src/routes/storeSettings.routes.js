import {Router} from "express";

import {getCheckoutSettings, getStoreSettings, updateStoreSettings } from "../controllers/storeSettings.contoller.js";

import {authenticate} from "../middlewares/auth.middleware.js";
import {authorize} from "../middlewares/auth.middleware.js";

const router = Router();

router.get("/", authenticate, authorize("admin"), getStoreSettings);
router.patch("/update-store", authenticate, authorize("admin"), updateStoreSettings );
router.get("/checkout", getCheckoutSettings) 

export default router;

import { Router } from "express";
import {
  getCompanies,
  getCompany,
  patchCompany,
  postCompany,
} from "../../controllers/company.controller.ts";
import { authentication } from "../../middlewares/auth.middleware.ts";

const router = Router();

router.get("/", getCompanies);
router.get("/:id", getCompany);
router.post("/", authentication, postCompany);
router.patch("/:id", authentication , patchCompany);

export default router;
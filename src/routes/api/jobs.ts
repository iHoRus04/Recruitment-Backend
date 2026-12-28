import { Router } from "express";
import {
  getJobById,
  getJobs,
  patchJob,
  postJob,
  removeJob,
} from "../../controllers/job.controller.js";
import { authentication } from "../../middlewares/auth.middleware.ts";

const router = Router();
router.get("/", getJobs);
router.get("/:id", getJobById);
router.post("/", authentication ,postJob);
router.patch("/:id", authentication , patchJob);
router.delete("/:id", authentication , removeJob);


export default router;

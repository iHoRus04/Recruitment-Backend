import { Router } from "express";
import {
  deleteCv,
  downloadCvResume,
  findCv,
  getCV,
  markCv,
  postCv,
} from "../../controllers/cv.controller.ts";
import { authentication } from "../../middlewares/auth.middleware.ts";
import { uploadCvPdf } from "../../middlewares/cvUpload.middleware.ts";

const router = Router();

router.get("/", authentication, getCV);
router.get("/:id", authentication, findCv);
router.post("/", uploadCvPdf.single("resumeFile"), postCv); // ứng viên nộp CV không cần đăng nhập
router.get("/:id/resume", authentication, downloadCvResume);
router.patch("/:id", authentication, markCv);
router.delete("/:id", authentication, deleteCv);
export default router;

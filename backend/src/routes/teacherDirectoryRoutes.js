import express from "express";
import { listPublicTeachers } from "../controllers/teacherDirectoryController.js";

const router = express.Router();
router.get("/directory", listPublicTeachers);

export default router;

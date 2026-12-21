import mongoose from "mongoose";
import { userSchema } from "./User.js";

const Student = mongoose.model("Student", userSchema.clone().add({
  phone: { type: String, trim: true, default: "", maxlength: 25 },
  city: { type: String, trim: true, default: "", maxlength: 80 },
  about: { type: String, trim: true, default: "", maxlength: 500 },
  educationLevel: { type: String, trim: true, default: "", maxlength: 30 },
  classNumber: { type: String, trim: true, default: "", maxlength: 20 },
  intermediateYear: { type: String, trim: true, default: "", maxlength: 20 },
  stream: { type: String, trim: true, default: "", maxlength: 50 },
  degreeLevel: { type: String, trim: true, default: "", maxlength: 50 },
  programChoice: { type: String, trim: true, default: "", maxlength: 100 },
  program: { type: String, trim: true, default: "", maxlength: 100 },
  profileCompleted: { type: Boolean, default: false },
  interests: { type: [String], default: [], trim: true },
  learningGoals: { type: [String], default: [], trim: true },
}), "students");
export default Student;

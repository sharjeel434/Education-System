
import mongoose from "mongoose";
import { userSchema } from "./User.js";
import Student from "./Student.js";
import Teacher from "./Teacher.js";
import { configuredAdminEmail } from "../config/security.js";

const Admin = mongoose.model(
  "Admin",
  userSchema.clone(),
  "admins"
);

export async function ensureConfiguredAdminAccount() {
  const email = configuredAdminEmail();
  const password = String(process.env.ADMIN_PASSWORD || "");
  if (!email) throw new Error("A valid ADMIN_EMAIL is required to provision the Admin account.");
  if (password.length < 8 || Buffer.byteLength(password, "utf8") > 72) {
    throw new Error("ADMIN_PASSWORD must be at least 8 characters and no more than 72 UTF-8 bytes.");
  }

  const [existingAdmin, existingStudent, existingTeacher] = await Promise.all([
    Admin.findOne({ email }).select("+password +sessionVersion"),
    Student.findOne({ email }).select("+sessionVersion"),
    Teacher.findOne({ email }).select("+sessionVersion"),
  ]);
  const legacyAccount = existingStudent || existingTeacher;
  const admin = existingAdmin || new Admin({
    fullName: legacyAccount?.fullName || "EduConnect Admin",
    email,
    password,
    role: "admin",
    isActive: true,
    isVerified: true,
    teacherStatus: "not_applicable",
    avatar: legacyAccount?.avatar || "",
  });

  let revokeSessions = !admin.isActive || admin.role !== "admin";
  if (existingAdmin && !(await admin.comparePassword(password))) {
    admin.password = password;
    revokeSessions = true;
  }
  admin.role = "admin";
  admin.isActive = true;
  admin.isVerified = true;
  admin.teacherStatus = "not_applicable";
  if (revokeSessions) admin.sessionVersion = (admin.sessionVersion || 0) + 1;
  await admin.save();

  for (const account of [existingStudent, existingTeacher]) {
    if (!account || account.isActive === false) continue;
    account.isActive = false;
    account.sessionVersion = (account.sessionVersion || 0) + 1;
    await account.save();
  }

  return admin;
}

export default Admin;

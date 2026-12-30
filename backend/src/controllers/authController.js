
import { z } from "zod";
import bcrypt from "bcryptjs";

// Import MongoDB account models
import Student from "../models/Student.js";
import Teacher from "../models/Teacher.js";
import Admin from "../models/Admin.js";

// Import authentication utilities
import generateToken from "../utils/generateToken.js";
import {
  setSessionCookie,
  clearSessionCookie
} from "../utils/sessionCookie.js";

// Import verification and password policy utilities
import { getAccountVerification } from "../services/verificationRecords.js";
import { passwordInput } from "../utils/passwordPolicy.js";
import { configuredAdminEmail, isConfiguredAdmin } from "../config/security.js";

// Account models used for registration and login
const accountModels = [Student, Teacher, Admin];

// Use a dummy password hash when the email does not exist.
// This helps reduce timing differences during login.
const dummyLoginHash = bcrypt.hashSync(
  "EduConnect-invalid-account-timing",
  12
);

// Return a generic error for invalid login credentials
const invalidLogin = (res) => {
  return res.status(401).json({
    success: false,
    message: "Invalid email or password"
  });
};

// Validate Student and Teacher registration data
const registerSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  email: z.email(),
  password: passwordInput(8),
  role: z.enum(["student", "teacher"])
}).strict();

// Validate login data
const loginSchema = z.object({
  email: z.email(),
  password: passwordInput(1)
}).strict();

// Find an account using its email address
const findAccount = async (email) => {
  if (email === configuredAdminEmail()) {
    return Admin.findOne({ email }).select("+password +sessionVersion");
  }

  for (const Model of accountModels) {
    const user = await Model.findOne({ email })
      .select("+password +sessionVersion");

    if (user) {
      return user;
    }
  }

  return null;
};

// Return only safe profile information.
// Never include passwords or CNIC documents.
const publicUser = async (user) => {
  const data = {
    id: user._id,
    fullName: user.fullName,
    email: user.email,
    role: user.role,
    avatar: user.avatar,
    isVerified: user.isVerified,
    teacherStatus: user.teacherStatus
  };

  // Add CNIC verification status for Students and Teachers
  if (["teacher", "student"].includes(user.role)) {
    const record = await getAccountVerification(user);
    const cnicStatus = record?.status || "not_submitted";

    data.cnicVerification = {
      status: cnicStatus,
      submittedAt: record?.submittedAt || null,
      reviewedAt: record?.reviewedAt || null,
      rejectionReason:
        cnicStatus === "rejected"
          ? record?.rejectionReason || ""
          : ""
    };

    data.isIdentityVerified = cnicStatus === "verified";
    data.isVerified = data.isIdentityVerified;

    if (user.role === "teacher") {
      data.canUploadContent = true;

      data.qualification = user.qualification || "";
      data.experience = user.experience || "";
      data.aboutMe = user.aboutMe || "";
      data.headline = user.headline || "";
      data.expertise = user.expertise || "";
      data.availability = user.availability || "";
      data.teachingProgram = user.teachingProgram || "";
      data.teachingSubjects = user.teachingSubjects || [];
      data.teachingLevel = user.teachingLevel || "";
      data.schoolClasses = user.schoolClasses || [];
      data.collegeYears = user.collegeYears || [];
      data.collegeGroups = user.collegeGroups || [];
      data.universityDegreeLevels = user.universityDegreeLevels || [];
      data.universityPrograms = user.universityPrograms || [];
      data.onlineCourseInterests = user.onlineCourseInterests || [];
      data.profileUpdatedOnce = user.profileUpdatedOnce === true;
    } else {
      data.phone = user.phone || "";
      data.city = user.city || "";
      data.about = user.about || "";
      data.educationLevel = user.educationLevel || "";
      data.classNumber = user.classNumber || "";
      data.intermediateYear = user.intermediateYear || "";
      data.stream = user.stream || "";
      data.degreeLevel = user.degreeLevel || "";
      data.programChoice = user.programChoice || "";
      data.program = user.program || "";
      data.profileCompleted = user.profileCompleted === true;
    }
  }

  return data;
};

// =====================================================
// REGISTER CONTROLLER
// =====================================================

// Register a new Student or Teacher account
export const register = async (req, res) => {

  try {

    // STEP 1: Validate the incoming request body
    const result = registerSchema.safeParse(req.body);

    if (!result.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid registration details"
      });
    }

    // STEP 2: Extract validated registration data
    const { fullName, password, role } = result.data;
    const email = result.data.email.trim().toLowerCase();

    if (email === configuredAdminEmail()) {
      return res.status(409).json({
        success: false,
        message: "This email is reserved for the Admin account."
      });
    }

    // STEP 3: Check whether the email is already registered
    const existingUser = await findAccount(email);

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "This email is already registered. Please log in."
      });
    }

    // STEP 4: Choose the correct MongoDB model
    const Model = role === "teacher" ? Teacher : Student;

    // STEP 5: Create the account in MongoDB
    const user = await Model.create({
      fullName,
      email,
      password,
      role,
      profileSetupShown: false,
      teacherStatus:
        role === "teacher" ? "pending" : "not_applicable"
    });

    // STEP 6: Return the registration response
    return res.status(201).json({
      success: true,
      message: "Registration successful",
      user: await publicUser(user)
    });

  } catch (error) {

    // Log the error without exposing sensitive user data
    console.error("REGISTER ERROR:", error);

    // Handle duplicate email errors from MongoDB
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Email already registered"
      });
    }

    // Handle unexpected server errors
    return res.status(500).json({
      success: false,
      message: "Registration failed"
    });
  }
};

// =====================================================
// LOGIN CONTROLLER
// =====================================================

// Login a Student, Teacher, or Admin
export const login = async (req, res) => {

  try {

    // STEP 1: Validate incoming login credentials
    const result = loginSchema.safeParse(req.body);

    if (!result.success) {
      return invalidLogin(res);
    }

    // STEP 2: Normalize the email address
    const email = result.data.email.trim().toLowerCase();

    // STEP 3: Find the account in MongoDB
    const user = await findAccount(email);

    if (!user) {
      // Compare with a dummy hash for an unknown email
      await bcrypt.compare(
        result.data.password,
        dummyLoginHash
      );

      return invalidLogin(res);
    }

    // STEP 4: Verify the account password
    const correctPassword = await user.comparePassword(
      result.data.password
    );

    if (!correctPassword || (user.role === "admin" && !isConfiguredAdmin(user.email))) {
      return invalidLogin(res);
    }

    // STEP 5: Check whether the account is active
    if (!user.isActive) {
      return res.status(403).json({
        success: false,
        message: "Account is disabled"
      });
    }

    // STEP 6: Select the correct account model
    const Model =
      user.role === "student"
        ? Student
        : user.role === "teacher"
          ? Teacher
          : Admin;

    // STEP 7: Track the first profile visit only once
    const firstProfileVisit =
      ["student", "teacher"].includes(user.role) &&
      user.profileSetupShown === false &&
      Boolean(
        await Model.findOneAndUpdate(
          {
            _id: user._id,
            profileSetupShown: false
          },
          {
            $set: { profileSetupShown: true }
          }
        )
      );

    // STEP 8: Update the last login date
    user.lastLogin = new Date();
    await user.save();

    // STEP 9: Create the authentication session cookie
    setSessionCookie(res, generateToken(user));

    // STEP 10: Return the login response
    return res.status(200).json({
      success: true,
      message: "Login successful",
      firstProfileVisit,
      user: await publicUser(user)
    });

  } catch (error) {

    // Log unexpected login errors
    console.error("LOGIN ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Login failed"
    });
  }
};

// =====================================================
// GET CURRENT USER CONTROLLER
// =====================================================

// Return the currently authenticated user's profile
export const getMe = async (req, res) => {
  try {

    // STEP 1: Retrieve the user from authentication middleware
    const user = req.user;

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Authentication required"
      });
    }

    // STEP 2: Prepare safe profile information
    const userData = await publicUser(user);

    // STEP 3: Return the user's profile
    return res.status(200).json({
      success: true,
      user: userData
    });

  } catch (error) {

    // Log unexpected profile errors
    console.error("GET ME ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to load user profile"
    });
  }
};

// =====================================================
// STUDENT PROFILE VERIFICATION CONTROLLER
// =====================================================

// Check a Student's public identity verification status
export const getStudentProfileVerification = async (req, res) => {
  try {

    // STEP 1: Read the email from URL parameters
    const email = String(req.params.email || "")
      .trim()
      .toLowerCase();

    // STEP 2: Validate the email address
    if (!z.email().safeParse(email).success) {
      return res.status(400).json({
        success: false,
        message: "Invalid student email."
      });
    }

    // STEP 3: Find the active Student account
    const student = await Student.findOne({
      email,
      isActive: true
    }).select("_id role");

    if (!student) {
      return res.status(404).json({
        success: false,
        message: "Student profile not found."
      });
    }

    // STEP 4: Retrieve the verification record
    const record = await getAccountVerification(student);

    // STEP 5: Return only the verification result
    return res.status(200).json({
      success: true,
      profile: {
        isIdentityVerified: record?.status === "verified"
      }
    });

  } catch (error) {

    // Log unexpected verification errors
    console.error("STUDENT VERIFICATION ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to check student verification"
    });
  }
};

// =====================================================
// LOGOUT CONTROLLER
// =====================================================

// Logout the authenticated user and revoke existing sessions
export const logout = async (req, res) => {
  try {

    // STEP 1: Retrieve the authenticated user
    const user = req.user;

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Authentication required"
      });
    }

    // STEP 2: Increment the session version in MongoDB
    // This invalidates previously issued sessions
    await user.constructor.updateOne(
      { _id: user._id },
      { $inc: { sessionVersion: 1 } }
    );

    // STEP 3: Clear the session cookie
    clearSessionCookie(res);

    // STEP 4: Return the logout response
    return res.status(200).json({
      success: true,
      message: "Logged out"
    });

  } catch (error) {

    // Log unexpected logout errors
    console.error("LOGOUT ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Logout failed"
    });
  }
};

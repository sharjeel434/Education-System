
import { z } from "zod";

// Validate multiple selection fields
const selectionList = z.array(
  z.string().trim().min(1).max(150)
).max(100);

const optionalText = (max) => z.string().trim().max(max).optional();

// Student profile validation
const studentProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(100).optional(),
  phone: optionalText(25),
  city: optionalText(80),
  about: optionalText(500),
  avatar: optionalText(1_500_000).nullable().optional(),
  educationLevel: optionalText(30),
  classNumber: optionalText(20),
  intermediateYear: optionalText(20),
  stream: optionalText(50),
  degreeLevel: optionalText(50),
  programChoice: optionalText(100),
  program: optionalText(100),
  profileCompleted: z.boolean().optional()
}).strict().refine(
  (data) => Object.keys(data).length > 0,
  { message: "At least one profile field is required." }
);

// Teacher profile validation
const teacherProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(100).optional(),
  avatar: optionalText(600_000).nullable().optional(),
  qualification: z.string().trim().max(200).optional(),
  experience: z.string().trim().max(200).optional(),
  aboutMe: z.string().trim().max(2000).optional(),
  headline: optionalText(200),
  expertise: optionalText(500),
  teachingSubjects: selectionList.optional(),
  availability: z.enum(["", "Available", "Busy", "Unavailable"]).optional(),
  teachingProgram: optionalText(100),

  teachingLevel: z.enum([
    "",
    "school",
    "college",
    "university",
    "online"
  ]).optional(),

  schoolClasses: selectionList.optional(),
  collegeYears: selectionList.optional(),
  collegeGroups: selectionList.optional(),
  universityDegreeLevels: selectionList.optional(),
  universityPrograms: selectionList.optional(),
  onlineCourseInterests: selectionList.optional()
}).strict().refine(
  (data) => Object.keys(data).length > 0,
  { message: "At least one profile field is required." }
);

// Update authenticated Student or Teacher profile
export async function updateMyProfile(req, res) {
  try {
    // Check authenticated user
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Authentication required."
      });
    }

    // Only Students and Teachers can update profiles
    if (!["student", "teacher"].includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: "Profile update is not allowed."
      });
    }

    // Select validation schema based on role
    const schema = req.user.role === "teacher"
      ? teacherProfileSchema
      : studentProfileSchema;

    const parsed = schema.safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid profile details."
      });
    }

    // Prepare validated fields
    const updateData = Object.fromEntries(
      Object.entries(parsed.data).filter(([, value]) =>
        value === null ||
        typeof value === "boolean" ||
        (typeof value === "string" && value.length > 0) ||
        (Array.isArray(value) && value.length > 0)
      )
    );

    if (Object.keys(updateData).length === 0) {
      return res.status(400).json({
        success: false,
        message: "At least one non-empty profile field is required."
      });
    }

    // Mark Teacher profile as updated
    if (req.user.role === "teacher") {
      updateData.profileUpdatedOnce = true;
    }

    // Update only the authenticated user's document
    const updated = await req.user.constructor.findOneAndUpdate(
      {
        _id: req.user._id,
        isActive: true
      },
      {
        $set: updateData
      },
      {
        returnDocument: "after",
        runValidators: true
      }
    ).select(
      "_id fullName email role avatar phone city about educationLevel " +
      "classNumber intermediateYear stream degreeLevel programChoice program profileCompleted " +
      "qualification experience aboutMe headline expertise teachingSubjects availability teachingProgram " +
      "teachingLevel schoolClasses collegeYears collegeGroups " +
      "universityDegreeLevels universityPrograms onlineCourseInterests profileUpdatedOnce"
    );

    if (!updated) {
      return res.status(401).json({
        success: false,
        message: "Session expired."
      });
    }

    // Return the updated profile
    return res.status(200).json({
      success: true,
      message: "Profile updated successfully.",
      user: {
        id: updated._id,
        fullName: updated.fullName,
        email: updated.email,
        role: updated.role,
        avatar: updated.avatar,

        ...(updated.role === "teacher" ? {
          qualification: updated.qualification,
          experience: updated.experience,
          aboutMe: updated.aboutMe,
          headline: updated.headline,
          expertise: updated.expertise,
          teachingSubjects: updated.teachingSubjects,
          availability: updated.availability,
          teachingProgram: updated.teachingProgram,
          teachingLevel: updated.teachingLevel,
          schoolClasses: updated.schoolClasses,
          collegeYears: updated.collegeYears,
          collegeGroups: updated.collegeGroups,
          universityDegreeLevels: updated.universityDegreeLevels,
          universityPrograms: updated.universityPrograms,
          onlineCourseInterests: updated.onlineCourseInterests,
          profileUpdatedOnce: updated.profileUpdatedOnce
        } : {
          phone: updated.phone,
          city: updated.city,
          about: updated.about,
          educationLevel: updated.educationLevel,
          classNumber: updated.classNumber,
          intermediateYear: updated.intermediateYear,
          stream: updated.stream,
          degreeLevel: updated.degreeLevel,
          programChoice: updated.programChoice,
          program: updated.program,
          profileCompleted: updated.profileCompleted
        })
      }
    });

  } catch (error) {
    // Log backend errors
    console.error("UPDATE PROFILE ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update profile."
    });
  }
}

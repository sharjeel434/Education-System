
import { z } from "zod";

// Student profile validation
const updateMyProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(100)
}).strict();

// Validate multiple selection fields
const selectionList = z.array(
  z.string().trim().min(1).max(150)
).max(100);

// Teacher profile validation
const teacherProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(100).optional(),
  qualification: z.string().trim().max(200).optional(),
  experience: z.string().trim().max(200).optional(),
  aboutMe: z.string().trim().max(2000).optional(),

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
      : updateMyProfileSchema;

    const parsed = schema.safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid profile details."
      });
    }

    // Prepare validated fields
    const updateData = { ...parsed.data };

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
      "_id fullName email role avatar " +
      "qualification experience aboutMe teachingLevel " +
      "schoolClasses collegeYears collegeGroups " +
      "universityDegreeLevels universityPrograms " +
      "onlineCourseInterests profileUpdatedOnce"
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
          teachingLevel: updated.teachingLevel,
          schoolClasses: updated.schoolClasses,
          collegeYears: updated.collegeYears,
          collegeGroups: updated.collegeGroups,
          universityDegreeLevels: updated.universityDegreeLevels,
          universityPrograms: updated.universityPrograms,
          onlineCourseInterests: updated.onlineCourseInterests,
          profileUpdatedOnce: updated.profileUpdatedOnce
        } : {})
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

import Teacher from "../models/Teacher.js";

export async function listPublicTeachers(_req, res, next) {
  try {
    const teachers = await Teacher.find({
      teacherStatus: "approved",
      isActive: true
    })
      .select(
        "fullName email avatar qualification experience aboutMe headline expertise " +
        "teachingSubjects availability teachingProgram teachingLevel schoolClasses " +
        "collegeYears collegeGroups universityDegreeLevels universityPrograms " +
        "onlineCourseInterests"
      )
      .sort({ fullName: 1 })
      .lean();

    return res.status(200).json({ success: true, teachers });
  } catch (error) {
    return next(error);
  }
}

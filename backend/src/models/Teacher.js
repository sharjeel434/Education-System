
import mongoose from "mongoose";
import { userSchema } from "./User.js";

// Clone the common User schema for Teacher accounts
const teacherSchema = userSchema.clone();

// Teacher's educational qualification
teacherSchema.add({
  qualification: {
    type: String,
    trim: true,
    default: "",
    maxlength: 200
  },

  // Teacher's teaching experience
  experience: {
    type: String,
    trim: true,
    default: "",
    maxlength: 200
  },

  // Teacher's introduction or biography
  aboutMe: {
    type: String,
    trim: true,
    default: "",
    maxlength: 2000
  },
  headline: {
    type: String,
    trim: true,
    default: "",
    maxlength: 200
  },
  expertise: {
    type: String,
    trim: true,
    default: "",
    maxlength: 500
  },
  teachingSubjects: {
    type: [String],
    default: []
  },
  availability: {
    type: String,
    enum: ["", "Available", "Busy", "Unavailable"],
    default: ""
  },
  teachingProgram: {
    type: String,
    trim: true,
    default: "",
    maxlength: 100
  },

  // Only one primary teaching level can be selected
  teachingLevel: {
    type: String,
    enum: ["", "school", "college", "university", "online"],
    default: ""
  },

  // Multiple school classes can be selected
  schoolClasses: {
    type: [String],
    default: []
  },

  // Multiple college years can be selected
  collegeYears: {
    type: [String],
    default: []
  },

  // Multiple college groups can be selected
  collegeGroups: {
    type: [String],
    default: []
  },

  // Multiple university degree levels can be selected
  universityDegreeLevels: {
    type: [String],
    default: []
  },

  // Multiple university programs can be selected
  universityPrograms: {
    type: [String],
    default: []
  },

  // Multiple online course interest areas can be selected
  onlineCourseInterests: {
    type: [String],
    default: []
  },

  // Track whether the Teacher has saved their profile at least once
  profileUpdatedOnce: {
    type: Boolean,
    default: false
  }
});

// Index used when fetching teacher applications
teacherSchema.index({
  teacherStatus: 1,
  createdAt: -1
});

// Store Teacher accounts in the teachers collection
const Teacher = mongoose.model(
  "Teacher",
  teacherSchema,
  "teachers"
);

export default Teacher;

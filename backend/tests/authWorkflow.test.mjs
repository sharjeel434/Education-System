import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import { randomUUID } from "node:crypto";
import Student from "../src/models/Student.js";
import Teacher from "../src/models/Teacher.js";
import Admin, { ensureConfiguredAdminAccount } from "../src/models/Admin.js";

test("Authentication signup and session security", { timeout: 60000 }, async (t) => {
  const database = `educonnect_auth_test_${randomUUID().replaceAll("-", "")}`;
  const previous = {
    NODE_ENV: process.env.NODE_ENV,
    JWT_SECRET: process.env.JWT_SECRET,
    JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN,
    CLIENT_ORIGIN: process.env.CLIENT_ORIGIN,
    ADMIN_EMAIL: process.env.ADMIN_EMAIL,
    ADMIN_PASSWORD: process.env.ADMIN_PASSWORD,
  };
  process.env.NODE_ENV = "test";
  process.env.JWT_SECRET = "authentication-integration-test-secret-32-characters";
  process.env.JWT_EXPIRES_IN = "12h";
  process.env.CLIENT_ORIGIN = "http://localhost:5173";
  process.env.ADMIN_EMAIL = "admin.auth@example.test";
  process.env.ADMIN_PASSWORD = "Secure-password-123";

  await mongoose.connect("mongodb://127.0.0.1:27017", { dbName: database, serverSelectionTimeoutMS: 5000 });
  await Promise.all([Student, Teacher, Admin].map((Model) => Model.init()));
  const { default: app } = await import("../src/app.js");
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.on("listening", resolve));
  const apiBase = `http://127.0.0.1:${server.address().port}/api`;
  const base = `${apiBase}/auth`;

  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    assert.equal(mongoose.connection.name, database);
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  async function request(path, { method = "GET", body, cookie } = {}) {
    const response = await fetch(base + path, {
      method,
      headers: {
        Origin: "http://localhost:5173",
        "X-Requested-With": "XMLHttpRequest",
        ...(body ? { "Content-Type": "application/json" } : {}),
        ...(cookie ? { Cookie: cookie } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    return {
      code: response.status,
      data: await response.json().catch(() => ({})),
      setCookie: response.headers.get("set-cookie") || "",
    };
  }

  const password = "Secure-password-123";
  const adminInput = { fullName: "Auth Admin", email: process.env.ADMIN_EMAIL, password };
  const otherAdminInput = { fullName: "Other Admin", email: "other.admin.auth@example.test", password };
  const studentInput = { fullName: "Auth Student", email: "Student.Auth@example.test", password, role: "student" };
  const teacherInput = { fullName: "Auth Teacher", email: "teacher.auth@example.test", password, role: "teacher" };
  let studentCookie;
  let teacherCookie;

  await t.test("Student and Teacher signup normalize email and reject duplicates", async () => {
    assert.equal((await request("/register", { method: "POST", body: studentInput })).code, 201);
    assert.equal((await request("/register", { method: "POST", body: teacherInput })).code, 201);
    const duplicate = await request("/register", {
      method: "POST",
      body: { ...teacherInput, email: "student.auth@example.test" },
    });
    assert.equal(duplicate.code, 409);
    const adminSignup = await request("/register", {
      method: "POST",
      body: { ...adminInput, role: "admin" },
    });
    assert.equal(adminSignup.code, 400);
    const reservedEmailSignup = await request("/register", {
      method: "POST",
      body: { ...adminInput, role: "student" },
    });
    assert.equal(reservedEmailSignup.code, 409);
    assert.equal(await Student.countDocuments({ email: "student.auth@example.test" }), 1);
    assert.equal(await Teacher.countDocuments({ email: "student.auth@example.test" }), 0);
    assert.equal(await Admin.countDocuments({ email: adminInput.email }), 0);
  });

  await t.test("Only the configured Admin can sign in or use an existing session", async () => {
    const legacyUser = await Student.create({
      fullName: "Legacy Admin",
      email: adminInput.email,
      password: "Legacy-password-123",
      role: "student",
    });
    await Admin.create({
      ...adminInput,
      password: "Previous-admin-password-123",
      role: "student",
      isActive: false,
      isVerified: false,
    });
    await ensureConfiguredAdminAccount();
    const configuredAdmin = await Admin.findOne({ email: adminInput.email })
      .select("+password +sessionVersion");
    assert.ok(configuredAdmin);
    assert.equal(configuredAdmin.role, "admin");
    assert.equal(configuredAdmin.isActive, true);
    assert.equal(configuredAdmin.isVerified, true);
    assert.equal(await configuredAdmin.comparePassword(password), true);
    assert.equal((await Student.findById(legacyUser._id)).isActive, false);

    const passwordHash = configuredAdmin.password;
    const sessionVersion = configuredAdmin.sessionVersion;
    await ensureConfiguredAdminAccount();
    const provisionedAgain = await Admin.findOne({ email: adminInput.email })
      .select("+password +sessionVersion");
    assert.equal(provisionedAgain.password, passwordHash);
    assert.equal(provisionedAgain.sessionVersion, sessionVersion);

    await Admin.create({ ...otherAdminInput, role: "admin" });

    const adminLogin = await request("/login", {
      method: "POST",
      body: { email: adminInput.email, password },
    });
    assert.equal(adminLogin.code, 200);
    assert.equal(adminLogin.data.user.role, "admin");

    const wrongPassword = await request("/login", {
      method: "POST",
      body: { email: adminInput.email, password: "Wrong-password-123" },
    });
    assert.equal(wrongPassword.code, 401);

    const blockedLogin = await request("/login", {
      method: "POST",
      body: { email: otherAdminInput.email, password },
    });
    assert.equal(blockedLogin.code, 401);

    const otherAdmin = await Admin.findOne({ email: otherAdminInput.email }).select("+sessionVersion");
    const token = jwt.sign(
      { userId: String(otherAdmin._id), role: "admin", sv: otherAdmin.sessionVersion },
      process.env.JWT_SECRET,
      { algorithm: "HS256", expiresIn: "12h" },
    );
    assert.equal((await request("/me", { cookie: `edc_session=${token}` })).code, 401);
  });

  await t.test("Login issues an HttpOnly fixed-lifetime session", async () => {
    const studentLogin = await request("/login", { method: "POST", body: { email: studentInput.email, password } });
    assert.equal(studentLogin.code, 200);
    assert.match(studentLogin.setCookie, /edc_session=/);
    assert.match(studentLogin.setCookie, /HttpOnly/i);
    assert.match(studentLogin.setCookie, /SameSite=Lax/i);
    assert.match(studentLogin.setCookie, /Path=\/api/i);
    studentCookie = studentLogin.setCookie.split(";", 1)[0];

    const teacherLogin = await request("/login", { method: "POST", body: { email: teacherInput.email, password } });
    assert.equal(teacherLogin.code, 200);
    teacherCookie = teacherLogin.setCookie.split(";", 1)[0];
    const me = await request("/me", { cookie: studentCookie });
    assert.equal(me.code, 200);
    assert.equal(me.setCookie, "", "Protected requests must not silently renew unsupported sessions");
  });

  await t.test("Student profile updates persist in MongoDB without empty overwrites", async () => {
    const update = await request("/me/profile", {
      method: "PATCH",
      cookie: studentCookie,
      body: {
        fullName: "Mongo Student",
        phone: "555-0101",
        city: "Lahore",
        about: "Student biography",
        educationLevel: "university",
        degreeLevel: "bs",
        programChoice: "Computer Science",
        program: "Computer Science",
        profileCompleted: true,
      },
    });
    assert.equal(update.code, 200);
    assert.equal(update.data.user.city, "Lahore");
    assert.equal(update.data.user.profileCompleted, true);

    const emptyUpdate = await request("/me/profile", {
      method: "PATCH",
      cookie: studentCookie,
      body: { fullName: "Mongo Student", city: "" },
    });
    assert.equal(emptyUpdate.code, 200);
    assert.equal(emptyUpdate.data.user.city, "Lahore");

    const me = await request("/me", { cookie: studentCookie });
    assert.equal(me.data.user.fullName, "Mongo Student");
    assert.equal(me.data.user.email, studentInput.email.toLowerCase());
    assert.equal(Object.hasOwn(me.data.user, "qualification"), false);
    assert.equal(me.data.user.program, "Computer Science");
    assert.equal(await Student.findOne({ email: studentInput.email }).then((user) => user.phone), "555-0101");
  });

  await t.test("Teacher profile updates persist and remain role-scoped", async () => {
    const update = await request("/me/profile", {
      method: "PATCH",
      cookie: teacherCookie,
      body: {
        fullName: "Mongo Teacher",
        avatar: null,
        headline: "Math educator",
        expertise: "Algebra, Calculus",
        qualification: "MSc Mathematics",
        experience: "8 years",
        aboutMe: "Teacher biography",
        availability: "Available",
        teachingProgram: "Calculus",
        teachingSubjects: ["Algebra", "Calculus"],
        teachingLevel: "university",
        universityDegreeLevels: ["bs"],
        universityPrograms: ["Mathematics"],
      },
    });
    assert.equal(update.code, 200);
    assert.equal(update.data.user.headline, "Math educator");
    assert.deepEqual(update.data.user.teachingSubjects, ["Algebra", "Calculus"]);
    assert.equal(update.data.user.profileUpdatedOnce, true);

    const me = await request("/me", { cookie: teacherCookie });
    assert.equal(me.data.user.email, teacherInput.email.toLowerCase());
    assert.equal(Object.hasOwn(me.data.user, "phone"), false);
    assert.equal(me.data.user.availability, "Available");
    assert.equal(await Teacher.findOne({ email: teacherInput.email }).then((user) => user.qualification), "MSc Mathematics");

    assert.equal((await request("/me/profile", {
      method: "PATCH",
      cookie: studentCookie,
      body: { headline: "Must not update student" },
    })).code, 400);
    assert.equal((await request("/me/profile", {
      method: "PATCH",
      cookie: teacherCookie,
      body: { city: "Must not update teacher" },
    })).code, 400);
    assert.equal((await request("/me/profile", {
      method: "PATCH",
      cookie: teacherCookie,
      body: { headline: "" },
    })).code, 400);
  });

  await t.test("Public teacher directory returns only approved active profiles", async () => {
    await Teacher.updateOne({ email: teacherInput.email }, { $set: { teacherStatus: "approved" } });
    const response = await fetch(`${apiBase}/teachers/directory`);
    const data = await response.json();
    assert.equal(response.status, 200);
    assert.equal(data.teachers.length, 1);
    assert.equal(data.teachers[0].email, teacherInput.email.toLowerCase());
    assert.equal(data.teachers[0].headline, "Math educator");
    assert.equal(Object.hasOwn(data.teachers[0], "password"), false);
  });

  await t.test("Invalid, tampered and expired tokens are rejected", async () => {
    assert.equal((await request("/me", { cookie: "edc_session=not-a-jwt" })).code, 401);
    const token = studentCookie.slice("edc_session=".length);
    const parts = token.split(".");
    parts[2] = `${parts[2][0] === "a" ? "b" : "a"}${parts[2].slice(1)}`;
    assert.equal((await request("/me", { cookie: `edc_session=${parts.join(".")}` })).code, 401);

    const student = await Student.findOne({ email: "student.auth@example.test" }).select("+sessionVersion");
    const expired = jwt.sign(
      { userId: String(student._id), role: student.role, sv: student.sessionVersion },
      process.env.JWT_SECRET,
      { algorithm: "HS256", expiresIn: -1 },
    );
    assert.equal((await request("/me", { cookie: `edc_session=${expired}` })).code, 401);
  });

  await t.test("Disabled accounts cannot log in or continue an existing session", async () => {
    await Teacher.updateOne({ email: teacherInput.email }, { $set: { isActive: false } });
    assert.equal((await request("/login", { method: "POST", body: { email: teacherInput.email, password } })).code, 403);
    assert.equal((await request("/me", { cookie: teacherCookie })).code, 401);
  });

  await t.test("Logout clears the cookie and revokes the issued session", async () => {
    const logout = await request("/logout", { method: "POST", cookie: studentCookie });
    assert.equal(logout.code, 200);
    assert.match(logout.setCookie, /edc_session=;/);
    assert.match(logout.setCookie, /HttpOnly/i);
    assert.equal((await request("/me", { cookie: studentCookie })).code, 401);
  });
});


  import dotenv from "dotenv";
import { fileURLToPath } from "node:url";

dotenv.config({
  path: fileURLToPath(new URL("../.env", import.meta.url)),
  override: true
});
  import mongoose from "mongoose";
  import readline from "node:readline/promises";
  import { stdin, stdout } from "node:process";
  import Admin from "../src/models/Admin.js";
  import Student from "../src/models/Student.js";
  import Teacher from "../src/models/Teacher.js";
  import { configuredAdminEmail } from "../src/config/security.js";

  const rl = readline.createInterface({
    input: stdin,
    output: stdout
  });

  function hiddenQuestion(prompt) {
    if (!stdin.isTTY || typeof stdin.setRawMode !== "function") {
      throw new Error("Run Admin setup in an interactive terminal so the password is not echoed.");
    }

    return new Promise((resolve, reject) => {
      let password = "";
      const previousRawMode = stdin.isRaw;
      const finish = (error) => {
        stdin.off("data", onData);
        stdin.setRawMode(previousRawMode);
        stdin.pause();
        stdout.write("\n");
        if (error) reject(error);
        else resolve(password);
      };
      const onData = (input) => {
        for (const character of input.toString("utf8")) {
          if (character === "\u0003") {
            finish(new Error("Admin setup cancelled."));
            return;
          }
          if (character === "\r" || character === "\n") {
            finish();
            return;
          }
          if (character === "\u007f" || character === "\b") {
            password = password.slice(0, -1);
          } else if (!/[\u0000-\u001f\u007f]/.test(character)) {
            password += character;
          }
        }
      };

      stdout.write(prompt);
      stdin.setRawMode(true);
      stdin.resume();
      stdin.on("data", onData);
    });
  }

  async function createAdmin() {
    const email = configuredAdminEmail();
    if (!email) {
      throw new Error("Set a valid ADMIN_EMAIL in backend/.env before setting up the Admin account.");
    }

    if (!process.env.MONGO_URI) {
      throw new Error("MONGO_URI is missing in .env");
    }

    await mongoose.connect(process.env.MONGO_URI);

    console.log("\nEduConnect AI - Admin Setup");
    console.log("----------------------------");

    const fullName = (await rl.question("Admin full name: ")).trim();
    rl.close();
    const password = await hiddenQuestion("Admin password (input hidden): ");

    if (fullName.length < 2) {
      throw new Error("Admin name must be at least 2 characters");
    }

    if (password.length < 12 || Buffer.byteLength(password, "utf8") > 72) {
      throw new Error("Admin password must contain at least 12 characters and no more than 72 UTF-8 bytes.");
    }

    const exists = await Promise.all([
      Student.exists({ email }),
      Teacher.exists({ email })
    ]);

    if (exists.some(Boolean)) {
      throw new Error("Email already registered");
    }

    let admin = await Admin.findOne({ email }).select("+sessionVersion");
    const wasExisting = Boolean(admin);
    if (admin) {
      admin.fullName = fullName;
      admin.password = password;
      admin.isActive = true;
      admin.sessionVersion = (admin.sessionVersion || 0) + 1;
      await admin.save();
    } else {
      admin = await Admin.create({
        fullName,
        email,
        password,
        role: "admin",
        isActive: true,
        isVerified: false,
        teacherStatus: "not_applicable"
      });
    }

    console.log(`\nAdmin account ${wasExisting ? "updated" : "created"} successfully!`);
    console.log("Email:", admin.email);
    console.log("Role:", admin.role);
    console.log("Collection: admins");
  }

  try {
    await createAdmin();
  } catch (error) {
    console.error("\nError:", error.message);
    process.exitCode = 1;
  } finally {
    rl.close();
    await mongoose.disconnect();
  }

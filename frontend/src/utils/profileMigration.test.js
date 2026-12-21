import { describe, expect, it } from "vitest";
import { profileFieldsMissingFromServer } from "./profileMigration";

describe("legacy profile import", () => {
  it("only imports populated legacy fields where MongoDB has no value", () => {
    expect(profileFieldsMissingFromServer(
      { fullName: "Mongo name", city: "", profileCompleted: false },
      { fullName: "Browser name", city: "Lahore", about: "", profileCompleted: true },
    )).toEqual({ city: "Lahore", profileCompleted: true });
  });
});

import { apiFetch } from "./api";

const isEmpty = (value) =>
  value === null ||
  value === undefined ||
  value === false ||
  (typeof value === "string" && value.trim() === "") ||
  (Array.isArray(value) && value.length === 0);

export function profileFieldsMissingFromServer(currentProfile, legacyProfile) {
  return Object.fromEntries(
    Object.entries(legacyProfile).filter(([field, value]) =>
      !isEmpty(value) && isEmpty(currentProfile[field])
    )
  );
}

export async function importProfileFields(currentProfile, legacyProfile) {
  const fields = profileFieldsMissingFromServer(currentProfile, legacyProfile);
  if (Object.keys(fields).length === 0) return null;

  const response = await apiFetch("/auth/me/profile", {
    method: "PATCH",
    body: JSON.stringify(fields),
  });
  const result = await response.json();
  if (!response.ok || !result.success || !result.user) {
    throw new Error(result.message || "Saved profile details could not be imported.");
  }
  return result.user;
}

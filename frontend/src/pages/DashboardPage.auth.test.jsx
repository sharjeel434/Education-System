import React from "react";
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import DashboardPage from "./DashboardPage";
import { apiFetch } from "../utils/api";

vi.mock("../utils/api", () => ({ apiFetch: vi.fn() }));
vi.mock("../utils/contentApi", () => ({
  clearContentSession: vi.fn(),
  refreshContent: vi.fn(() => Promise.resolve()),
}));
vi.mock("../utils/devAdminSession", () => ({
  clearDevelopmentAdminSession: vi.fn(),
  isDevelopmentAdminSession: vi.fn(() => false),
}));
vi.mock("../components/admin/adminData", () => ({
  appendAdminActivityRecord: vi.fn(),
}));
vi.mock("../components/admin/adminNavigation", () => ({
  ADMIN_PATH_REDIRECTS: {},
  ADMIN_ROUTES: [],
}));
vi.mock("../components/workspace/SidebarContext", () => ({
  WorkspaceSidebarProvider: ({ children }) => children,
}));
vi.mock("../components/student/StudentDashboardHeader", () => ({
  default: () => <div>Student dashboard header</div>,
}));
vi.mock("./dashboards/StudentDashboard", () => ({
  default: ({ account }) => <div data-testid="student-account">{account.fullName}</div>,
}));
vi.mock("./dashboards/TeacherDashboard", () => ({
  default: () => <div>Teacher dashboard</div>,
}));
vi.mock("../components/admin/AdminLayout", () => ({
  default: () => <div>Admin dashboard</div>,
}));

describe("DashboardPage authentication", () => {
  beforeEach(() => {
    sessionStorage.clear();
    globalThis.React = React;
    window.scrollTo = vi.fn();
    apiFetch.mockReset();
  });

  it("restores the authenticated dashboard from the cookie without session identity", async () => {
    apiFetch.mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        user: {
          id: "student-id",
          email: "student@example.test",
          role: "student",
          fullName: "Mongo Student",
        },
      }),
    });

    render(
      <MemoryRouter initialEntries={["/student/dashboard"]}>
        <DashboardPage />
      </MemoryRouter>,
    );

    expect(await screen.findByTestId("student-account")).toHaveTextContent("Mongo Student");
    expect(apiFetch).toHaveBeenCalledWith("/auth/me", expect.objectContaining({ signal: expect.any(AbortSignal) }));
  });
});

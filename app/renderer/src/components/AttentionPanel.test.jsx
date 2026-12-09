import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
// eslint-disable-next-line no-unused-vars
import AppShell from "./AppShell.jsx";
// eslint-disable-next-line no-unused-vars
import PageSection from "./PageSection.jsx";

describe("persistent farm attention panel", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      status: 200,
      ok: true,
      json: async () => ({ schema: "VALID" }),
    }));
    localStorage.removeItem("pomas:attention-collapsed");
    localStorage.removeItem("pomas:dismissed-attention:farm-419");
    window.location.hash = "#dashboard/overview";
  });

  it("keeps operational exceptions available while navigating between farm modules", () => {
    render(
      <AppShell
        farm={{ id: "farm-419", name: "Grantino Farms", location: "Port Harcourt", currency: "NGN", timezone: "Africa/Lagos" }}
        attention={[
          { type: "LOW_INVENTORY", severity: "WARNING", title: "Low vaccine stock", message: "Vaccine stock is below its alert level.", itemId: "vaccine-1", item: "Vaccine" },
          { type: "MISSING_DAILY_RECORD", severity: "CRITICAL", title: "Daily record missing", message: "An active batch has no daily record.", batchId: "batch-1", batchCode: "LAY-001", date: "2026-12-09" },
        ]}
      >
        <PageSection page="dashboard"><section>Farm dashboard content</section></PageSection>
        <PageSection page="flocks"><section>Flock records content</section></PageSection>
      </AppShell>
    );

    const panel = screen.getByRole("complementary", { name: "Farm attention panel" });
    expect(within(panel).getByText("Daily record missing")).toBeInTheDocument();
    expect(within(panel).getByText("Low vaccine stock")).toBeInTheDocument();
    expect(within(panel).getByRole("heading", { name: /Critical/ })).toBeInTheDocument();
    expect(within(panel).getByRole("heading", { name: /Warnings/ })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Flocks" }));
    expect(screen.getByText("Flock records content")).toBeInTheDocument();
    expect(screen.getByRole("complementary", { name: "Farm attention panel" })).toBeInTheDocument();
    expect(within(panel).getByText("Daily record missing")).toBeInTheDocument();
    expect(within(panel).getByText("Low vaccine stock")).toBeInTheDocument();
  });

  it("allows the persistent panel to collapse and expand without dismissing alerts", () => {
    render(
      <AppShell
        farm={{ id: "farm-419", name: "Grantino Farms", location: "", currency: "NGN", timezone: "Africa/Lagos" }}
        attention={[{ type: "LOW_INVENTORY", severity: "WARNING", title: "Low vaccine stock", message: "Vaccine stock is below its alert level.", itemId: "vaccine-1", item: "Vaccine" }]}
      >
        <PageSection page="dashboard"><section>Farm dashboard content</section></PageSection>
      </AppShell>
    );

    const panel = screen.getByRole("complementary", { name: "Farm attention panel" });
    fireEvent.click(within(panel).getByRole("button", { name: "Collapse attention panel" }));
    expect(panel).toHaveClass("collapsed");
    expect(within(panel).getByText("Low vaccine stock")).toBeInTheDocument();
    expect(within(panel).getByRole("button", { name: "Expand attention panel" })).toHaveAttribute("aria-expanded", "false");

    fireEvent.click(within(panel).getByRole("button", { name: "Expand attention panel" }));
    expect(panel).not.toHaveClass("collapsed");
    expect(within(panel).getByText("Low vaccine stock")).toBeInTheDocument();
  });
});

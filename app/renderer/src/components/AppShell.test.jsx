import { render, screen, fireEvent, within, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
// eslint-disable-next-line no-unused-vars
import AppShell from "./AppShell.jsx";
// eslint-disable-next-line no-unused-vars
import PageSection from "./PageSection.jsx";

describe("AppShell", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ status: 200, ok: true, json: async () => ({ schema: "VALID" }) }));
    localStorage.removeItem("pomas:theme");
    localStorage.removeItem("grantino:theme");
    localStorage.removeItem("pomas:sidebar-collapsed");
    localStorage.removeItem("pomas:attention-collapsed");
    localStorage.removeItem("pomas:dismissed-attention:farm-dismiss-test");
    window.location.hash = "";
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("renders all primary destinations", () => {
    render(
      <AppShell farm={{ name: "Grantino", location: "Port Harcourt", currency: "NGN", timezone: "Africa/Lagos" }}>
        <section id="dashboard">Dashboard</section>
      </AppShell>
    );

    const navigation = screen.getByRole("navigation", { name: "Main navigation" });
    expect(screen.queryByRole("navigation", { name: "Worker navigation" })).not.toBeInTheDocument();
    const expectedOrder = [
      "Dashboard", "Flocks", "Daily Work", "Feed & Stock", "Health",
      "Production", "Sales & Money", "Reports", "Import / Export", "Settings",
      "Alerts & Reporting", "My Reports", "Review Centre", "User Management",
    ];
    for (const label of expectedOrder) {
      expect(within(navigation).getByRole("button", { name: label })).toBeInTheDocument();
    }
    expect([...navigation.querySelectorAll(".nav-label")].map(node => node.textContent))
      .toEqual(expectedOrder);
  });


  it("restricts workers to My Reports and emergency reporting when a farm route is requested", async () => {
    window.location.hash = "#dashboard/overview";
    render(
      <AppShell userRole="WORKER" farm={{ name: "Grantino", location: "", currency: "NGN", timezone: "Africa/Lagos" }}>
        <PageSection page="my-reports"><section>Private submissions</section></PageSection>
        <PageSection page="incidents"><section>Emergency alerts</section></PageSection>
        <PageSection page="dashboard"><section>Farm dashboard</section></PageSection>
      </AppShell>
    );
    const navigation = screen.getByRole("navigation", { name: "Main navigation" });
    expect(within(navigation).getByRole("button", { name: "My Reports" })).toBeInTheDocument();
    expect(within(navigation).getByRole("button", { name: "Alerts & Reporting" })).toBeInTheDocument();
    expect(within(navigation).queryByRole("button", { name: "Dashboard" })).not.toBeInTheDocument();
    expect(within(navigation).queryByRole("button", { name: "Review Centre" })).not.toBeInTheDocument();
    expect(screen.getByText("Private submissions")).toBeInTheDocument();
    expect(screen.queryByText("Farm dashboard")).not.toBeInTheDocument();
    await waitFor(() => expect(window.location.hash).toBe("#my-reports/overview"));
    fireEvent.click(within(navigation).getByRole("button", { name: "Alerts & Reporting" }));
    await waitFor(() => expect(window.location.hash).toBe("#incidents/overview"));
    expect(screen.getByText("Emergency alerts")).toBeInTheDocument();
  });

  it("limits Farm Viewer navigation to read-only farm information", async () => {
    window.location.hash = "#settings/application";
    render(
      <AppShell userRole="VIEWER" farm={{ name: "Grantino", location: "", currency: "NGN", timezone: "Africa/Lagos" }}>
        <PageSection page="dashboard"><section>Viewer dashboard</section></PageSection>
        <PageSection page="reports"><section>Viewer reports</section></PageSection>
        <PageSection page="settings"><section>Private settings</section></PageSection>
      </AppShell>
    );
    const navigation = screen.getByRole("navigation", { name: "Main navigation" });
    for (const label of ["Dashboard", "Flocks", "Daily Work", "Feed & Stock", "Health", "Production", "Sales & Money", "Reports"]) {
      expect(within(navigation).getByRole("button", { name: label })).toBeInTheDocument();
    }
    for (const label of ["Settings", "Import / Export", "Review Centre", "User Management", "My Reports"]) {
      expect(within(navigation).queryByRole("button", { name: label })).not.toBeInTheDocument();
    }
    expect(screen.getByText("Viewer dashboard")).toBeInTheDocument();
    expect(screen.queryByText("Private settings")).not.toBeInTheDocument();
    await waitFor(() => expect(window.location.hash).toBe("#dashboard/overview"));
  });

  it("provides a compact phone navigation only to Worker browser sessions", () => {
    const onSignOut = vi.fn();
    render(
      <AppShell userRole="WORKER" onSignOut={onSignOut} farm={{ name: "Grantino", location: "", currency: "NGN", timezone: "Africa/Lagos" }}>
        <PageSection page="my-reports"><section>Worker reports</section></PageSection>
        <PageSection page="incidents"><section>Worker alerts</section></PageSection>
      </AppShell>
    );

    const mobileNavigation = screen.getByRole("navigation", { name: "Worker navigation" });
    expect(within(mobileNavigation).getByRole("button", { name: "My Reports" })).toBeInTheDocument();
    expect(within(mobileNavigation).getByRole("button", { name: "Alerts" })).toBeInTheDocument();
    expect(within(mobileNavigation).getByRole("button", { name: "Sign out" })).toBeInTheDocument();
    expect(within(mobileNavigation).queryByRole("button", { name: "Dashboard" })).not.toBeInTheDocument();

    fireEvent.click(within(mobileNavigation).getByRole("button", { name: "Alerts" }));
    expect(window.location.hash).toBe("#incidents/overview");
    fireEvent.click(within(mobileNavigation).getByRole("button", { name: "Sign out" }));
    expect(onSignOut).toHaveBeenCalledTimes(1);
  });

  it("shows account management and Review Centre to Administrators", () => {
    render(
      <AppShell userRole="ADMINISTRATOR" farm={{ name: "Farm workspace", location: "", currency: "", timezone: "" }}>
        <PageSection page="user-management"><section>Account controls</section></PageSection>
      </AppShell>
    );
    const navigation = screen.getByRole("navigation", { name: "Main navigation" });
    expect(within(navigation).getByRole("button", { name: "User Management" })).toBeInTheDocument();
    expect(within(navigation).getByRole("button", { name: "My Reports" })).toBeInTheDocument();
    expect(within(navigation).getByRole("button", { name: "Review Centre" })).toBeInTheDocument();
    expect(within(navigation).getByRole("button", { name: "Dashboard" })).toBeInTheDocument();
  });
  it("uses the saved farm profile name in the shell", () => {
    render(
      <AppShell farm={{ name: "Riverbend Poultry", location: "", currency: "NGN", timezone: "Africa/Lagos" }}>
        <section id="dashboard">Dashboard</section>
      </AppShell>
    );

    expect(document.querySelector(".app-topbar")).toHaveTextContent("Riverbend Poultry / DASHBOARD");
    expect(screen.queryByLabelText("Active farm")).not.toBeInTheDocument();
    expect(within(screen.getByRole("button", { name: "Account" })).getByText("RP")).toBeInTheDocument();
  });

  it("keeps one labeled sidebar toggle over the logo when collapsed", () => {
    render(
      <AppShell farm={{ name: "Grantino", location: "", currency: "NGN", timezone: "Africa/Lagos" }}>
        <section id="dashboard">Dashboard</section>
      </AppShell>
    );

    const collapseButton = screen.getByRole("button", { name: "Collapse sidebar" });
    expect(collapseButton).toHaveAttribute("title", "Collapse sidebar");
    expect(collapseButton).toHaveAttribute("aria-expanded", "true");
    expect(collapseButton.querySelector(".sidebar-toggle-icon")).toHaveAttribute("data-mode", "expanded");

    fireEvent.click(collapseButton);
    const expandButton = screen.getByRole("button", { name: "Expand sidebar" });
    expect(expandButton).toHaveAttribute("title", "Expand sidebar");
    expect(expandButton).toHaveAttribute("aria-expanded", "false");
    expect(expandButton.querySelector(".sidebar-toggle-icon")).toHaveAttribute("data-mode", "collapsed");
    const collapsedBrand = document.querySelector(".sidebar.collapsed .brand");
    expect(collapsedBrand.querySelector(".brand-mark img")).toBeInTheDocument();
    expect(within(collapsedBrand).getByRole("button", { name: "Expand sidebar" })).toBe(expandButton);
    expect(expandButton.querySelector("img")).toBeNull();

    fireEvent.click(expandButton);
    expect(screen.getByRole("button", { name: "Collapse sidebar" })).toHaveAttribute("aria-expanded", "true");
  });

  it("shows backend attention items in the persistent panel and opens their related page", () => {
    render(
      <AppShell
        farm={{ name: "Grantino", location: "Port Harcourt", currency: "NGN", timezone: "Africa/Lagos" }}
        attention={[{ type: "LOW_INVENTORY", severity: "WARNING", title: "Low inventory", message: "Vaccine stock is low.", itemId: "item-1", item: "Vaccine" }]}
      >
        <section id="dashboard">Dashboard</section>
      </AppShell>
    );

    const panel = screen.getByRole("complementary", { name: "Farm attention panel" });
    expect(within(panel).getByText("Low inventory")).toBeInTheDocument();
    expect(panel.querySelector(".attention-count")).toHaveTextContent("1");
    fireEvent.click(within(panel).getByRole("button", { name: /Low inventory.*Open related record/ }));
    expect(window.location.hash).toBe("#feed-stock/inventory/itemId=item-1");
  });

  it("dismisses an attention alert without navigating and restores that preference for the same farm", () => {
    const farm = { id: "farm-dismiss-test", name: "Grantino", location: "", currency: "NGN", timezone: "Africa/Lagos" };
    const alert = { type: "LOW_INVENTORY", severity: "WARNING", title: "Low inventory", message: "Vaccine stock is low.", itemId: "item-dismiss-test", item: "Vaccine" };
    const renderShell = () => render(
      <AppShell farm={farm} attention={[alert]}>
        <section id="dashboard">Dashboard</section>
      </AppShell>
    );

    const first = renderShell();
    const panel = screen.getByRole("complementary", { name: "Farm attention panel" });
    expect(within(panel).getByText("Low inventory")).toBeInTheDocument();
    fireEvent.click(within(panel).getByRole("button", { name: "Dismiss Low inventory alert" }));
    expect(within(panel).queryByText("Low inventory")).not.toBeInTheDocument();
    expect(panel.querySelector(".attention-count")).toHaveTextContent("0");
    expect(window.location.hash).not.toContain("feed-stock");
    expect(localStorage.getItem("pomas:dismissed-attention:farm-dismiss-test")).toContain("LOW_INVENTORY");

    first.unmount();
    renderShell();
    expect(screen.queryByText("Low inventory")).not.toBeInTheDocument();
  });

  it("keeps appearance controls out of the top bar", () => {
    render(
      <AppShell farm={{ name: "Grantino", location: "", currency: "NGN", timezone: "Africa/Lagos" }}>
        <section id="dashboard">Dashboard</section>
      </AppShell>
    );
    expect(screen.queryByRole("switch", { name: "Follow system appearance" })).not.toBeInTheDocument();
    expect(screen.queryByRole("switch", { name: "Dark appearance" })).not.toBeInTheDocument();
  });

  it("navigates to a page and tab through the URL hash", () => {
    render(
      <AppShell farm={{ name: "Grantino", location: "", currency: "NGN", timezone: "Africa/Lagos" }}>
        <section id="dashboard">Dashboard</section>
      </AppShell>
    );

    fireEvent.click(screen.getByRole("button", { name: "Flocks" }));
    expect(window.location.hash).toBe("#flocks/batch-dashboard");

    fireEvent.click(screen.getByRole("button", { name: "Houses / pens" }));
    expect(window.location.hash).toBe("#flocks/houses");

    fireEvent.click(screen.getByRole("button", { name: "Daily Work" }));
    fireEvent.click(screen.getByRole("button", { name: "Water" }));
    expect(window.location.hash).toBe("#daily-work/water");

    fireEvent.click(screen.getByRole("button", { name: "Health" }));
    fireEvent.click(screen.getByRole("button", { name: "Drugs & treatments" }));
    expect(window.location.hash).toBe("#health/drugs");

    fireEvent.click(screen.getByRole("button", { name: "Feed & Stock" }));
    fireEvent.click(screen.getByRole("button", { name: "Suppliers" }));
    expect(window.location.hash).toBe("#feed-stock/suppliers");
  });
  it("uses Ctrl+9 for Import / Export and Ctrl+0 for the tenth destination, Settings", () => {
    render(
      <AppShell farm={{ name: "Grantino", location: "", currency: "NGN", timezone: "Africa/Lagos" }}>
        <PageSection page="import-export"><section>Import / Export content</section></PageSection>
        <PageSection page="settings"><section>Settings content</section></PageSection>
      </AppShell>
    );

    const navigation = screen.getByRole("navigation", { name: "Main navigation" });
    expect(within(navigation).getByRole("button", { name: "Import / Export" })).toHaveTextContent("⌃+9");
    expect(within(navigation).getByRole("button", { name: "Settings" })).toHaveTextContent("⌃+0");

    fireEvent.keyDown(window, { key: "9", ctrlKey: true });
    expect(window.location.hash).toBe("#import-export/overview");
    expect(within(navigation).getByRole("button", { name: "Import / Export" })).toHaveAttribute("aria-current", "page");

    fireEvent.keyDown(window, { key: "0", ctrlKey: true });
    expect(window.location.hash).toBe("#settings/farm");
    expect(within(navigation).getByRole("button", { name: "Settings" })).toHaveAttribute("aria-current", "page");
  });

  it("provides keyboard shortcuts for Alerts, My Reports, Review Centre, and User Management", () => {
    render(
      <AppShell userRole="MANAGER" farm={{ name: "Grantino", location: "", currency: "NGN", timezone: "Africa/Lagos" }}>
        <PageSection page="incidents"><section>Alerts content</section></PageSection>
        <PageSection page="my-reports"><section>My Reports content</section></PageSection>
        <PageSection page="review-centre"><section>Review Centre content</section></PageSection>
        <PageSection page="user-management"><section>User Management content</section></PageSection>
      </AppShell>
    );

    const navigation = screen.getByRole("navigation", { name: "Main navigation" });
    const shortcuts = [
      ["Alerts & Reporting", "1", "#incidents/overview", "⌃+Shift+1"],
      ["My Reports", "2", "#my-reports/overview", "⌃+Shift+2"],
      ["Review Centre", "3", "#review-centre/overview", "⌃+Shift+3"],
      ["User Management", "4", "#user-management/overview", "⌃+Shift+4"],
    ];

    for (const [label, digit, route, hint] of shortcuts) {
      expect(within(navigation).getByRole("button", { name: label })).toHaveTextContent(hint);
      fireEvent.keyDown(window, { key: "!", code: `Digit${digit}`, ctrlKey: true, shiftKey: true });
      expect(window.location.hash).toBe(route);
    }
  });

  it("uses Ctrl+F to focus the active page search and Ctrl+K to open quick actions", async () => {
    render(
      <AppShell farm={{ name: "Grantino", location: "", currency: "NGN", timezone: "Africa/Lagos" }}>
        <PageSection page="dashboard"><label>Search records<input type="search" aria-label="Search records" /></label></PageSection>
      </AppShell>
    );
    fireEvent.keyDown(window, { key: "f", ctrlKey: true });
    expect(screen.getByRole("searchbox", { name: "Search records" })).toHaveFocus();
    fireEvent.keyDown(window, { key: "k", ctrlKey: true });
    expect(await screen.findByRole("dialog", { name: "Quick actions" })).toBeInTheDocument();
  });

  it("does not trigger navigation shortcuts while typing", () => {
    render(
      <AppShell farm={{ name: "Grantino", location: "", currency: "NGN", timezone: "Africa/Lagos" }}>
        <PageSection page="dashboard"><label>Notes<input aria-label="Notes" /></label></PageSection>
      </AppShell>
    );
    fireEvent.keyDown(screen.getByRole("textbox", { name: "Notes" }), { key: "2", ctrlKey: true });
    expect(window.location.hash).toBe("#dashboard/overview");
  });

  it("does not accept Import / Export as a saved start page", () => {
    render(
      <AppShell farm={{ name: "Grantino", location: "", currency: "NGN", timezone: "Africa/Lagos" }} startPage="import-export">
        <section id="dashboard">Dashboard</section>
      </AppShell>
    );
    expect(window.location.hash).toBe("#dashboard/overview");
  });

  it("routes to Import / Export and keeps the selected navigation state on deep links", async () => {
    window.location.hash = "#import-export/overview";
    render(
      <AppShell farm={{ name: "Grantino", location: "", currency: "NGN", timezone: "Africa/Lagos" }}>
        <PageSection page="import-export"><section id="import-export-content">Import / Export content</section></PageSection>
        <PageSection page="settings"><section id="settings-content">Settings content</section></PageSection>
      </AppShell>
    );
    const navigation = screen.getByRole("navigation", { name: "Main navigation" });
    expect(within(navigation).getByRole("button", { name: "Import / Export" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByText("Import / Export content")).toBeInTheDocument();
    expect(screen.queryByText("Settings content")).not.toBeInTheDocument();
    fireEvent.click(within(navigation).getByRole("button", { name: "Settings" }));
    expect(window.location.hash).toBe("#settings/farm");
    expect(within(navigation).getByRole("button", { name: "Settings" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByText("Settings content")).toBeInTheDocument();
    expect(screen.queryByText("Import / Export content")).not.toBeInTheDocument();
  });

  it("shows contextual page help with a useful next action", async () => {
    render(
      <AppShell farm={{ name: "Grantino", location: "", currency: "NGN", timezone: "Africa/Lagos" }}>
        <section id="dashboard">Dashboard</section>
      </AppShell>
    );

    expect(screen.getByRole("region", { name: "Help for Farm overview" })).toHaveTextContent(/Farm overview/);
    fireEvent.click(screen.getByRole("button", { name: "Review flocks" }));
    expect(window.location.hash).toBe("#flocks/batch-dashboard");
    await waitFor(() => expect(screen.getByRole("region", { name: "Help for Flocks and housing" })).toHaveTextContent(/Flocks and housing/));
  });

  it("opens the guided spotlight tour from contextual page help", async () => {
    render(
      <AppShell farm={{ name: "Grantino", location: "", currency: "NGN", timezone: "Africa/Lagos" }}>
        <section id="dashboard">Dashboard</section>
      </AppShell>
    );

    fireEvent.click(screen.getByRole("button", { name: "Start guided tour" }));
    expect(screen.getByRole("dialog", { name: "Welcome to Pomas" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await waitFor(() => expect(window.location.hash).toBe("#dashboard/overview"));
    expect(screen.getByRole("main").querySelector("h1")).toHaveTextContent("Dashboard");
    fireEvent.click(screen.getByRole("button", { name: "Skip tour" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("shows a retry action when the local backend is unavailable", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      status: 503,
      ok: false,
      json: async () => ({ schema: "UNAVAILABLE" }),
    }));
    const onRetry = vi.fn();
    render(
      <AppShell
        farm={{ name: "Grantino", location: "", currency: "NGN", timezone: "Africa/Lagos" }}
        onRetry={onRetry}
      >
        <section id="dashboard">Dashboard</section>
      </AppShell>
    );

    const retryButton = await screen.findByRole("button", { name: "Retry connection" });
    expect(screen.getByRole("alert")).toHaveTextContent(/local backend is unavailable/i);
    fireEvent.click(retryButton);
    await waitFor(() => expect(onRetry).toHaveBeenCalledTimes(1));
  });


  it("uses one navigation surface and persists collapse without changing the selected page", () => {
    const { unmount } = render(
      <AppShell farm={{ name: "Grantino", location: "", currency: "NGN", timezone: "Africa/Lagos" }}>
        <section id="dashboard">Dashboard</section>
      </AppShell>
    );

    expect(screen.getAllByRole("button", { name: "Flocks" })).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Flocks" }));
    expect(window.location.hash).toBe("#flocks/batch-dashboard");

    const collapseButton = screen.getByRole("button", { name: "Collapse sidebar" });
    expect(collapseButton).toHaveAttribute("title", "Collapse sidebar");
    expect(collapseButton).toHaveAttribute("aria-expanded", "true");
    expect(collapseButton.querySelector(".sidebar-toggle-icon")).toHaveAttribute("data-mode", "expanded");
    fireEvent.click(screen.getByRole("button", { name: "Collapse sidebar" }));
    expect(window.location.hash).toBe("#flocks/batch-dashboard");
    expect(localStorage.getItem("pomas:sidebar-collapsed")).toBe("true");
    expect(screen.getByRole("button", { name: "Expand sidebar" })).toHaveAttribute("title", "Expand sidebar");

    unmount();
    render(
      <AppShell farm={{ name: "Grantino", location: "", currency: "NGN", timezone: "Africa/Lagos" }}>
        <section id="dashboard">Dashboard</section>
      </AppShell>
    );

    expect(screen.getByRole("button", { name: "Expand sidebar" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Flocks" })).toHaveAttribute("aria-current", "page");
    expect(window.location.hash).toBe("#flocks/batch-dashboard");
  });

  it("shows the packaged product version without runtime architecture in the system status bar", () => {
    render(
      <AppShell
        farm={{ name: "Grantino", location: "", currency: "NGN", timezone: "Africa/Lagos" }}
        appInfo={{ version: "1.0.4", architecture: "x64", isPackaged: true }}
      >
        <section id="dashboard">Dashboard</section>
      </AppShell>
    );

    expect(screen.getByRole("contentinfo", { name: "System status" }))
      .toHaveTextContent("POMAS v1.0.4");
  });


  it("gives Managers and Administrators a browser route to Review Centre", async () => {
    window.location.hash = "#review-centre/overview";
    const { unmount } = render(
      <AppShell userRole="MANAGER" farm={{ name: "Grantino", location: "", currency: "NGN", timezone: "Africa/Lagos" }}>
        <PageSection page="review-centre"><section>Manager review queue</section></PageSection>
        <PageSection page="dashboard"><section>Farm dashboard</section></PageSection>
      </AppShell>
    );

    const navigation = screen.getByRole("navigation", { name: "Main navigation" });
    expect(within(navigation).getByRole("button", { name: "Review Centre" })).toBeInTheDocument();
    expect(screen.getByText("Manager review queue")).toBeInTheDocument();
    expect(window.location.hash).toBe("#review-centre/overview");

    unmount();
    window.location.hash = "#review-centre/overview";
    render(
      <AppShell userRole="ADMINISTRATOR" farm={{ name: "Grantino", location: "", currency: "NGN", timezone: "Africa/Lagos" }}>
        <PageSection page="review-centre"><section>Administrator review queue</section></PageSection>
      </AppShell>
    );
    const administratorNavigation = screen.getByRole("navigation", { name: "Main navigation" });
    expect(within(administratorNavigation).getByRole("button", { name: "Review Centre" })).toBeInTheDocument();
    expect(screen.getByText("Administrator review queue")).toBeInTheDocument();
  });

});
import { fireEvent, render as rtlRender, screen, waitFor, within } from "@testing-library/react";
import { createElement } from "react";
import { ToastProvider } from "./components/ToastProvider.jsx";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App.jsx";
// eslint-disable-next-line no-unused-vars
import DailyWorkPage from "./pages/DailyWorkPage.jsx";
// eslint-disable-next-line no-unused-vars
import { FarmManagerContext } from "./components/FarmManagerContext.jsx";
// eslint-disable-next-line no-unused-vars
import { NavigationContext } from "./components/NavigationContext.jsx";
import {
  authApi, farmApi, batchApi, expenseApi, customerApi, salesApi, inventoryApi,
  feedApi, pricingApi, dashboardApi, attentionApi, auditApi, dailyApi,
  eggApi, broilerApi, reportApi, expenseCategoryApi, accountApi, settingsApi, supplierApi,
  reportSubmissionApi, reportReviewApi, incidentApi, healthApi,
} from "./services/api.js";

function render(ui, options) {
  return rtlRender(createElement(ToastProvider, null, ui), options);
}

const farm = {
  id: "farm-1",
  name: "Grantino Farms",
  location: "Port Harcourt",
  timezone: "Africa/Lagos",
  currency: "NGN",
};

const settings = {
  defaultCrateSize: 30,
  defaultWaterContainerSize: 25,
  waterContainerSizes: [25, 75],
  waterUnitLabel: "litres",
};

const batches = [
  {
    id: "layer-1",
    code: "L-2026-001",
    type: "LAYER",
    placementDate: "2026-10-01",
    initialBirdCount: 3000,
    status: "ACTIVE",
  },
  {
    id: "broiler-1",
    code: "B-2026-001",
    type: "BROILER",
    placementDate: "2026-10-01",
    initialBirdCount: 2000,
    status: "ACTIVE",
  },
];

function mockFarmApis({
  currentBatches = [],
  dashboardValue = {
    asOf: "2026-10-03",
    totalBirds: 5000,
    layerBirds: 3000,
    broilerBirds: 2000,
    activeBatches: 2,
    mortality: 83,
    eggsGood: 875,
    revenueMinor: 100000,
    expensesMinor: 70000,
    profitMinor: 30000,
    inventoryAlerts: 1,
    feedSummary: {
      typeCount: 2,
      remainingQuantityMilli: 12500,
      remainingCostMinor: 50000,
      consumedCostMinor: 25000,
    },
  },
} = {}) {
  vi.spyOn(farmApi, "get").mockResolvedValue(farm);
  vi.spyOn(farmApi, "getSettings").mockResolvedValue(settings);
  vi.spyOn(farmApi, "listHouses").mockResolvedValue([]);
  vi.spyOn(batchApi, "list").mockResolvedValue(currentBatches);
  vi.spyOn(expenseApi, "list").mockResolvedValue([]);
  vi.spyOn(customerApi, "list").mockResolvedValue([]);
  vi.spyOn(supplierApi, "list").mockResolvedValue([]);
  vi.spyOn(salesApi, "list").mockResolvedValue([]);
  vi.spyOn(inventoryApi, "listItems").mockResolvedValue([]);
  vi.spyOn(feedApi, "listTypes").mockResolvedValue([]);
  vi.spyOn(feedApi, "inventory").mockResolvedValue([]);
  vi.spyOn(expenseCategoryApi, "list").mockResolvedValue([
    { id: "cat-1", name: "OTHER", status: "ACTIVE" }
  ]);
  vi.spyOn(accountApi, "get").mockResolvedValue({
    id: "user-1", email: "owner@example.com", fullName: "Farm Owner", role: "OWNER"
  });
  vi.spyOn(settingsApi, "application").mockResolvedValue({
    startPage: "dashboard", dateFormat: "YYYY-MM-DD"
  });
  vi.spyOn(settingsApi, "backup").mockResolvedValue({
    enabled: false, directory: "", intervalMs: 86400000
  });
  vi.spyOn(pricingApi, "settings").mockResolvedValue({
    targetMarginPercent: null,
    workingMarginPercent: null,
  });
  vi.spyOn(dashboardApi, "farm").mockResolvedValue(dashboardValue);
  vi.spyOn(dashboardApi, "batch").mockResolvedValue({
    batch: { type: "LAYER", status: "ACTIVE" },
    population: {
      initialBirds: 3000,
      currentBirds: 2980,
      mortality: 20,
      culling: 0,
      sold: 0,
    },
    feed: { consumedQuantityMilli: 10000, feedCostMinor: 50000 },
    expensesMinor: 10000,
    revenueMinor: 0,
    profitMinor: -10000,
    eggInventory: { goodCollected: 100, cracked: 2, goodRemaining: 100 },
    eggQuality: { goodRatePercent: 98 },
    attention: 0,
    broilerGrowth: null,
    broilerSales: [],
  });
  vi.spyOn(attentionApi, "list").mockResolvedValue([]);
  vi.spyOn(auditApi, "list").mockResolvedValue([]);
  vi.spyOn(eggApi, "listCollections").mockResolvedValue([]);
  vi.spyOn(eggApi, "listSales").mockResolvedValue([]);
  vi.spyOn(eggApi, "inventory").mockResolvedValue({
    goodCollected: 100,
    goodSold: 0,
    goodRemaining: 100,
    crackedCollected: 2,
    totalCollected: 102,
  });
  vi.spyOn(broilerApi, "weights").mockResolvedValue([]);
  vi.spyOn(broilerApi, "growth").mockResolvedValue({
    averageWeightKg: 1.2,
    weightGainKg: 0.4,
    fcr: 2,
    trend: [],
  });
  vi.spyOn(broilerApi, "sales").mockResolvedValue([]);
  vi.spyOn(reportApi, "farm").mockResolvedValue({
    asOf: "2026-10-03",
    dashboard: dashboardValue,
    feed: [],
    eggProduction: [],
    broilerGrowth: [],
    inventory: [],
    sales: [],
    expenses: [],
  });
  vi.spyOn(reportApi, "batch").mockResolvedValue({
    asOf: "2026-10-03",
    population: {
      initialBirds: 3000,
      currentBirds: 2980,
      mortality: 20,
    },
    feed: { consumedQuantityMilli: 10000, feedCostMinor: 50000 },
    costs: { expensesMinor: 10000 },
    revenueMinor: 0,
    profitMinor: -10000,
    production: {
      type: "LAYER",
      eggInventory: { goodCollected: 100, goodRemaining: 100 },
      eggQuality: { goodRatePercent: 98 },
    },
    health: { healthRecords: [], drugs: [], vaccinations: [] },
    sales: [],
  });
}

afterEach(() => { vi.restoreAllMocks(); delete window.poultryDesktop; });

beforeEach(() => {
  localStorage.clear();
  window.location.hash = "";
  document.body.innerHTML = "";
  vi.spyOn(authApi, "status").mockResolvedValue({
    authenticated: true, setupRequired: false,
    user: { id: "user-1", username: "farm-owner", fullName: "Farm Owner", role: "MANAGER" },
  });
  vi.spyOn(authApi, "me").mockResolvedValue({
    id: "user-1", username: "farm-owner", fullName: "Farm Owner", role: "MANAGER",
  });
});

describe("App", () => {
  it("shows a loading state before farm data resolves", async () => {
    let resolveFarm;
    vi.spyOn(farmApi, "get").mockImplementation(
      () => new Promise(resolve => { resolveFarm = resolve; })
    );

    render(<App />);
    expect(screen.getByRole("main", { name: "Pomas is starting" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Pomas" })).toBeInTheDocument();
    expect(screen.getByText("Poultry management, made clear.")).toBeInTheDocument();
    expect(screen.getByText("Preparing your farm workspace and records.")).toBeInTheDocument();
    expect(screen.getByRole("status", { name: "Loading" })).toBeInTheDocument();

    vi.spyOn(farmApi, "getSettings").mockResolvedValue(settings);
    vi.spyOn(farmApi, "listHouses").mockResolvedValue([]);
    vi.spyOn(batchApi, "list").mockResolvedValue([]);
    vi.spyOn(expenseApi, "list").mockResolvedValue([]);
    vi.spyOn(customerApi, "list").mockResolvedValue([]);
    vi.spyOn(supplierApi, "list").mockResolvedValue([]);
    vi.spyOn(salesApi, "list").mockResolvedValue([]);
    vi.spyOn(inventoryApi, "listItems").mockResolvedValue([]);
    vi.spyOn(feedApi, "listTypes").mockResolvedValue([]);
    vi.spyOn(feedApi, "inventory").mockResolvedValue([]);
    vi.spyOn(pricingApi, "settings").mockResolvedValue({});
    vi.spyOn(dashboardApi, "farm").mockResolvedValue(null);
    vi.spyOn(attentionApi, "list").mockResolvedValue([]);
    vi.spyOn(auditApi, "list").mockResolvedValue([]);
    vi.spyOn(expenseCategoryApi, "list").mockResolvedValue([]);
    vi.spyOn(accountApi, "get").mockResolvedValue({
      id: "user-1", email: "owner@example.com", fullName: "Farm Owner", role: "OWNER"
    });
    vi.spyOn(settingsApi, "application").mockResolvedValue({
      startPage: "dashboard", dateFormat: "YYYY-MM-DD"
    });
    vi.spyOn(settingsApi, "backup").mockResolvedValue({
      enabled: false, directory: "", intervalMs: 86400000
    });

    await waitFor(() => expect(resolveFarm).toBeTypeOf("function"));
    resolveFarm(farm);
    await waitFor(() => expect(screen.getByRole("heading", { name: "Farm dashboard" })).toBeInTheDocument());
  });

  it("renders the Pomas onboarding wizard when no farm exists", async () => {
    vi.spyOn(farmApi, "get").mockRejectedValue(new Error("No farm has been created yet."));
    vi.spyOn(accountApi, "get").mockResolvedValue({ id: "user-1", email: "owner@example.com", fullName: "Farm Owner", role: "ADMINISTRATOR" });

    render(<App />);

    await waitFor(() => expect(screen.getByRole("heading", { name: "Welcome to Pomas!" })).toBeInTheDocument());
    expect(screen.getByText("STEP 1 · USER PROFILE")).toBeInTheDocument();
    expect(screen.getByLabelText("First name")).toHaveValue("Farm");
    expect(screen.getByLabelText("Family name")).toHaveValue("Owner");
    expect(screen.getByLabelText("Email address")).toHaveValue("owner@example.com");
  });

  it("routes authenticated Workers directly to their reporting workspace without farm onboarding", async () => {
    vi.mocked(authApi.status).mockResolvedValue({
      authenticated: true,
      setupRequired: false,
      user: { id: "worker-1", username: "farm-worker", fullName: "Farm Worker", role: "WORKER" },
    });
    const getFarm = vi.spyOn(farmApi, "get");
    const mine = vi.spyOn(reportSubmissionApi, "mine").mockResolvedValue([]);
    vi.spyOn(reportSubmissionApi, "references").mockResolvedValue({ batches: [], feedTypes: [] });
    vi.spyOn(reportReviewApi, "notifications").mockResolvedValue([]);
    vi.spyOn(incidentApi, "list").mockResolvedValue([]);

    render(<App />);

    expect(await screen.findByRole("heading", { level: 2, name: "My submissions" })).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "Worker navigation" })).toBeInTheDocument();
    // Issue #345: report types are chosen from cards instead of a dropdown.
    expect(screen.getByRole("group", { name: "Choose a report to submit" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Mortality/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Feed usage/ })).toBeInTheDocument();
    expect(screen.queryByText("STEP 1 · USER PROFILE")).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Welcome to Pomas!" })).not.toBeInTheDocument();
    expect(getFarm).not.toHaveBeenCalled();
    await waitFor(() => expect(mine).toHaveBeenCalledOnce());
  });

  it("prompts for sign-in before requesting protected account data", async () => {
    mockFarmApis();
    vi.mocked(authApi.status).mockResolvedValue({ authenticated: false, setupRequired: false });
    const accountRequest = vi.mocked(accountApi.get);

    render(<App />);

    expect(await screen.findByRole("heading", { name: "Sign in to Pomas" })).toBeInTheDocument();
    expect(screen.queryByRole("switch", { name: "Follow system appearance" })).not.toBeInTheDocument();
    const darkThemeSwitch = screen.getByRole("switch", { name: "Dark appearance" });
    if (darkThemeSwitch.checked) {
      fireEvent.click(darkThemeSwitch);
    } else {
      fireEvent.click(darkThemeSwitch);
      fireEvent.click(screen.getByRole("switch", { name: "Dark appearance" }));
    }
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(localStorage.getItem("pomas:theme")).toBe("light");
    expect(screen.getByRole("heading", { name: "What's new" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Worker report submissions" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Review Centre" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Emergency alerts and schedules" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Evidence and submission history" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Independent turkey management" })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "House and pen classification" })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Verified bird counts" })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "More detailed feed records" })).not.toBeInTheDocument();
    expect(screen.getAllByText("POMAS · DEVELOPMENT BUILD")).toHaveLength(2);
    expect(screen.getByRole("button", { name: /Sign in to your farm/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /create account/i })).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Full name")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Email (optional)")).not.toBeInTheDocument();
    expect(accountRequest).not.toHaveBeenCalled();
  });

  it("shows the packaged release version supplied by Electron on the sign-in landing page", async () => {
    mockFarmApis();
    vi.mocked(authApi.status).mockResolvedValue({ authenticated: false, setupRequired: false });
    Object.defineProperty(window, "poultryDesktop", {
      configurable: true,
      value: {
        getAppInfo: vi.fn().mockResolvedValue({
          version: "1.1.0",
          architecture: "x64",
          isPackaged: true,
        }),
      },
    });

    render(<App />);

    expect(await screen.findAllByText("POMAS v1.1.0")).toHaveLength(2);
    expect(screen.queryByText(/x64/)).not.toBeInTheDocument();
  });

  it.each(["farm-owner", "owner@example.com"])("submits the shared loginIdentifier contract for %s", async identifierValue => {
    mockFarmApis();
    vi.mocked(authApi.status).mockResolvedValue({ authenticated: false, setupRequired: false });
    const login = vi.spyOn(authApi, "login").mockResolvedValue({});

    render(<App />);

    await screen.findByRole("heading", { name: "Sign in to Pomas" });
    fireEvent.change(screen.getByLabelText("Username or email"), { target: { value: identifierValue } });
    fireEvent.change(screen.getByLabelText(/^Password/), { target: { value: "correct-horse-battery" } });
    fireEvent.submit(screen.getByLabelText(/^Password/).closest("form"));

    await waitFor(() => expect(login).toHaveBeenCalledWith({
      loginIdentifier: identifierValue,
      password: "correct-horse-battery",
      rememberMe: false,
    }));
  });

  it("blocks blank credentials before making a login request", async () => {
    mockFarmApis();
    vi.mocked(authApi.status).mockResolvedValue({ authenticated: false, setupRequired: false });
    const login = vi.spyOn(authApi, "login").mockResolvedValue({});

    render(<App />);

    await screen.findByRole("heading", { name: "Sign in to Pomas" });
    fireEvent.submit(screen.getByLabelText(/^Password/).closest("form"));

    expect(login).not.toHaveBeenCalled();
    expect(await screen.findByRole("alert")).toHaveTextContent("Enter your username/email and password to sign in.");
  });

  it("submits credentials read from the form when browser autofill skips React change events", async () => {
    mockFarmApis();
    vi.mocked(authApi.status).mockResolvedValue({ authenticated: false, setupRequired: false });
    const login = vi.spyOn(authApi, "login").mockResolvedValue({});

    render(<App />);

    await screen.findByRole("heading", { name: "Sign in to Pomas" });
    const identifier = screen.getByLabelText("Username or email");
    const password = screen.getByLabelText(/^Password/);
    // Simulate browser autofill updating native controls without React onChange.
    identifier.value = "farm-owner";
    password.value = "correct-horse-battery";
    fireEvent.submit(identifier.closest("form"));

    await waitFor(() => {
      expect(login).toHaveBeenCalledWith({
        loginIdentifier: "farm-owner",
        password: "correct-horse-battery",
        rememberMe: false,
      });
    });
  });

  it("creates the initial owner account, signs in, then loads the farm", async () => {
    mockFarmApis();
    vi.mocked(authApi.status).mockResolvedValue({ authenticated: false, setupRequired: true });
    const setup = vi.spyOn(authApi, "setup").mockResolvedValue({});
    const login = vi.spyOn(authApi, "login").mockResolvedValue({});

    render(<App />);

    await screen.findByRole("heading", { name: "Create your owner account" });
    expect(screen.queryByRole("switch", { name: "Follow system appearance" })).not.toBeInTheDocument();
    const setupDarkSwitch = screen.getByRole("switch", { name: "Dark appearance" });
    if (setupDarkSwitch.checked) {
      fireEvent.click(setupDarkSwitch);
      fireEvent.click(screen.getByRole("switch", { name: "Dark appearance" }));
    } else {
      fireEvent.click(setupDarkSwitch);
    }
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(screen.getByRole("button", { name: "Create account and continue" })).toBeInTheDocument();
    expect(screen.queryByLabelText("Username or email")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Sign in to your farm/ })).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Full name"), { target: { value: "Farm Owner" } });
    const username = screen.getByLabelText(/Username/);
    expect(username).toHaveAttribute("pattern", "[A-Za-z0-9][A-Za-z0-9._\\-]{2,31}");
    fireEvent.change(username, { target: { value: "farm-owner" } });
    expect(username).toBeValid();
    fireEvent.change(screen.getByLabelText("Email (optional)"), { target: { value: "owner@example.com" } });
    fireEvent.change(screen.getByLabelText(/Password/), { target: { value: "correct-horse-battery" } });
    fireEvent.click(screen.getByRole("button", { name: "Create account and continue" }));

    await waitFor(() => expect(screen.getByRole("heading", { name: "Farm dashboard" })).toBeInTheDocument());
    expect(localStorage.getItem("pomas:theme")).toBe("dark");
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(setup).toHaveBeenCalledWith({
      username: "farm-owner",
      email: "owner@example.com",
      fullName: "Farm Owner",
      password: "correct-horse-battery",
    });
    expect(login).toHaveBeenCalledWith({
      loginIdentifier: "farm-owner",
      password: "correct-horse-battery",
      rememberMe: false,
    });
  });

  it("blocks an invalid setup form before calling the API", async () => {
    vi.spyOn(farmApi, "get").mockRejectedValue(new Error("No farm has been created yet."));
    vi.spyOn(accountApi, "get").mockResolvedValue({ id: "user-1", username: "farm-owner", email: "owner@example.com", fullName: "Farm Owner", role: "ADMINISTRATOR" });
    const createFarm = vi.spyOn(farmApi, "create").mockResolvedValue(farm);

    render(<App />);
    await screen.findByRole("heading", { name: "Welcome to Pomas!" });
    fireEvent.click(screen.getByRole("button", { name: /next/i }));
    await screen.findByRole("heading", { name: "Quick question, we appreciate it." });
    fireEvent.click(screen.getByLabelText("FARM MANAGER"));
    fireEvent.click(screen.getByRole("button", { name: /next/i }));
    await screen.findByRole("heading", { name: "How did you hear about Pomas?" });
    fireEvent.click(screen.getByLabelText("WhatsApp"));
    fireEvent.click(screen.getByRole("button", { name: /next/i }));
    await screen.findByRole("heading", { name: "Howdy, Farm!" });

    fireEvent.click(screen.getByRole("button", { name: /create farm & continue/i }));

    expect(createFarm).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Farm name")).toBeInvalid();
  });

  it("displays structured API validation errors", async () => {
    vi.spyOn(farmApi, "get").mockRejectedValue(new Error("No farm has been created yet."));
    vi.spyOn(accountApi, "get").mockResolvedValue({ id: "user-1", username: "farm-owner", email: "owner@example.com", fullName: "Farm Owner", role: "ADMINISTRATOR" });
    vi.spyOn(farmApi, "create").mockRejectedValue(Object.assign(
      new Error("Validation failed"),
      { details: { name: "Farm name already exists", currency: "Currency must be 3 letters" } }
    ));

    render(<App />);
    await screen.findByRole("heading", { name: "Welcome to Pomas!" });
    fireEvent.click(screen.getByRole("button", { name: /next/i }));
    await screen.findByRole("heading", { name: "Quick question, we appreciate it." });
    fireEvent.click(screen.getByLabelText("FARM MANAGER"));
    fireEvent.click(screen.getByRole("button", { name: /next/i }));
    await screen.findByRole("heading", { name: "How did you hear about Pomas?" });
    fireEvent.click(screen.getByLabelText("WhatsApp"));
    fireEvent.click(screen.getByRole("button", { name: /next/i }));
    await screen.findByRole("heading", { name: "Howdy, Farm!" });

    fireEvent.change(screen.getByLabelText("Farm name"), { target: { value: "Grantino Farms" } });
    fireEvent.click(screen.getByRole("button", { name: /create farm & continue/i }));

    await waitFor(() => expect(screen.getByText(/name: Farm name already exists/)).toBeInTheDocument());
    expect(screen.getByText(/currency: Currency must be 3 letters/)).toBeInTheDocument();
  });

  it("labels the dashboard as-of date and follows the saved date format", async () => {
    mockFarmApis();
    vi.spyOn(settingsApi, "application").mockResolvedValue({
      startPage: "dashboard",
      dateFormat: "DD/MM/YYYY",
    });

    render(<App />);

    await waitFor(() => expect(screen.getByRole("heading", { name: "Farm dashboard" })).toBeInTheDocument());
    await waitFor(() => expect(screen.getByText("03/10/2026")).toBeInTheDocument());
    expect(screen.getByText("Today’s farm overview")).toBeInTheDocument();

    const primaryMetric = screen.getByText("Total birds").closest(".dashboard-kpi-card");
    const secondaryMetric = screen.getByText("Layer birds").closest(".dashboard-kpi-card");
    expect(primaryMetric).toHaveClass("dashboard-kpi-card-primary");
    expect(secondaryMetric).not.toHaveClass("dashboard-kpi-card-primary");
  });

  it("formats expense history and inventory remaining cost as naira", async () => {
    mockFarmApis();
    vi.mocked(expenseApi.list).mockResolvedValue([
      {
        id: "expense-1",
        occurredDate: "2026-10-04",
        description: "Mock medicine expense",
        amountMinor: 1234,
        category: "OTHER",
        batchId: null,
      },
    ]);
    vi.mocked(feedApi.inventory).mockResolvedValue([
      {
        feedTypeId: "feed-1",
        feedTypeName: "Starter",
        unit: "bag",
        purchasedQuantityMilli: 2000,
        consumedQuantityMilli: 500,
        remainingQuantityMilli: 1500,
        remainingCostMinor: 5678,
      },
    ]);

    render(<App />);

    await waitFor(() => expect(screen.getByRole("heading", { name: "Farm dashboard" })).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "Sales & Money" }));
    fireEvent.click(screen.getByRole("button", { name: "Expenses" }));
    expect(await screen.findByText("Mock medicine expense")).toBeInTheDocument();
    expect(screen.getByText("₦12.34")).toBeInTheDocument();
    expect(screen.queryByText("1234")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Feed & Stock" }));
    fireEvent.click(screen.getByRole("button", { name: "Other stock" }));
    expect(await screen.findByText("₦56.78")).toBeInTheDocument();
    expect(screen.queryByText("5678")).not.toBeInTheDocument();
  });

  it("exposes the theme switches through accessible names and allows changing appearance", async () => {
    mockFarmApis();

    render(<App />);

    await screen.findByRole("heading", { name: "Farm dashboard" });
    fireEvent.click(screen.getByRole("button", { name: "Settings" }));
    fireEvent.click(screen.getByRole("button", { name: "App, appearance & account" }));

    const systemSwitch = await screen.findByRole("switch", { name: "Follow system appearance" });
    fireEvent.click(systemSwitch);
    const darkSwitch = screen.getByRole("switch", { name: "Dark appearance" });
    if (!darkSwitch.checked) fireEvent.click(darkSwitch);
    expect(darkSwitch).toBeChecked();
    expect(localStorage.getItem("pomas:theme")).toBe("dark");
    fireEvent.click(darkSwitch);
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(localStorage.getItem("pomas:theme")).toBe("light");
  });

  it("renders backend-derived dashboard metrics and empty dashboard states", async () => {
    mockFarmApis({ currentBatches: [] });

    render(<App />);

    await waitFor(() => expect(screen.getByRole("heading", { name: "Farm dashboard" })).toBeInTheDocument());
    await waitFor(() => expect(screen.getAllByText("5,000")).toHaveLength(1));
    expect(within(screen.getByText("Revenue today").parentElement).getByText(/1,000\.00/)).toBeInTheDocument();
    expect(within(screen.getByText("Expenses today").parentElement).getByText(/700\.00/)).toBeInTheDocument();
    expect(within(screen.getByText("Profit today").parentElement).getByText(/300\.00/)).toBeInTheDocument();
    expect(screen.getByText("Nothing currently requires attention.")).toBeInTheDocument();
    expect(screen.getByText("No audit records yet.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Sales & Money" }));
    expect(screen.getByRole("button", { name: "Sales" })).toHaveAttribute("aria-current", "page");
    fireEvent.click(screen.getByRole("button", { name: "Customers" }));
    expect(screen.getByText("No customers yet.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Expenses" }));
    expect(screen.getByText("No expenses recorded.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Flocks" }));
    fireEvent.click(screen.getByRole("button", { name: "Batches & bird costs" }));
    expect(screen.getByText("No batches yet.")).toBeInTheDocument();
  });

  it("refreshes dashboard metrics and attention after a relevant mutation event", async () => {
    mockFarmApis();
    render(<App />);

    await waitFor(() => expect(screen.getByRole("heading", { name: "Farm dashboard" })).toBeInTheDocument());
    const dashboardCallsBeforeMutation = vi.mocked(dashboardApi.farm).mock.calls.length;
    const attentionCallsBeforeMutation = vi.mocked(attentionApi.list).mock.calls.length;

    window.dispatchEvent(new CustomEvent("pomas:data-mutated", {
      detail: { path: "/batches/layer-1/mortality", method: "POST" },
    }));

    await waitFor(() => {
      expect(dashboardApi.farm).toHaveBeenCalledTimes(dashboardCallsBeforeMutation + 1);
      expect(attentionApi.list).toHaveBeenCalledTimes(attentionCallsBeforeMutation + 1);
    });
  });

  it("refreshes the common Sales collection after a Sales CSV import", async () => {
    mockFarmApis();
    render(<App />);

    await waitFor(() => expect(screen.getByRole("heading", { name: "Farm dashboard" })).toBeInTheDocument());
    const salesCallsBeforeImport = vi.mocked(salesApi.list).mock.calls.length;

    window.dispatchEvent(new CustomEvent("pomas:data-mutated", {
      detail: { path: "/imports/csv/sales", method: "POST" },
    }));

    await waitFor(() => {
      expect(salesApi.list).toHaveBeenCalledTimes(salesCallsBeforeImport + 1);
      expect(dashboardApi.farm).toHaveBeenCalled();
      expect(reportApi.farm).toHaveBeenCalled();
    });
  });

  it("keeps the current dashboard available when the Daily Records reporting period changes", async () => {
    mockFarmApis({ currentBatches: batches });
    vi.spyOn(dailyApi, "list").mockResolvedValue([]);

    render(<App />);

    await screen.findByRole("heading", { name: "Farm dashboard" });
    expect(await screen.findByText("5,000")).toBeInTheDocument();
    const dashboardCalls = vi.mocked(dashboardApi.farm).mock.calls.length;

    fireEvent.click(within(screen.getByRole("navigation", { name: "Main navigation" }))
      .getByRole("button", { name: "Daily Work" }));
    const reportCallsBeforeRangeChange = vi.mocked(reportApi.farm).mock.calls.length;
    fireEvent.change(await screen.findByRole("combobox", { name: "Reporting period" }), {
      target: { value: "YESTERDAY" },
    });

    await waitFor(() => expect(reportApi.farm).toHaveBeenCalledTimes(reportCallsBeforeRangeChange + 1));
    expect(dailyApi.list).toHaveBeenCalled();

    fireEvent.click(within(screen.getByRole("navigation", { name: "Main navigation" }))
      .getByRole("button", { name: "Dashboard" }));

    expect(await screen.findByText("5,000")).toBeInTheDocument();
    expect(screen.queryByText("Dashboard is loading…")).not.toBeInTheDocument();
    expect(dashboardApi.farm).toHaveBeenCalledTimes(dashboardCalls);
  });

  it("refreshes all Health histories after a health CSV import while Health is open", async () => {
    mockFarmApis({ currentBatches: batches });
    vi.spyOn(healthApi, "listHealth").mockResolvedValue([]);
    vi.spyOn(healthApi, "listDrugs").mockResolvedValue([]);
    vi.spyOn(healthApi, "listVaccinations").mockResolvedValue([]);
    render(<App />);

    await waitFor(() => expect(screen.getByRole("heading", { name: "Farm dashboard" })).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "Health" }));
    await waitFor(() => {
      expect(healthApi.listHealth).toHaveBeenCalled();
      expect(healthApi.listDrugs).toHaveBeenCalled();
      expect(healthApi.listVaccinations).toHaveBeenCalled();
    });

    const healthCalls = vi.mocked(healthApi.listHealth).mock.calls.length;
    const drugCalls = vi.mocked(healthApi.listDrugs).mock.calls.length;
    const vaccinationCalls = vi.mocked(healthApi.listVaccinations).mock.calls.length;

    window.dispatchEvent(new CustomEvent("pomas:data-mutated", {
      detail: { path: "/imports/csv/health", method: "POST" },
    }));

    await waitFor(() => {
      expect(healthApi.listHealth).toHaveBeenCalledTimes(healthCalls + 1);
      expect(healthApi.listDrugs).toHaveBeenCalledTimes(drugCalls + 1);
      expect(healthApi.listVaccinations).toHaveBeenCalledTimes(vaccinationCalls + 1);
    });
  });

  it("clears all three Health histories together while the shared batch changes", async () => {
    mockFarmApis({ currentBatches: batches });
    const pending = new Promise(() => {});
    vi.spyOn(healthApi, "listHealth").mockImplementation(batchId => batchId === "layer-1"
      ? Promise.resolve([{ id: "health-old", recordDate: "2026-10-02", conditionProblem: "Old batch health", description: "Old", action: "Old" }])
      : pending);
    vi.spyOn(healthApi, "listDrugs").mockImplementation(batchId => batchId === "layer-1"
      ? Promise.resolve([{ id: "drug-old", recordDate: "2026-10-02", drug: "Old batch drug", quantity: 1, costMinor: 100, reason: "Old" }])
      : pending);
    vi.spyOn(healthApi, "listVaccinations").mockImplementation(batchId => batchId === "layer-1"
      ? Promise.resolve([{ id: "vaccine-old", recordDate: "2026-10-02", vaccine: "Old batch vaccine", dose: "1", quantity: 1, notes: "" }])
      : pending);
    render(<App />);

    await waitFor(() => expect(screen.getByRole("heading", { name: "Farm dashboard" })).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "Health" }));
    await waitFor(() => expect(screen.getByText("Old batch health")).toBeInTheDocument());

    fireEvent.change(screen.getByRole("combobox", { name: "Health history batch" }), {
      target: { value: "broiler-1" },
    });

    await waitFor(() => expect(screen.getByText("Loading health history…")).toBeInTheDocument());
    expect(screen.queryByText("Old batch health")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Drugs & treatments" }));
    expect(screen.queryByText("Old batch drug")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Vaccination" }));
    expect(screen.queryByText("Old batch vaccine")).not.toBeInTheDocument();

    expect(healthApi.listHealth).toHaveBeenCalledWith("broiler-1");
    expect(healthApi.listDrugs).toHaveBeenCalledWith("broiler-1");
    expect(healthApi.listVaccinations).toHaveBeenCalledWith("broiler-1");
  });

  it("loads fresh Health histories on the next navigation after a health CSV import while Health is closed", async () => {
    mockFarmApis({ currentBatches: batches });
    vi.spyOn(healthApi, "listHealth").mockResolvedValue([]);
    vi.spyOn(healthApi, "listDrugs").mockResolvedValue([]);
    vi.spyOn(healthApi, "listVaccinations").mockResolvedValue([]);
    render(<App />);

    await waitFor(() => expect(screen.getByRole("heading", { name: "Farm dashboard" })).toBeInTheDocument());
    expect(healthApi.listHealth).not.toHaveBeenCalled();
    expect(healthApi.listDrugs).not.toHaveBeenCalled();
    expect(healthApi.listVaccinations).not.toHaveBeenCalled();

    window.dispatchEvent(new CustomEvent("pomas:data-mutated", {
      detail: { path: "/imports/csv/health", method: "POST" },
    }));

    expect(healthApi.listHealth).not.toHaveBeenCalled();
    expect(healthApi.listDrugs).not.toHaveBeenCalled();
    expect(healthApi.listVaccinations).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Health" }));

    await waitFor(() => {
      expect(healthApi.listHealth).toHaveBeenCalledWith("layer-1");
      expect(healthApi.listDrugs).toHaveBeenCalledWith("layer-1");
      expect(healthApi.listVaccinations).toHaveBeenCalledWith("layer-1");
    });
  });

  it("allows egg sales to use a walk-in buyer without selecting a saved customer", async () => {
    mockFarmApis({ currentBatches: batches });
    vi.mocked(customerApi.list).mockResolvedValue([
      { id: "customer-1", name: "Saved Buyer", phone: null, notes: null },
    ]);
    render(<App />);

    await waitFor(() => expect(screen.getByRole("heading", { name: "Farm dashboard" })).toBeInTheDocument());
    fireEvent.click(within(screen.getByRole("navigation", { name: "Main navigation" })).getByRole("button", { name: "Production" }));
    fireEvent.change(await screen.findByLabelText("Layer batch"), { target: { value: "layer-1" } });
    fireEvent.click(screen.getByRole("button", { name: "Record egg sale" }));

    const savedCustomer = await screen.findByLabelText("Saved customer");
    expect(savedCustomer).not.toBeRequired();
    expect(await screen.findByLabelText("Walk-in customer name")).toBeRequired();

    fireEvent.change(savedCustomer, { target: { value: "customer-1" } });
    expect(savedCustomer).toHaveValue("customer-1");
    expect(screen.queryByLabelText("Walk-in customer name")).not.toBeInTheDocument();

    fireEvent.change(savedCustomer, { target: { value: "" } });
    const walkInName = await screen.findByLabelText("Walk-in customer name");
    expect(walkInName).toBeRequired();
    fireEvent.change(walkInName, { target: { value: "Walk-in Buyer" } });
    expect(walkInName).toHaveValue("Walk-in Buyer");
  });

  it("shows actionable setup guidance only when the farm is genuinely empty", async () => {
    mockFarmApis({
      currentBatches: [],
      dashboardValue: {
        asOf: "2026-10-26",
        totalBirds: 0,
        layerBirds: 0,
        broilerBirds: 0,
        activeBatches: 0,
        mortality: 0,
        eggsGood: 0,
        revenueMinor: 0,
        expensesMinor: 0,
        profitMinor: 0,
        inventoryAlerts: 0,
        feedSummary: {
          typeCount: 0,
          remainingQuantityMilli: 0,
          remainingCostMinor: 0,
          consumedCostMinor: 0,
        },
      },
    });

    render(<App />);

    expect(await screen.findByRole("heading", { name: "Your farm is ready to be set up" })).toBeInTheDocument();
    expect(screen.getByText(/Nothing has been added automatically/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Open houses" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Open batches" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Configure feed" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Open daily record" })).toBeInTheDocument();
    expect(screen.queryByText("Total birds")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Open houses" }));
    expect(window.location.hash).toBe("#flocks/houses");
  });

  it("registers an existing-stock batch without asking for purchase cost", async () => {
    mockFarmApis();
    vi.mocked(farmApi.listHouses).mockResolvedValue([
      { id: "house-1", name: "House A", code: "H001", status: "ACTIVE" },
    ]);
    const createBatchRequest = vi.spyOn(batchApi, "create")
      .mockRejectedValueOnce(Object.assign(new Error("connection lost"), { status: 503 }))
      .mockResolvedValue({
        id: "batch-existing", code: "L-2026-001", type: "LAYER",
        placementDate: "2026-11-06", initialBirdCount: 250, status: "ACTIVE",
        purchaseCostMinor: null,
      });

    render(<App />);
    await screen.findByRole("heading", { name: "Farm dashboard" });
    fireEvent.click(within(screen.getByRole("navigation", { name: "Main navigation" }))
      .getByRole("button", { name: "Flocks" }));
    fireEvent.click(await screen.findByRole("button", { name: "Batches & bird costs" }));

    fireEvent.click(await screen.findByRole("button", { name: "Register batch" }));
    fireEvent.change(screen.getByLabelText("Placement date"), { target: { value: "2026-11-06" } });
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    fireEvent.change(screen.getByLabelText("House / pen"), { target: { value: "house-1" } });
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    fireEvent.change(screen.getByLabelText("Initial birds"), { target: { value: "250" } });
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    fireEvent.change(screen.getByLabelText("Purchase information"), {
      target: { value: "EXISTING_STOCK" },
    });
    expect(screen.queryByLabelText("Purchase cost (₦)")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    fireEvent.click(screen.getByRole("button", { name: "Create batch" }));
    expect(await screen.findByText(/The batch creation result is unknown/)).toBeInTheDocument();
    expect(screen.getByLabelText("Initial birds")).toHaveValue("250");
    fireEvent.click(screen.getByRole("button", { name: "Create batch" }));

    await waitFor(() => expect(batchApi.create).toHaveBeenCalledTimes(2));
    expect(createBatchRequest.mock.calls[0][1]).toBe(createBatchRequest.mock.calls[1][1]);
    await waitFor(() => expect(batchApi.create).toHaveBeenCalledWith({
      type: "LAYER", placementDate: "2026-11-06", houseId: "house-1",
      initialBirdCount: 250, supplierId: null,
      purchaseCostRecorded: false, purchaseCostMinor: null, populationCountStatus: "ESTIMATED",
    }, expect.any(String)));
  });

  it("completes batch creation when post-commit draft cleanup fails", async () => {
    mockFarmApis();
    vi.spyOn(farmApi, "listHouses").mockResolvedValue([
      { id: "house-1", name: "House A", code: "H001", status: "ACTIVE" },
    ]);
    vi.spyOn(batchApi, "create").mockResolvedValue({
      id: "batch-posted", code: "L-2026-009", type: "LAYER",
      placementDate: "2026-11-06", initialBirdCount: 250, status: "ACTIVE",
      purchaseCostMinor: null,
    });
    const saveDraft = vi.fn(async ({ id, form, references, posted }) => ({
      id, form, references, posted, savedAt: "2026-11-17T12:00:00.000Z",
    }));
    const discardDraft = vi.fn().mockRejectedValue(new Error("Draft file is locked."));
    Object.defineProperty(window, "poultryDesktop", {
      configurable: true,
      value: { listDrafts: vi.fn().mockResolvedValue({}), saveDraft, discardDraft },
    });

    render(<App />);
    await screen.findByRole("heading", { name: "Farm dashboard" });
    fireEvent.click(within(screen.getByRole("navigation", { name: "Main navigation" }))
      .getByRole("button", { name: "Flocks" }));
    fireEvent.click(await screen.findByRole("button", { name: "Batches & bird costs" }));
    fireEvent.click(await screen.findByRole("button", { name: "Register batch" }));
    fireEvent.change(screen.getByLabelText("Placement date"), { target: { value: "2026-11-06" } });
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    fireEvent.change(screen.getByLabelText("House / pen"), { target: { value: "house-1" } });
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    fireEvent.change(screen.getByLabelText("Initial birds"), { target: { value: "250" } });
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    fireEvent.change(screen.getByLabelText("Purchase information"), { target: { value: "EXISTING_STOCK" } });
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    fireEvent.click(screen.getByRole("button", { name: "Create batch" }));

    expect(await screen.findByRole("cell", { name: "L-2026-009" })).toBeInTheDocument();
    expect(batchApi.create).toHaveBeenCalledOnce();
    expect(saveDraft).toHaveBeenCalledWith(expect.objectContaining({ id: "batch", posted: true }));
    expect(discardDraft).toHaveBeenCalledOnce();
    expect(await screen.findByText(/transaction was recorded successfully, but its draft could not be cleared/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Register batch" })).toBeInTheDocument();
  });

  it("keeps the normal dashboard when zero metrics belong to a farm with setup records", async () => {
    mockFarmApis({
      currentBatches: [],
      dashboardValue: {
        asOf: "2026-10-26",
        totalBirds: 0,
        layerBirds: 0,
        broilerBirds: 0,
        activeBatches: 0,
        mortality: 0,
        eggsGood: 0,
        revenueMinor: 0,
        expensesMinor: 0,
        profitMinor: 0,
        inventoryAlerts: 0,
        feedSummary: { typeCount: 0, remainingQuantityMilli: 0, remainingCostMinor: 0, consumedCostMinor: 0 },
      },
    });
    vi.spyOn(farmApi, "listHouses").mockResolvedValue([
      { id: "house-1", name: "House 1", code: "H1", status: "ACTIVE" },
    ]);

    render(<App />);

    expect(await screen.findByText("Total birds")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Your farm is ready to be set up" })).not.toBeInTheDocument();
  });

  it("renders readable audit timestamps and labels, including unknown values", async () => {
    mockFarmApis();
    vi.mocked(auditApi.list).mockResolvedValue([
      {
        id: "audit-farm-created",
        occurredAt: "2026-10-26T08:21:44.123456789Z",
        action: "CREATE",
        entityType: "FARM",
        reason: null,
      },
      {
        id: "audit-unknown",
        occurredAt: "not-a-timestamp",
        action: "UNRECOGNIZED_ACTION",
        entityType: "NEW_ENTITY_KIND",
        reason: " ",
      },
    ]);

    render(<App />);

    await waitFor(() => expect(screen.getByRole("heading", { name: "Recent audit activity" })).toBeInTheDocument());
    expect(screen.getByText("26 Oct 2026, 09:21:44")).toBeInTheDocument();
    expect(screen.getByText("Created")).toBeInTheDocument();
    expect(screen.getByText("Farm")).toBeInTheDocument();
    expect(screen.getByText("Unknown time")).toBeInTheDocument();
    expect(screen.getByText("Unrecognized Action")).toBeInTheDocument();
    expect(screen.getByText("New Entity Kind")).toBeInTheDocument();
    const unknownAuditRow = screen.getByText("Unrecognized Action").closest("tr");
    expect(unknownAuditRow).not.toBeNull();
    expect(within(unknownAuditRow).getByText("—")).toBeInTheDocument();
  });

  it("renders actionable backend attention items in the persistent attention panel", async () => {
    mockFarmApis();
    vi.mocked(attentionApi.list).mockResolvedValue([{
      type: "LOW_FEED_STOCK",
      severity: "WARNING",
      title: "Low feed stock",
      message: "Layer Mash has about 2.0 days of stock.",
      feedTypeId: "feed-layer-mash",
      affectedMetric: "Feed",
      detectedAt: "2026-11-11",
      ruleDescription: "Feed stock cover is 3 days or less at the recent usage rate.",
      thresholdContext: "Warning at 3 days of cover or less.",
      suggestedAction: "Review feed stock and arrange a purchase if required."
    }]);

    render(<App />);

    await waitFor(() => expect(screen.getByRole("complementary", { name: "Farm attention panel" })).toBeInTheDocument());
    expect(await screen.findByText("Low feed stock")).toBeInTheDocument();
    expect(screen.getByText("Layer Mash has about 2.0 days of stock.")).toBeInTheDocument();
    expect(screen.getAllByText("Feed").length).toBeGreaterThan(0);
  });

  it("opens a missing daily-record alert with batch and date prefilled", async () => {
    mockFarmApis({ currentBatches: batches });
    vi.mocked(attentionApi.list).mockResolvedValue([{
      type: "MISSING_DAILY_RECORD",
      severity: "WARNING",
      title: "Missing daily record",
      message: "No daily record has been entered for L-2026-001 for 2026-10-25.",
      batchId: "layer-1",
      batchCode: "L-2026-001",
      date: "2026-10-25",
    }]);

    render(<App />);

    const alert = await screen.findByRole("button", { name: /Missing daily record.*Open related record/ });
    fireEvent.click(alert);

    await waitFor(() => expect(window.location.hash).toBe(
      "#daily-work/daily-record/batchId=layer-1/date=2026-10-25"
    ));
    const dailyRecordDialog = await screen.findByRole("dialog", { name: "Daily record" });
    expect(within(dailyRecordDialog).getByLabelText("Batch")).toHaveValue("layer-1");
    expect(within(dailyRecordDialog).getByLabelText("Date")).toHaveValue("2026-10-25");
  });

  it("preserves a contextual batch when opening an alert route directly", async () => {
    mockFarmApis({ currentBatches: batches });
    window.location.hash = "#flocks/batch-dashboard/batchId=broiler-1";

    render(<App />);

    await waitFor(() => {
      expect(screen.getByLabelText("Batch dashboard")).toHaveValue("broiler-1");
    });
  });

  it("omits alerts without required context from the actionable attention panel", async () => {
    mockFarmApis();
    vi.mocked(attentionApi.list).mockResolvedValue([{
      type: "LOW_FEED_STOCK",
      severity: "WARNING",
      title: "Low feed stock",
      message: "Layer Mash has low stock.",
      item: "Layer Mash",
    }]);

    render(<App />);

    await waitFor(() => expect(screen.getByRole("complementary", { name: "Farm attention panel" })).toBeInTheDocument());
    expect(screen.queryByText("Low feed stock")).not.toBeInTheDocument();
  });

  it("renders an em dash for undefined backend metrics", async () => {
    mockFarmApis({
      dashboardValue: {
        asOf: "2026-10-03",
        totalBirds: 5000,
        layerBirds: 3000,
        broilerBirds: 2000,
        activeBatches: 2,
        mortality: 83,
        eggsGood: 875,
        revenueMinor: null,
        expensesMinor: 70000,
        profitMinor: null,
        inventoryAlerts: 0,
        feedSummary: {
          typeCount: 0,
          remainingQuantityMilli: null,
          remainingCostMinor: null,
          consumedCostMinor: null,
        },
      },
    });

    render(<App />);

    await waitFor(() => expect(screen.getByRole("heading", { name: "Farm dashboard" })).toBeInTheDocument());
    await waitFor(() => expect(screen.getAllByText("—").length).toBeGreaterThan(0));
  });

  it("shows a backend error state when dashboard loading fails", async () => {
    mockFarmApis();
    vi.mocked(dashboardApi.farm).mockRejectedValue(new Error("Dashboard service unavailable"));

    render(<App />);

    await waitFor(() => expect(screen.getByText("Dashboard service unavailable")).toBeInTheDocument());
  });

  it("exposes layer and broiler features for the matching batch type", async () => {
    mockFarmApis({ currentBatches: batches });

    render(<App />);

    await waitFor(() => expect(screen.getByRole("heading", { name: "Farm dashboard" })).toBeInTheDocument());
    fireEvent.click(within(screen.getByRole("navigation", { name: "Main navigation" })).getByRole("button", { name: "Production" }));
    await waitFor(() => expect(screen.getByRole("option", { name: "Select a layer batch" })).toBeInTheDocument());

    const eggBatch = screen.getByRole("option", { name: "Select a layer batch" }).parentElement;
    fireEvent.change(eggBatch, { target: { value: "layer-1" } });
    await waitFor(() => expect(screen.getByRole("heading", { name: "Record egg production" })).toBeInTheDocument());
    expect(within(eggBatch).getByRole("option", { name: "L-2026-001" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Weight & growth" }));
    await waitFor(() => expect(screen.getByRole("option", { name: "Select a batch" })).toBeInTheDocument());
    const broilerBatch = screen.getByRole("option", { name: "Select a batch" }).parentElement;
    expect(screen.getByRole("combobox", { name: "Meat-production batch" })).toBe(broilerBatch);
    expect(screen.queryByRole("heading", { name: "Meat-production batch" })).not.toBeInTheDocument();
    fireEvent.change(broilerBatch, { target: { value: "broiler-1" } });
    await waitFor(() => expect(screen.getByRole("heading", { name: "Record weight" })).toBeInTheDocument());
    expect(within(broilerBatch).getByRole("option", { name: /B-2026-001/ })).toBeInTheDocument();
  });

  it("switches the batch dashboard and requests the selected batch", async () => {
    mockFarmApis({ currentBatches: batches });
    vi.mocked(dashboardApi.batch).mockImplementation(async id => ({
      batch: { type: id === "layer-1" ? "LAYER" : "BROILER", status: "ACTIVE" },
      population: { initialBirds: id === "layer-1" ? 3000 : 2000, currentBirds: 2990, mortality: 10, culling: 0, sold: 0 },
      feed: { consumedQuantityMilli: 10000, feedCostMinor: 50000 },
      expensesMinor: 10000,
      revenueMinor: 0,
      profitMinor: -10000,
      eggInventory: id === "layer-1" ? { goodCollected: 100, cracked: 2, goodRemaining: 100 } : null,
      eggQuality: id === "layer-1" ? { goodRatePercent: 98 } : null,
      attention: 0,
      broilerGrowth: id === "broiler-1" ? { currentAverageWeightKg: 1.2, liveWeightGainKg: 0.4, fcr: 2 } : null,
      broilerSales: [],
    }));

    render(<App />);

    fireEvent.click(await screen.findByRole("button", { name: "Flocks" }));
    await waitFor(() => expect(screen.getByRole("combobox", { name: "Batch dashboard" })).toBeInTheDocument());

    fireEvent.change(screen.getByRole("combobox", { name: "Batch dashboard" }), { target: { value: "broiler-1" } });

    await waitFor(() => expect(dashboardApi.batch).toHaveBeenLastCalledWith("broiler-1"));
    expect(screen.getByRole("option", { name: /B-2026-001 · Broiler/ })).toBeInTheDocument();
    expect(localStorage.getItem("grantino:lastBatchId")).toBe("broiler-1");
  });
  it("routes global quick actions to validated forms with the last-used batch context", async () => {
    mockFarmApis({ currentBatches: batches });
    vi.mocked(feedApi.listTypes).mockResolvedValue([
      { id: "feed-layer", name: "Layer mash", unit: "bag", applicableType: "LAYER", applicableTypes: ["LAYER"], status: "ACTIVE" },
      { id: "feed-broiler", name: "Broiler starter", unit: "bag", applicableType: "BROILER", applicableTypes: ["BROILER"], status: "ACTIVE" },
    ]);
    vi.mocked(feedApi.inventory).mockResolvedValue([
      { feedTypeId: "feed-layer", remainingQuantityMilli: 5000, unit: "bag" },
    ]);
    render(<App />);
    await screen.findByRole("heading", { name: "Farm dashboard" });

    const dashboardNav = () => fireEvent.click(within(screen.getByRole("navigation", { name: "Main navigation" })).getByRole("button", { name: "Dashboard" }));
    const chooseQuickAction = async label => {
      fireEvent.click(await screen.findByRole("button", { name: /Quick actions/ }));
      const menu = await screen.findByRole("dialog", { name: "Quick actions" });
      fireEvent.click(await within(menu).findByRole("button", { name: label }));
    };

    await chooseQuickAction(/^Mortality/);
    expect(window.location.hash).toContain("daily-work/mortality");
    const mortalityDialog = await screen.findByRole("dialog", { name: "Record mortality" });
    expect(within(mortalityDialog).getByRole("combobox", { name: "Batch" })).toHaveValue("layer-1");
    fireEvent.click(within(mortalityDialog).getByRole("button", { name: "Close dialog" }));

    dashboardNav();
    await chooseQuickAction(/^Egg collection/);
    expect(window.location.hash).toContain("production/eggs");
    expect(await screen.findByRole("combobox", { name: "Layer batch" })).toHaveValue("layer-1");
    fireEvent.click(await screen.findByRole("button", { name: "Record collection" }));
    expect(await screen.findByRole("dialog", { name: "Egg collection" })).toBeInTheDocument();

    dashboardNav();
    await chooseQuickAction(/^Feed usage/);
    expect(window.location.hash).toContain("feed-stock/feed");
    const feedUsageDialog = await screen.findByRole("dialog", { name: "Record feed usage" });
    expect(within(feedUsageDialog).getByRole("combobox", { name: "Feed type" })).toHaveValue("feed-layer");
    fireEvent.click(within(feedUsageDialog).getByRole("button", { name: "Close dialog" }));

    dashboardNav();
    fireEvent.click(await screen.findByRole("button", { name: "Daily Work" }));
    fireEvent.click(await screen.findByRole("button", { name: "Save daily notes" }));
    const dailyRecordDialog = await screen.findByRole("dialog", { name: "Daily record" });
    expect(within(dailyRecordDialog).getByRole("combobox", { name: "Batch" })).toHaveValue("layer-1");
    fireEvent.click(within(dailyRecordDialog).getByRole("button", { name: "Close dialog" }));

    dashboardNav();
    await chooseQuickAction(/^Sale/);
    expect(window.location.hash).toContain("production/eggs");
    expect(await screen.findByRole("combobox", { name: "Layer batch" })).toHaveValue("layer-1");

    dashboardNav();
    await chooseQuickAction(/^Expense/);
    expect(window.location.hash).toContain("sales-money/expenses");
    fireEvent.click(await screen.findByRole("button", { name: "Record expense" }));
    fireEvent.click(await screen.findByText("Batch allocation"));
    expect(await screen.findByLabelText(/Batch association/)).toHaveValue("layer-1");
  });

  it("preserves unsaved farm form input while retrying after a backend outage", async () => {
    mockFarmApis();
    render(<App />);

    await waitFor(() => expect(screen.getByRole("heading", { name: "Farm dashboard" })).toBeInTheDocument());
    fireEvent.click(within(screen.getByRole("navigation", { name: "Main navigation" })).getByRole("button", { name: "Settings" }));

    const farmName = await screen.findByLabelText("Farm name");
    fireEvent.change(farmName, { target: { value: "Unsaved recovery test" } });
    fireEvent(window, new Event("pomas:backend-unavailable"));

    const retryButton = await screen.findByRole("button", { name: "Retry connection" });
    fireEvent.click(retryButton);

    await waitFor(() => expect(screen.queryByRole("button", { name: "Retry connection" })).not.toBeInTheDocument());
    expect(screen.getByLabelText("Farm name")).toHaveValue("Unsaved recovery test");
  });


  it("shows first-run guidance for a farm with no setup records", async () => {
    mockFarmApis({
      currentBatches: [],
      dashboardValue: {
        asOf: "2026-10-03", totalBirds: 0, layerBirds: 0, broilerBirds: 0,
        activeBatches: 0, mortality: 0, eggsGood: 0, revenueMinor: 0,
        expensesMinor: 0, profitMinor: 0, inventoryAlerts: 0,
        feedSummary: { typeCount: 0, remainingQuantityMilli: 0, remainingCostMinor: 0, consumedCostMinor: 0 },
      },
    });
    render(<App />);
    expect(await screen.findByRole("heading", { name: "Your farm is ready to be set up" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Dismiss getting-started guidance" })).toBeInTheDocument();
  });

  it("keeps the getting-started checklist visible for a partially configured farm", async () => {
    mockFarmApis({ currentBatches: [batches[0]] });
    vi.spyOn(farmApi, "listHouses").mockResolvedValue([{ id: "house-1", name: "House 1" }]);
    render(<App />);
    expect(await screen.findByRole("heading", { name: "Finish setting up your farm" })).toBeInTheDocument();
    expect(screen.getByText("Create a house or pen")).toBeInTheDocument();
    expect(screen.getByText("Open a batch")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Configure feed" })).toBeInTheDocument();
    expect(screen.getByText("Record a feed purchase")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Record purchase" }));
    expect(await screen.findByRole("heading", { name: "Feed purchase" })).toBeInTheDocument();
  });

  it("hides the getting-started checklist when all setup tasks have saved data", async () => {
    mockFarmApis({ currentBatches: [batches[0]] });
    vi.spyOn(farmApi, "listHouses").mockResolvedValue([{ id: "house-1", name: "House 1" }]);
    vi.spyOn(feedApi, "listTypes").mockResolvedValue([{ id: "feed-1", name: "Starter feed" }]);
    vi.spyOn(inventoryApi, "listItems").mockResolvedValue([{ id: "stock-1", name: "Disinfectant" }]);
    vi.spyOn(feedApi, "inventory").mockResolvedValue([{ feedTypeId: "feed-1", purchasedQuantityMilli: 2500 }]);
    render(<App />);
    await waitFor(() => expect(screen.getByRole("heading", { name: "Farm dashboard" })).toBeInTheDocument());
    expect(screen.queryByRole("heading", { name: "Finish setting up your farm" })).not.toBeInTheDocument();
  });

  it("remembers when the user dismisses getting-started guidance", async () => {
    mockFarmApis({ currentBatches: [batches[0]] });
    vi.spyOn(farmApi, "listHouses").mockResolvedValue([{ id: "house-1", name: "House 1" }]);
    render(<App />);
    fireEvent.click(await screen.findByRole("button", { name: "Dismiss" }));
    expect(localStorage.getItem("pomas:getting-started-dismissed")).toBe("true");
    expect(screen.queryByRole("heading", { name: "Finish setting up your farm" })).not.toBeInTheDocument();
  });


  it("displays dashboard egg production as crates using the configured crate size", async () => {
    mockFarmApis();
    render(<App />);

    await screen.findByText("Good eggs");
    expect(screen.getByText("29 crates / 5 loose eggs")).toBeInTheDocument();
    expect(screen.queryByText("875")).not.toBeInTheDocument();
  });

  it("opens a contextual quick action and preselects the active batch in the existing form", async () => {
    mockFarmApis({ currentBatches: [batches[0]] });
    render(<App />);

    fireEvent.click(await screen.findByRole("button", { name: /Quick actions/ }));
    const quickActionsDialog = await screen.findByRole("dialog", { name: "Quick actions" });
    fireEvent.click(await within(quickActionsDialog).findByRole("button", { name: "Mortality Record birds that died" }));

    expect(window.location.hash).toBe("#daily-work/mortality/batchId=layer-1");
    const mortalityDialog = await screen.findByRole("dialog", { name: "Record mortality" });
    expect(within(mortalityDialog).getByLabelText("Batch")).toHaveValue("layer-1");
  });

  it("does not trust a closed batch in a quick action route", async () => {
    window.location.hash = "#daily-work/mortality/batchId=closed-1";
    mockFarmApis({
      currentBatches: [
        { ...batches[0], id: "closed-1", status: "SOLD" },
        batches[1],
      ],
    });
    render(<App />);

    const mortalityDialog = await screen.findByRole("dialog", { name: "Record mortality" });
    expect(within(mortalityDialog).getByLabelText("Batch")).toHaveValue("broiler-1");
  });

});

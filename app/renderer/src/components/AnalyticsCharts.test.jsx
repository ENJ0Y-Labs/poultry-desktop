import { createElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { dailyApi } from "../services/api.js";
import {
  buildDailyFeedConsumptionData,
  DailyOperationsAnalytics,
  ProductionDistributionCharts,
  DashboardAnalyticsCharts,
  FinancialAnalytics,
  FlockAnalytics,
  InventoryAnalytics,
  getChartSeriesColor,
  getFlockDistributionColor,
  formatChartNumber,
} from "./AnalyticsCharts.jsx";

vi.mock("recharts", () => {
  const passthrough = ({ children }) => <div>{children}</div>;
  return {
    Area: ({ name, stroke, fill }) => <div data-testid="area-series" data-name={name} data-stroke={stroke} data-fill={fill} />,
    AreaChart: passthrough,
    Bar: ({ name, fill }) => <div data-testid="bar-series" data-name={name} data-fill={fill} />,
    BarChart: ({ children }) => <div data-testid="bar-chart">{children}</div>,
    CartesianGrid: passthrough,
    Cell: passthrough,
    Legend: passthrough,
    Line: ({ name, stroke, strokeWidth, activeDot }) => (
      <div data-testid="line-series" data-name={name} data-stroke={stroke} data-stroke-width={strokeWidth} data-active-dot={activeDot?.r} />
    ),
    LineChart: ({ children }) => <div data-testid="line-chart">{children}</div>,
    Pie: passthrough,
    PieChart: passthrough,
    ResponsiveContainer: passthrough,
    Scatter: passthrough,
    ScatterChart: passthrough,
    Tooltip: ({ content }) => <div data-testid="recharts-tooltip" data-content-component={content?.type?.name || "default"} />,
    XAxis: passthrough,
    YAxis: passthrough,
  };
});

vi.mock("../services/api.js", () => ({
  dailyApi: { list: vi.fn() },
  reportApi: { farm: vi.fn() },
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("chart series colors", () => {
  it("assigns a distinct color to every dynamic series beyond the fixed six-color palette", () => {
    const colors = Array.from({ length: 32 }, (_, index) => getChartSeriesColor(index));

    expect(new Set(colors).size).toBe(colors.length);
  });

  it("keeps the flock distribution color export aligned with the shared chart palette", () => {
    expect(getFlockDistributionColor(0)).toBe(getChartSeriesColor(0));
    expect(getFlockDistributionColor(23)).toBe(getChartSeriesColor(23));
  });

  it("returns a valid HSL color for the first series", () => {
    expect(getChartSeriesColor(0)).toBe("hsl(0.000 68% 52%)");
  });
});


describe("legend series colour uniqueness", () => {
  it("uses distinct colours for Revenue and Expenses", () => {
    render(createElement(FinancialAnalytics, {
      sales: [{ saleDate: "2026-12-01", totalAmountMinor: 120000 }],
      expenses: [{ occurredDate: "2026-12-01", amountMinor: 45000, category: "Feed" }],
      dateRange: { from: "2026-12-01", to: "2026-12-07" },
      batches: [],
      houses: [],
      formatMoney: value => "NGN " + value,
      currency: "NGN",
    }));
    const series = screen.getAllByTestId("bar-series");
    expect(series.map(item => item.dataset.name)).toEqual(["Revenue", "Expenses"]);
    expect(new Set(series.map(item => item.dataset.fill)).size).toBe(2);
  });

  it("uses seven distinct colours in the batch population and outcomes chart", () => {
    render(createElement(FlockAnalytics, {
      populationRows: [{
        batch: { code: "L-001", houseId: "house-1" },
        population: {
          currentBirds: 80, mortality: 2, culling: 1, sold: 4,
          transfersIn: 3, transfersOut: 2, initialBirds: 86,
        },
      }],
      houses: [{ id: "house-1", name: "House 1", status: "ACTIVE" }],
      formatCount: String,
    }));
    const batchOutcomeChart = screen.getAllByTestId("bar-chart")[0];
    const series = within(batchOutcomeChart).getAllByTestId("bar-series");
    expect(series).toHaveLength(7);
    expect(new Set(series.map(item => item.dataset.fill)).size).toBe(7);
  });

  it("uses distinct colours for all stock-movement legend entries", () => {
    render(createElement(InventoryAnalytics, {
      items: [{ id: "item-1", name: "Layer mash", quantityOnHand: 12, unit: "bags", status: "ACTIVE" }],
      movements: [
        { inventoryItemId: "item-1", movementDate: "2026-12-01", movementType: "RECEIVE", quantity: 10 },
        { inventoryItemId: "item-1", movementDate: "2026-12-02", movementType: "ISSUE", quantity: 2 },
        { inventoryItemId: "item-1", movementDate: "2026-12-03", movementType: "WASTE", quantity: 1 },
      ],
      selectedItemId: "item-1",
      dateRange: { from: "2026-12-01", to: "2026-12-07" },
      setDateRange: vi.fn(),
      timezone: "Africa/Lagos",
      dateFormat: "DD/MM/YYYY",
    }));
    const series = [
      ...screen.getAllByTestId("area-series"),
      ...screen.getAllByTestId("line-series"),
    ];
    expect(series).toHaveLength(4);
    expect(new Set(series.map(item => item.dataset.stroke)).size).toBe(4);
  });

  it("uses distinct colours for good and cracked egg series", () => {
    render(createElement(ProductionDistributionCharts, {
      batch: { type: "LAYER", placementDate: "2026-01-01" },
      eggCollections: [{ recordDate: "2026-12-01", good: 120, cracked: 4 }],
      dateRange: { from: "2026-12-01", to: "2026-12-07" },
    }));
    const series = screen.getAllByTestId("bar-series");
    expect(series).toHaveLength(2);
    expect(new Set(series.map(item => item.dataset.fill)).size).toBe(2);
  });
});

describe("buildDailyFeedConsumptionData", () => {
  it("returns each day's feed usage instead of a cumulative running total", () => {
    const rows = [
      { date: "2026-12-01", feed: [{ feedTypeId: "layer-mash", quantity: 2 }] },
      { date: "2026-12-02", feed: [{ feedTypeId: "layer-mash", quantity: 3 }] },
      { date: "2026-12-03", feed: [{ feedTypeId: "layer-mash", quantity: 1 }] },
    ];

    expect(buildDailyFeedConsumptionData(rows, "layer-mash")).toEqual([
      { date: "2026-12-01", quantity: 2 },
      { date: "2026-12-02", quantity: 3 },
      { date: "2026-12-03", quantity: 1 },
    ]);
  });

  it("aggregates multiple entries for the same feed type and date", () => {
    const rows = [{
      date: "2026-12-01",
      feed: [
        { feedTypeId: "layer-mash", quantity: 2 },
        { feedTypeId: "layer-mash", quantity: 1 },
        { feedTypeId: "broiler-feed", quantity: 5 },
      ],
    }];

    expect(buildDailyFeedConsumptionData(rows, "layer-mash")).toEqual([
      { date: "2026-12-01", quantity: 3 },
    ]);
  });

  it("does not combine different feed types or invent dates without usage", () => {
    const rows = [
      { date: "2026-12-01", feed: [{ feedTypeId: "layer-mash", quantity: 2 }] },
      { date: "2026-12-03", feed: [{ feedTypeId: "broiler-feed", quantity: 5 }] },
    ];

    expect(buildDailyFeedConsumptionData(rows, "layer-mash")).toEqual([
      { date: "2026-12-01", quantity: 2 },
    ]);
  });
});

describe("DailyOperationsAnalytics mortality chart", () => {
  it("keeps all eight selectable batch legend colours distinct", async () => {
    const batches = Array.from({ length: 8 }, (_, index) => ({
      id: `batch-${index + 1}`,
      code: `B-${index + 1}`,
    }));
    dailyApi.list.mockImplementation(async () => [{
      date: "2026-12-01",
      feed: [],
      mortality: 1,
    }]);

    render(createElement(DailyOperationsAnalytics, {
      batches,
      initialBatchId: "batch-1",
      dateRange: { from: "2026-12-01", to: "2026-12-07", preset: "custom" },
      setDateRange: vi.fn(),
      timezone: "Africa/Lagos",
      dateFormat: "DD/MM/YYYY",
    }));

    batches.forEach(batch => fireEvent.click(screen.getByLabelText(batch.code)));

    await waitFor(() => {
      const mortalitySeries = screen.getAllByTestId("line-series")
        .filter(series => batches.some(batch => batch.code === series.dataset.name));
      expect(mortalitySeries).toHaveLength(8);
      expect(new Set(mortalitySeries.map(series => series.dataset.stroke)).size).toBe(8);
    });
  });
});

describe("DailyOperationsAnalytics feed chart", () => {
  it("places Reporting period above the two operational charts in a T-shaped layout", async () => {
    dailyApi.list.mockResolvedValue([{
      date: "2026-12-01",
      feed: [{ feedTypeId: "layer-mash", feedTypeName: "Layer mash", unit: "kg", quantity: 2.5 }],
      mortality: 1,
    }]);

    const { container } = render(createElement(DailyOperationsAnalytics, {
      batches: [{ id: "batch-1", code: "L-001" }],
      initialBatchId: "batch-1",
      dateRange: { from: "2026-12-01", to: "2026-12-07", preset: "custom" },
      setDateRange: vi.fn(),
      timezone: "Africa/Lagos",
      dateFormat: "DD/MM/YYYY",
    }));

    expect(await screen.findByRole("heading", { name: "Reporting period" })).toBeInTheDocument();
    const layout = container.querySelector(".analytics-t-layout");
    expect(layout).not.toBeNull();
    expect(layout.children).toHaveLength(3);
    expect(layout.children[0]).toHaveClass("analytics-report-period");
    expect(layout.children[0].querySelector(".date-range-filter")).not.toBeNull();
    expect([...layout.children].slice(1).map(panel => panel.querySelector("h3")?.textContent)).toEqual([
      "Daily feed consumption",
      "Mortality trends",
    ]);
  });

  it("renders daily feed consumption as a line chart using the Mortality Trends line styling", async () => {
    dailyApi.list.mockResolvedValue([{
      date: "2026-12-01",
      feed: [{ feedTypeId: "layer-mash", feedTypeName: "Layer mash", unit: "kg", quantity: 2.5 }],
      mortality: 0,
    }]);

    render(createElement(DailyOperationsAnalytics, {
      batches: [{ id: "batch-1", code: "L-001" }],
      initialBatchId: "batch-1",
      dateRange: { from: "2026-12-01", to: "2026-12-07", preset: "custom" },
      setDateRange: vi.fn(),
      timezone: "Africa/Lagos",
      dateFormat: "DD/MM/YYYY",
    }));

    expect(await screen.findByTestId("line-chart")).toBeInTheDocument();
    expect(screen.queryByTestId("bar-chart")).not.toBeInTheDocument();
    expect(screen.getByTestId("line-series")).toHaveAttribute("data-stroke-width", "2");
    expect(screen.getByTestId("line-series")).toHaveAttribute("data-active-dot", "4");
  });
});


describe("formatChartNumber", () => {
  it("groups thousands and preserves useful decimal precision", () => {
    expect(formatChartNumber(1234567)).toBe("1,234,567");
    expect(formatChartNumber(1234.5678)).toBe("1,234.568");
    expect(formatChartNumber(-12345.5)).toBe("-12,345.5");
    expect(formatChartNumber(null)).toBe("—");
  });

  it("ignores the Recharts tooltip payload passed as the second formatter argument", () => {
    expect(formatChartNumber(1234.5678, { dataKey: "weight", name: "Average weight" })).toBe("1,234.568");
  });

  it.each([-1, 101, 1.5, Number.NaN, Number.POSITIVE_INFINITY])(
    "falls back to safe precision when the requested digits are invalid (%s)",
    digits => {
      expect(() => formatChartNumber(1234.5678, digits)).not.toThrow();
      expect(formatChartNumber(1234.5678, digits)).toBe("1,234.568");
    }
  );

  it("supports valid precision values at the Intl boundaries", () => {
    expect(formatChartNumber(1234.5678, 0)).toBe("1,235");
    expect(formatChartNumber(1234.5678, 100)).toBe("1,234.5678");
  });
});


describe("DashboardAnalyticsCharts empty financial data", () => {
  const props = {
    farm: { timezone: "Africa/Lagos", currency: "NGN" },
    dashboard: {},
    batches: [],
    houses: [],
  };

  it("shows an empty state instead of a zero revenue line when no sales exist", async () => {
    const { reportApi } = await import("../services/api.js");
    reportApi.farm.mockResolvedValue({ sales: [], expenses: [], birdPopulation: [] });
    render(createElement(DashboardAnalyticsCharts, props));
    expect(await screen.findByText("No recorded revenue activity exists in this period.")).toBeInTheDocument();
    expect(screen.queryByTestId("line-chart")).not.toBeInTheDocument();
  });

  it("shows the revenue line when a non-zero sale is recorded", async () => {
    const { reportApi } = await import("../services/api.js");
    reportApi.farm.mockResolvedValue({
      sales: [{ saleDate: "2026-12-01", totalAmountMinor: 250000 }],
      expenses: [],
      birdPopulation: [],
    });
    render(createElement(DashboardAnalyticsCharts, props));
    expect(await screen.findByTestId("line-chart")).toBeInTheDocument();
    expect(screen.queryByText("No recorded revenue activity exists in this period.")).not.toBeInTheDocument();
  });

  it("treats zero-value records as empty for the selected financial metric", async () => {
    const { reportApi } = await import("../services/api.js");
    reportApi.farm.mockResolvedValue({
      sales: [{ saleDate: "2026-12-01", totalAmountMinor: 0 }],
      expenses: [{ occurredDate: "2026-12-01", amountMinor: 0 }],
      birdPopulation: [],
    });
    render(createElement(DashboardAnalyticsCharts, props));
    expect(await screen.findByText("No recorded revenue activity exists in this period.")).toBeInTheDocument();
    expect(screen.queryByTestId("line-chart")).not.toBeInTheDocument();
  });
});

describe("FinancialAnalytics empty data", () => {
  it("does not plot zero-value sales and expenses as financial activity", () => {
    render(createElement(FinancialAnalytics, {
      sales: [{ saleDate: "2026-12-01", totalAmountMinor: 0 }],
      expenses: [{ occurredDate: "2026-12-01", amountMinor: 0, category: "Feed" }],
      dateRange: { from: "2026-12-01", to: "2026-12-07" },
      batches: [],
      houses: [],
      formatMoney: value => "NGN " + value,
      currency: "NGN",
    }));
    expect(screen.getByText("No meaningful sales or expense amounts were recorded in this period.")).toBeInTheDocument();
    expect(screen.getByText("No meaningful expense amounts were recorded in this period.")).toBeInTheDocument();
    expect(screen.getByText("No meaningful financial amounts were recorded in this period.")).toBeInTheDocument();
  });
});

describe("ProductionDistributionCharts theme-aware tooltips", () => {
  it("uses the shared application-themed tooltip for scatter and weight-band charts", () => {
    render(createElement(ProductionDistributionCharts, {
      batch: { type: "BROILER", placementDate: "2026-11-01" },
      weights: [{ recordDate: "2026-12-01", averageWeightKg: 1.25 }],
      dateRange: { from: "2026-11-01", to: "2026-12-31" },
    }));
    const tooltips = screen.getAllByTestId("recharts-tooltip");
    expect(tooltips).toHaveLength(2);
    expect(tooltips.every(tooltip => tooltip.dataset.contentComponent === "ChartTooltip")).toBe(true);
  });
});

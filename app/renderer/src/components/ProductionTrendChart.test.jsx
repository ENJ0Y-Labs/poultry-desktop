import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
// JSX component usage is not counted by the configured core no-unused-vars rule.
// eslint-disable-next-line no-unused-vars
import ProductionTrendChart from "./ProductionTrendChart.jsx";

vi.mock("./AnalyticsCharts.jsx", () => ({
  ChartTooltip: function ChartTooltip() { return null; },
}));

vi.mock("recharts", () => ({
  CartesianGrid: () => null,
  Line: props => <div data-testid="line-series" data-dot-fill={props.dot?.fill} data-dot-stroke={props.dot?.stroke} data-active-dot-fill={props.activeDot?.fill} />,
  LineChart: ({ children }) => <div data-testid="line-chart">{children}</div>,
  ResponsiveContainer: ({ children }) => <div>{children}</div>,
  Tooltip: ({ content }) => <div data-testid="recharts-tooltip" data-content-component={content?.type?.name || ""} />,
  XAxis: () => null,
  YAxis: () => null,
}));

afterEach(() => cleanup());

describe("ProductionTrendChart", () => {
  it("renders accessible metric help alongside the chart title", () => {
    render(
      <ProductionTrendChart
        batchId="batch-1"
        title="Layer HDP%"
        titleHelp={<details><summary>HDP formula help</summary><p>Eggs divided by live birds times 100.</p></details>}
        description="Layer trend"
        unit="percent"
        loadTrend={vi.fn().mockResolvedValue({ points: [] })}
        dateRange={{ from: "2026-10-01", to: "2026-10-02" }}
      />
    );

    expect(screen.getByRole("heading", { name: /Layer HDP%/ })).toBeInTheDocument();
    expect(screen.getByText("HDP formula help")).toBeInTheDocument();
  });
  it("shows loading, then an accessible chart using backend points", async () => {
    const loadTrend = vi.fn().mockResolvedValue({
      from: "2026-10-01",
      to: "2026-10-02",
      points: [
        { date: "2026-10-01", value: 12.5, recorded: true },
        { date: "2026-10-02", value: null, recorded: false },
      ],
    });
    render(<ProductionTrendChart batchId="batch-1" title="Layer HDP%" description="Layer trend" unit="percent" loadTrend={loadTrend} dateRange={{ from: "2026-10-01", to: "2026-10-02" }} />);

    expect(screen.getByRole("status")).toHaveTextContent("Loading layer hdp%");
    expect(await screen.findByRole("img", { name: /Layer HDP% line chart from 2026-10-01 to 2026-10-02/ })).toBeInTheDocument();
    expect(screen.getByTestId("line-chart")).toBeInTheDocument();
    expect(loadTrend).toHaveBeenCalledWith("batch-1", "2026-10-01", "2026-10-02");
  });

  it("reloads the selected batch trend after a relevant successful write event", async () => {
    const loadTrend = vi.fn().mockResolvedValue({
      from: "2026-10-01",
      to: "2026-10-02",
      points: [{ date: "2026-10-01", value: 12.5, recorded: true }],
    });
    render(<ProductionTrendChart batchId="batch-1" title="Layer HDP%" description="Layer trend" unit="percent" loadTrend={loadTrend} dateRange={{ from: "2026-10-01", to: "2026-10-02" }} />);
    await waitFor(() => expect(loadTrend).toHaveBeenCalledTimes(1));

    window.dispatchEvent(new CustomEvent("pomas:data-mutated", {
      detail: { path: "/batches/batch-1/eggs/collections", method: "POST" },
    }));

    await waitFor(() => expect(loadTrend).toHaveBeenCalledTimes(2));

    window.dispatchEvent(new CustomEvent("pomas:data-mutated", {
      detail: { path: "/batches/batch-1/mortality", method: "POST" },
    }));
    await waitFor(() => expect(loadTrend).toHaveBeenCalledTimes(3));
  });


  it("uses the shared themed tooltip and theme-colored HDP data points", async () => {
    const loadTrend = vi.fn().mockResolvedValue({
      from: "2026-10-01",
      to: "2026-10-02",
      points: [{ date: "2026-10-01", value: 85, recorded: true }],
    });
    render(<ProductionTrendChart batchId="batch-1" title="Layer HDP%" description="Layer trend" unit="percent" loadTrend={loadTrend} dateRange={{ from: "2026-10-01", to: "2026-10-02" }} />);

    expect(await screen.findByTestId("line-chart")).toBeInTheDocument();
    expect(screen.getByTestId("recharts-tooltip")).toHaveAttribute("data-content-component", "ChartTooltip");
    expect(screen.getByTestId("line-series")).toHaveAttribute("data-dot-fill", "var(--accent)");
    expect(screen.getByTestId("line-series")).toHaveAttribute("data-dot-stroke", "var(--accent)");
    expect(screen.getByTestId("line-series")).toHaveAttribute("data-active-dot-fill", "var(--accent)");
  });

  it("shows an explicit empty state when all days have missing records", async () => {
    const loadTrend = vi.fn().mockResolvedValue({
      from: "2026-10-01",
      to: "2026-10-02",
      points: [
        { date: "2026-10-01", value: null, recorded: false },
        { date: "2026-10-02", value: null, recorded: false },
      ],
    });
    render(<ProductionTrendChart batchId="batch-1" title="Average weight" description="Broiler trend" unit="kg" loadTrend={loadTrend} dateRange={{ from: "2026-10-01", to: "2026-10-02" }} />);

    expect(await screen.findByText(/No production records in this period/)).toBeInTheDocument();
    expect(screen.queryByTestId("line-chart")).not.toBeInTheDocument();
  });

  it("shows backend failures without crashing the production page", async () => {
    const loadTrend = vi.fn().mockRejectedValue(new Error("Trend endpoint unavailable"));
    render(<ProductionTrendChart batchId="batch-1" title="Layer HDP%" description="Layer trend" unit="percent" loadTrend={loadTrend} dateRange={{ from: "2026-10-01", to: "2026-10-02" }} />);

    expect(await screen.findByRole("alert")).toHaveTextContent("Trend endpoint unavailable");
  });
});

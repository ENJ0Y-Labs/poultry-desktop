import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
// eslint-disable-next-line no-unused-vars -- JSX component usage is not detected by the core rule
import FactoryResetSettings from "./FactoryResetSettings.jsx";
import { factoryResetApi } from "../services/api.js";

vi.mock("../services/api.js", () => ({
  factoryResetApi: {
    status: vi.fn(),
    enrollPin: vi.fn(),
    reset: vi.fn(),
  },
}));

describe("FactoryResetSettings", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    factoryResetApi.status.mockResolvedValue({
      isMainAdministrator: true,
      pinConfigured: false,
      resetAvailable: false,
    });
    factoryResetApi.enrollPin.mockResolvedValue({ pinConfigured: true });
  });

  it("does not render or request reset status for non-administrators", () => {
    render(<FactoryResetSettings userRole="MANAGER" />);
    expect(screen.queryByText("Factory reset")).not.toBeInTheDocument();
    expect(factoryResetApi.status).not.toHaveBeenCalled();
  });

  it("keeps the reset controls hidden for an administrator who is not the Main Administrator", async () => {
    factoryResetApi.status.mockResolvedValue({
      isMainAdministrator: false,
      pinConfigured: false,
      resetAvailable: false,
    });
    render(<FactoryResetSettings userRole="ADMINISTRATOR" />);
    await waitFor(() => expect(factoryResetApi.status).toHaveBeenCalledOnce());
    expect(screen.queryByText("Factory reset")).not.toBeInTheDocument();
  });

  it("requires password and matching six-digit PIN entries before enrollment", async () => {
    render(<FactoryResetSettings userRole="ADMINISTRATOR" />);
    expect(await screen.findByText("Set up the reset security PIN")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Current account password"), { target: { value: "correct-password" } });
    fireEvent.change(screen.getByLabelText("New 6-digit PIN"), { target: { value: "123456" } });
    fireEvent.change(screen.getByLabelText("Confirm 6-digit PIN"), { target: { value: "123456" } });
    fireEvent.click(screen.getByRole("button", { name: "Set security PIN" }));
    await waitFor(() => expect(factoryResetApi.enrollPin).toHaveBeenCalledWith({
      password: "correct-password",
      pin: "123456",
    }));
  });

  it("keeps the destructive action disabled until the exact confirmation phrase is entered", async () => {
    factoryResetApi.status.mockResolvedValue({
      isMainAdministrator: true,
      pinConfigured: true,
      resetAvailable: true,
    });
    render(<FactoryResetSettings userRole="ADMINISTRATOR" />);
    const resetButton = await screen.findByRole("button", { name: "Create backup & reset Pomas" });
    expect(resetButton).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Type RESET POMAS to continue"), { target: { value: "RESET POMAS " } });
    expect(resetButton).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Type RESET POMAS to continue"), { target: { value: "RESET POMAS" } });
    expect(resetButton).toBeEnabled();
  });
});

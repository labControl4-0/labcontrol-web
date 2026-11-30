import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import StaleNotice from "@/components/monitoring/StaleNotice";

describe("StaleNotice", () => {
  it("stays hidden while updates arrive on time", () => {
    render(<StaleNotice updatedAt={Date.now() - 20_000} intervalMs={30_000} failed={false} onRetry={() => {}} />);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("warns when updates are late and offers a retry", () => {
    const onRetry = vi.fn();
    render(<StaleNotice updatedAt={Date.now() - 5 * 60_000} intervalMs={60_000} failed={false} onRetry={onRetry} />);
    expect(screen.getByRole("status")).toHaveTextContent("Updates are late, so these numbers may be out of date.");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("warns right away when the last update failed", () => {
    render(<StaleNotice updatedAt={Date.now() - 5_000} intervalMs={60_000} failed onRetry={() => {}} />);
    expect(screen.getByRole("status")).toHaveTextContent("The last update failed");
  });

  it("says nothing before the first load", () => {
    render(<StaleNotice updatedAt={0} intervalMs={60_000} failed onRetry={() => {}} />);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });
});

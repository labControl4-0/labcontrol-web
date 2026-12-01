import { afterEach, beforeEach, describe, it, expect, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import FullscreenButton from "@/components/FullscreenButton";

// jsdom has no Fullscreen API: emulate the browser, including the event it fires on every change
let fullscreenElement: Element | null = null;
const setFullscreen = (element: Element | null) => {
  fullscreenElement = element;
  document.dispatchEvent(new Event("fullscreenchange"));
};

const enableFullscreenApi = () => {
  Object.defineProperty(document, "fullscreenEnabled", { configurable: true, value: true });
  Object.defineProperty(document, "fullscreenElement", { configurable: true, get: () => fullscreenElement });
  document.documentElement.requestFullscreen = vi.fn(async () => setFullscreen(document.documentElement));
  document.exitFullscreen = vi.fn(async () => setFullscreen(null));
};

describe("FullscreenButton", () => {
  beforeEach(() => {
    fullscreenElement = null;
  });

  afterEach(() => {
    delete (document as { fullscreenEnabled?: boolean }).fullscreenEnabled;
    delete (document as { fullscreenElement?: Element | null }).fullscreenElement;
  });

  it("renders nothing where the browser does not support full screen", () => {
    render(<FullscreenButton />);

    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("enters and leaves full screen", async () => {
    enableFullscreenApi();
    render(<FullscreenButton />);

    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Enter full screen" })));
    expect(document.documentElement.requestFullscreen).toHaveBeenCalledTimes(1);
    const exit = screen.getByRole("button", { name: "Exit full screen" });
    expect(exit).toHaveAttribute("aria-pressed", "true");

    await act(async () => fireEvent.click(exit));
    expect(document.exitFullscreen).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Enter full screen" })).toHaveAttribute("aria-pressed", "false");
  });

  it("follows Esc and F11, which leave full screen without the button", () => {
    enableFullscreenApi();
    render(<FullscreenButton />);

    act(() => setFullscreen(document.documentElement));
    expect(screen.getByRole("button", { name: "Exit full screen" })).toBeInTheDocument();

    act(() => setFullscreen(null));
    expect(screen.getByRole("button", { name: "Enter full screen" })).toBeInTheDocument();
  });

  it("stays put when the browser refuses", async () => {
    enableFullscreenApi();
    document.documentElement.requestFullscreen = vi.fn(async () => {
      throw new TypeError("Permissions check failed");
    });
    render(<FullscreenButton />);

    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Enter full screen" })));

    expect(screen.getByRole("button", { name: "Enter full screen" })).toHaveAttribute("aria-pressed", "false");
  });
});

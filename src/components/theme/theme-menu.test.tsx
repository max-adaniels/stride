import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { axe } from "vitest-axe";

const setTheme = vi.fn();
vi.mock("next-themes", () => ({ useTheme: () => ({ theme: "system", setTheme }) }));
const saveTheme = vi.hoisted(() => vi.fn(async () => ({ ok: true })));
vi.mock("@/app/(app)/settings/theme-action", () => ({ saveTheme }));

import { ThemeMenu } from "./theme-menu";

beforeEach(() => {
  setTheme.mockClear();
  saveTheme.mockClear();
});

describe("ThemeMenu", () => {
  it("is a menu button that opens on click and lists the five themes", async () => {
    render(<ThemeMenu />);
    const button = screen.getByRole("button", { name: "Theme" });
    expect(button).toHaveAttribute("aria-haspopup", "menu");
    expect(button).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(button);
    expect(button).toHaveAttribute("aria-expanded", "true");
    const items = screen.getAllByRole("menuitemradio");
    expect(items.map((i) => i.textContent)).toEqual([
      expect.stringContaining("Calm"),
      expect.stringContaining("Track"),
      expect.stringContaining("Night run"),
      expect.stringContaining("Race day"),
      expect.stringContaining("Trail"),
    ]);
    expect(screen.getByRole("menuitemradio", { name: /Calm/ })).toHaveAttribute(
      "aria-checked",
      "true",
    );
  });

  it("Escape closes the menu and returns focus to the button", async () => {
    render(<ThemeMenu />);
    const button = screen.getByRole("button", { name: "Theme" });
    await userEvent.click(button);
    await waitFor(() => expect(screen.getAllByRole("menuitemradio")[0]).toHaveFocus());
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(button).toHaveFocus();
  });

  it("arrow keys move between themes", async () => {
    render(<ThemeMenu />);
    await userEvent.click(screen.getByRole("button", { name: "Theme" }));
    await waitFor(() => expect(screen.getAllByRole("menuitemradio")[0]).toHaveFocus());
    await userEvent.keyboard("{ArrowDown}");
    expect(screen.getByRole("menuitemradio", { name: /Track/ })).toHaveFocus();
    await userEvent.keyboard("{ArrowUp}{ArrowUp}");
    expect(screen.getByRole("menuitemradio", { name: /Trail/ })).toHaveFocus();
  });

  it("choosing Race day switches and saves it, then closes", async () => {
    render(<ThemeMenu />);
    await userEvent.click(screen.getByRole("button", { name: "Theme" }));
    await userEvent.click(screen.getByRole("menuitemradio", { name: /Race day/ }));
    expect(setTheme).toHaveBeenCalledWith("race");
    await waitFor(() => expect(saveTheme).toHaveBeenCalledWith("race"));
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("choosing Calm uses the system setting", async () => {
    render(<ThemeMenu />);
    await userEvent.click(screen.getByRole("button", { name: "Theme" }));
    await userEvent.click(screen.getByRole("menuitemradio", { name: /Calm/ }));
    expect(setTheme).toHaveBeenCalledWith("system");
  });

  it("has no accessibility violations when open", async () => {
    const { container } = render(<ThemeMenu />);
    await userEvent.click(screen.getByRole("button", { name: "Theme" }));
    expect((await axe(container)).violations).toEqual([]);
  });
});

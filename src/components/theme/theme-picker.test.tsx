import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { axe } from "vitest-axe";
import type { ThemeId } from "@/lib/themes";

const setTheme = vi.hoisted(() => vi.fn());
const resolved = vi.hoisted(() => ({ value: "light" as string | undefined }));
vi.mock("next-themes", () => ({
  useTheme: () => ({ setTheme, resolvedTheme: resolved.value }),
}));

import { ThemePicker } from "./theme-picker";

function Controlled({
  initial = "system",
  onChange = vi.fn(),
}: {
  initial?: ThemeId;
  onChange?: (t: ThemeId) => void;
}) {
  const [value, setValue] = useState<ThemeId>(initial);
  return (
    <form aria-label="Settings">
      <ThemePicker
        value={value}
        onChange={(t) => {
          setValue(t);
          onChange(t);
        }}
      />
    </form>
  );
}

const group = () => screen.getByRole("radiogroup", { name: "Theme" });

describe("ThemePicker", () => {
  it("draws the Calm Auto card light on the server and the first client render, so hydration matches", () => {
    // next-themes knows the system scheme on the client's first render but not on the server.
    resolved.value = "dark";
    const html = renderToString(<ThemePicker value="system" onChange={() => {}} />);
    resolved.value = "light";
    const calm = new DOMParser()
      .parseFromString(html, "text/html")
      .querySelector('[data-theme-card] input[value="system"]')
      ?.closest("[data-theme-card]");
    expect(calm?.getAttribute("data-theme")).toBe("light");
  });

  it("shows the Calm Auto card dark once mounted on a dark device", () => {
    resolved.value = "dark";
    render(<ThemePicker value="system" onChange={() => {}} />);
    resolved.value = "light";
    const calm = screen.getByRole("radio", { name: "Calm" }).closest("[data-theme-card]");
    expect(calm).toHaveAttribute("data-theme", "dark");
  });

  it("offers five themes as radio cards in a group named Theme", () => {
    render(<Controlled />);
    const themes = within(group())
      .getAllByRole("radio")
      .filter((r) => r.getAttribute("name") === "theme");
    expect(themes).toHaveLength(5);
    for (const name of ["Calm", "Track", "Night run", "Race day", "Trail"]) {
      expect(within(group()).getByRole("radio", { name })).toHaveAttribute("name", "theme");
    }
  });

  it("gives each card its own theme for a live preview", () => {
    render(<Controlled />);
    expect(screen.getByRole("radio", { name: "Race day" }).closest("[data-theme]")).toHaveAttribute(
      "data-theme",
      "race",
    );
    expect(screen.getByRole("radio", { name: "Calm" }).closest("[data-theme]")).toHaveAttribute(
      "data-theme",
      "light",
    );
  });

  it("moves the choice with the arrow keys", async () => {
    const onChange = vi.fn();
    render(<Controlled onChange={onChange} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole("radio", { name: "Track" }));
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("radio", { name: "Night run" })).toBeChecked();
    expect(onChange).toHaveBeenLastCalledWith("night");
  });

  it("chooses Race day, previews it and submits theme=race with the form", async () => {
    const onChange = vi.fn();
    setTheme.mockClear();
    render(<Controlled onChange={onChange} />);
    await userEvent.click(screen.getByRole("radio", { name: "Race day" }));
    expect(onChange).toHaveBeenCalledWith("race");
    expect(setTheme).toHaveBeenCalledWith("race");
    const data = new FormData(screen.getByRole("form", { name: "Settings" }) as HTMLFormElement);
    expect(data.getAll("theme")).toEqual(["race"]);
    expect(data.has("calm-mode")).toBe(false);
  });

  it("shows a stored Dark as Calm with the Dark option chosen", () => {
    render(<Controlled initial="dark" />);
    expect(screen.getByRole("radio", { name: "Calm" })).toBeChecked();
    const mode = screen.getByRole("radiogroup", { name: "Calm mode" });
    expect(within(mode).getByRole("radio", { name: "Dark" })).toBeChecked();
    const data = new FormData(screen.getByRole("form", { name: "Settings" }) as HTMLFormElement);
    expect(data.get("theme")).toBe("dark");
  });

  it("sets system when Auto is chosen", async () => {
    const onChange = vi.fn();
    render(<Controlled initial="race" onChange={onChange} />);
    const mode = screen.getByRole("radiogroup", { name: "Calm mode" });
    await userEvent.click(within(mode).getByRole("radio", { name: "Auto" }));
    expect(onChange).toHaveBeenLastCalledWith("system");
    expect(screen.getByRole("radio", { name: "Calm" })).toBeChecked();
  });

  it("has no axe violations", async () => {
    const { container } = render(<Controlled initial="night" />);
    expect(await axe(container)).toHaveNoViolations();
  });
});

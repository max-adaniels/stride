import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { axe } from "vitest-axe";
import { beforeEach, describe, expect, it, vi } from "vitest";

const addZone = vi.fn();
const deleteZone = vi.fn();
vi.mock("./zone-actions", () => ({
  addZone: (...a: unknown[]) => addZone(...a),
  deleteZone: (...a: unknown[]) => deleteZone(...a),
}));
const mapProps = vi.fn();
vi.mock("./zone-map", () => ({
  ZoneMap: (p: { onPick: (lat: number, lng: number) => void }) => {
    mapProps(p);
    return (
      <button type="button" onClick={() => p.onPick(-26.1, 28.05)}>
        map
      </button>
    );
  },
}));

import { PrivacyZones } from "./privacy-zones";

const HOME = {
  id: "11111111-1111-4111-8111-111111111111",
  label: "Home",
  lat: -26.1,
  lng: 28.05,
  radiusM: 300,
};
const value = (name: string) => (screen.getByLabelText(name) as HTMLInputElement).value;

beforeEach(() => {
  addZone.mockReset().mockResolvedValue({ status: "saved", savedAt: 1 });
  deleteZone.mockReset().mockResolvedValue({});
  mapProps.mockReset();
});

describe("PrivacyZones", () => {
  it("explains what zones do", () => {
    render(<PrivacyZones zones={[]} center={null} />);
    expect(
      screen.getByText("Parts of a route inside a zone are hidden on maps and route pictures."),
    ).toBeInTheDocument();
  });

  it("says when there are no zones", () => {
    render(<PrivacyZones zones={[]} center={null} />);
    expect(screen.getByText("No privacy zones yet.")).toBeInTheDocument();
  });

  it("lists zones and deletes one", async () => {
    render(<PrivacyZones zones={[HOME]} center={[-26.1, 28.05]} />);
    expect(screen.getByText("Home · 300 m")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Delete Home" }));
    await waitFor(() => expect(deleteZone).toHaveBeenCalledWith(HOME.id));
  });

  it("shows a failed delete", async () => {
    deleteZone.mockResolvedValue({ error: "Could not delete the zone. Try again." });
    render(<PrivacyZones zones={[HOME]} center={null} />);
    fireEvent.click(screen.getByRole("button", { name: "Delete Home" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not delete the zone. Try again.",
    );
  });

  it("starts with radius 300 and label Home", () => {
    render(<PrivacyZones zones={[]} center={null} />);
    expect(value("Radius (m)")).toBe("300");
    expect(value("Label")).toBe("Home");
  });

  it("clicking the map fills latitude and longitude", () => {
    render(<PrivacyZones zones={[]} center={null} />);
    fireEvent.click(screen.getByRole("button", { name: "map" }));
    expect(value("Latitude")).toBe("-26.100000");
    expect(value("Longitude")).toBe("28.050000");
  });

  it("typing coordinates moves the draft circle on the map", () => {
    render(<PrivacyZones zones={[]} center={null} />);
    fireEvent.change(screen.getByLabelText("Latitude"), { target: { value: "-26.2" } });
    fireEvent.change(screen.getByLabelText("Longitude"), { target: { value: "28.1" } });
    fireEvent.change(screen.getByLabelText("Radius (m)"), { target: { value: "500" } });
    expect(mapProps.mock.calls.at(-1)![0]).toMatchObject({
      draft: { lat: -26.2, lng: 28.1, radiusM: 500 },
    });
  });

  it("typing coordinates and saving sends the form", async () => {
    render(<PrivacyZones zones={[]} center={null} />);
    fireEvent.change(screen.getByLabelText("Latitude"), { target: { value: "-26.2" } });
    fireEvent.change(screen.getByLabelText("Longitude"), { target: { value: "28.1" } });
    fireEvent.change(screen.getByLabelText("Label"), { target: { value: "Work" } });
    fireEvent.click(screen.getByRole("button", { name: "Save zone" }));
    await waitFor(() => expect(addZone).toHaveBeenCalled());
    const fd = addZone.mock.calls[0][1] as FormData;
    expect(Object.fromEntries(fd)).toEqual({
      lat: "-26.2",
      lng: "28.1",
      radius_m: "300",
      label: "Work",
    });
    expect(await screen.findByRole("status")).toHaveTextContent("Zone saved.");
    await waitFor(() => expect(value("Latitude")).toBe(""));
  });

  it("shows field errors from the action and keeps the typed values", async () => {
    addZone.mockResolvedValue({
      status: "error",
      fieldErrors: { radius_m: "Choose a radius from 100 to 1000 m" },
    });
    render(<PrivacyZones zones={[]} center={null} />);
    fireEvent.change(screen.getByLabelText("Latitude"), { target: { value: "-26.2" } });
    fireEvent.change(screen.getByLabelText("Radius (m)"), { target: { value: "99" } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Save zone" }));
    });
    expect(await screen.findByText("Choose a radius from 100 to 1000 m")).toBeInTheDocument();
    expect(value("Latitude")).toBe("-26.2");
    expect(value("Radius (m)")).toBe("99");
  });

  it("shows the zone limit message", async () => {
    addZone.mockResolvedValue({
      status: "error",
      formError: "You can have up to 10 privacy zones.",
    });
    render(<PrivacyZones zones={[]} center={null} />);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Save zone" }));
    });
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "You can have up to 10 privacy zones.",
    );
  });

  it("has no accessibility violations", async () => {
    const { container } = render(<PrivacyZones zones={[HOME]} center={null} />);
    expect(await axe(container)).toHaveNoViolations();
  });
});

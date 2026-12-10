"use client";

import { createContext, useContext, useMemo, useState, type ReactNode } from "react";

type Hover = {
  hoverDistM: number | null;
  setHoverDistM: (distM: number | null) => void;
  selectedKm: number | null;
  setSelectedKm: (km: number | null) => void;
};

const noop: Hover = {
  hoverDistM: null,
  setHoverDistM: () => {},
  selectedKm: null,
  setSelectedKm: () => {},
};
const HoverContext = createContext<Hover>(noop);

/** Shares the distance (metres) under the pointer and the selected kilometre between the charts, splits and map. */
export function HoverProvider({ children }: { children: ReactNode }) {
  const [hoverDistM, setHoverDistM] = useState<number | null>(null);
  const [selectedKm, setSelectedKm] = useState<number | null>(null);
  const value = useMemo(
    () => ({ hoverDistM, setHoverDistM, selectedKm, setSelectedKm }),
    [hoverDistM, selectedKm],
  );
  return <HoverContext.Provider value={value}>{children}</HoverContext.Provider>;
}

export function useHover(): Hover {
  return useContext(HoverContext);
}

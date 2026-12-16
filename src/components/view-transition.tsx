import * as React from "react";
import type { ComponentType, ReactNode } from "react";

/** React's animation classes per kind of change; "none" turns that kind off for the boundary. */
type Props = {
  name?: string;
  default?: string;
  enter?: string;
  exit?: string;
  update?: string;
  share?: string;
  children?: ReactNode;
};
type Component = ComponentType<Props>;

function Passthrough({ children }: Props) {
  return <>{children}</>;
}

/**
 * Next's bundled React exports the component only as `unstable_ViewTransition`; plain React
 * (used by the unit tests) exports `ViewTransition`. Without either, children render as they are.
 */
export function pickViewTransition(mod: {
  ViewTransition?: unknown;
  unstable_ViewTransition?: unknown;
}): Component {
  return (mod.ViewTransition ?? mod.unstable_ViewTransition ?? Passthrough) as Component;
}

export const ViewTransition = pickViewTransition(React as Parameters<typeof pickViewTransition>[0]);

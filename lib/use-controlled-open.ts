import { useState } from "react";

/**
 * Open state for a dialog that either keeps its own state and shows its own
 * button, or is opened from somewhere else (like the Add a lead menu), in
 * which case it shows no button of its own.
 */
export type ControlledOpen = { open?: boolean; onOpenChange?: (open: boolean) => void };

export function useControlledOpen({ open, onOpenChange }: ControlledOpen) {
  const [own, setOwn] = useState(false);
  const controlled = open !== undefined;
  return {
    open: controlled ? open : own,
    setOpen: (next: boolean) => {
      if (!controlled) setOwn(next);
      onOpenChange?.(next);
    },
    showTrigger: !controlled,
  };
}

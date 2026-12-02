import { useEffect, useState } from "react";

export interface ViewportBox {
  top: number;
  height: number;
}

/**
 * Tracks the visible area as the on-screen keyboard opens. iOS Safari keeps the layout
 * viewport fixed and overlays the keyboard, so anything anchored to the bottom would end
 * up underneath it; sizing to the visual viewport keeps the input in view.
 */
export function useVisualViewport(active: boolean): ViewportBox | null {
  const [box, setBox] = useState<ViewportBox | null>(null);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!active || !viewport) {
      setBox(null);
      return;
    }
    const update = () => setBox({ top: viewport.offsetTop, height: viewport.height });
    update();
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    return () => {
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
    };
  }, [active]);

  return box;
}

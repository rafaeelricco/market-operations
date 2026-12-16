/*
Clipboard writes cannot be cancelled. Only the latest write can update feedback until reset or unmount.
*/

export { useCopy };

import { useCallback, useEffect, useRef, useState } from "react";

type CopyResult = "copied" | "failed";
type CopyStatus = "idle" | "copying" | CopyResult;

const writeClipboard = async (text: string): Promise<CopyResult> => {
  try {
    if (!navigator.clipboard) return "failed";
    await navigator.clipboard.writeText(text);
    return "copied";
  } catch {
    return "failed";
  }
};

function useCopy() {
  const [status, setStatus] = useState<CopyStatus>("idle");
  const active = useRef<Promise<CopyResult> | null>(null);

  useEffect(() => {
    return () => {
      active.current = null;
    };
  }, []);

  const reset = useCallback(() => {
    active.current = null;
    setStatus("idle");
  }, []);

  function copy(text: string) {
    setStatus("copying");
    const write = writeClipboard(text);
    active.current = write;
    void write.then((result) => {
      if (active.current !== write) return;
      active.current = null;
      setStatus(result);
    });
  }

  return { status, copy, reset };
}

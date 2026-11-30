"use client";

import { useEffect, useRef, type ReactNode } from "react";

/** Scrolls a time grid so the working day is in view on first render. */
export function ScrollToHour({ hour, hourPx, className, children }: { hour: number; hourPx: number; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.scrollTop = hour * hourPx;
  }, [hour, hourPx]);
  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}

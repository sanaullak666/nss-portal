"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

const GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%&*+=?";

export function ScrambleText({
  text,
  speed = 40,
  scrambleOnHover = true,
  className,
}: {
  text: string;
  /** Milliseconds between frames. */
  speed?: number;
  scrambleOnHover?: boolean;
  className?: string;
}) {
  const [out, setOut] = useState(text);
  const timer = useRef<number | null>(null);

  const run = useCallback(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setOut(text);
      return;
    }
    if (timer.current) window.clearInterval(timer.current);
    let frame = 0;
    timer.current = window.setInterval(() => {
      frame++;
      const revealed = Math.floor(frame / 2);
      setOut(
        text
          .split("")
          .map((ch, i) => (ch === " " || i < revealed ? ch : GLYPHS[Math.floor(Math.random() * GLYPHS.length)]))
          .join(""),
      );
      if (revealed >= text.length && timer.current) {
        window.clearInterval(timer.current);
        timer.current = null;
      }
    }, speed);
  }, [text, speed]);

  useEffect(() => {
    run();
    return () => {
      if (timer.current) window.clearInterval(timer.current);
    };
  }, [run]);

  return (
    <span
      className={cn("inline-block font-mono", className)}
      onMouseEnter={scrambleOnHover ? run : undefined}
      aria-label={text}
    >
      <span aria-hidden>{out}</span>
    </span>
  );
}

export default ScrambleText;

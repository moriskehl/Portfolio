import { lazy, Suspense, useEffect, useState } from "react";
import { useTheme } from "../contexts/ThemeContext";

// Three.js is large, so the text does not wait for it
// After a new release the old file is gone; the page then stays without the mountain
const AsciiMountain = lazy(() =>
  import("./AsciiMountain").catch(() => ({ default: () => <></> }))
);

const NAME = "Moris Kehl";
const SCRAMBLE = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789@#$_-";
const REVEAL_DELAY = 300;
const REVEAL_TIME = 1000;

// Writes the name from left to right, with three random characters running ahead
function useReveal() {
  const [text, setText] = useState(() =>
    matchMedia("(prefers-reduced-motion: reduce)").matches ? NAME : "\u00a0"
  );

  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const start = performance.now() + REVEAL_DELAY;
    let frame = requestAnimationFrame(function tick(now) {
      const shown = Math.floor(((now - start) / REVEAL_TIME) * NAME.length);
      if (shown >= NAME.length) return setText(NAME);
      if (shown >= 0) {
        const ahead = Array.from(
          { length: Math.min(3, NAME.length - shown) },
          () => SCRAMBLE[Math.floor(Math.random() * SCRAMBLE.length)]
        );
        setText(NAME.slice(0, shown) + ahead.join(""));
      }
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  return text;
}

export default function Hero() {
  const { theme } = useTheme();
  const name = useReveal();
  const done = name === NAME;
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setLoaded(true), 5000);
    return () => clearTimeout(timer);
  }, []);

  return (
    <section className="hero">
      <div className={`hero-mountain ${loaded ? "is-loaded" : ""}`}>
        <Suspense>
          {/* Loading the model blocks the browser and would stall the name */}
          {done && (
            <AsciiMountain
              onLoad={() => setLoaded(true)}
              light={theme === "light"}
            />
          )}
        </Suspense>
      </div>
      <div className="wrap hero-text">
        <h1>
          <span className="sr-only">{NAME}</span>
          <span aria-hidden="true" className={done ? undefined : "hero-typing"}>
            {name}
          </span>
        </h1>
      </div>
    </section>
  );
}

import { lazy, Suspense, useEffect, useState } from "react";
import { useTheme } from "../contexts/ThemeContext";

// Three.js is large, so the text does not wait for it
const AsciiMountain = lazy(() => import("./AsciiMountain"));

export default function Hero() {
  const { theme } = useTheme();
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setLoaded(true), 5000);
    return () => clearTimeout(timer);
  }, []);

  return (
    <section className="hero">
      <div className={`hero-mountain ${loaded ? "is-loaded" : ""}`}>
        <Suspense>
          <AsciiMountain
            onLoad={() => setLoaded(true)}
            light={theme === "light"}
          />
        </Suspense>
      </div>
      <div className="wrap hero-text">
        <h1>Moris Kehl</h1>
      </div>
    </section>
  );
}

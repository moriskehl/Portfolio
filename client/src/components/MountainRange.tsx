import { useEffect, useRef } from "react";
import { useTheme } from "../contexts/ThemeContext";

/*
 * The Allgäu Alps seen from Sonthofen, calculated from elevation data by scripts/skyline.py.
 * Drawn once in text characters like the mountain on the start page, without an animation loop.
 */

const CHARS = " .,:;~+=x%#";
const CELL_W = 7;
const CELL_H = 11;
const MIN_WIDTH = 1300; // narrow screens show a part of the panorama
const FOCUS = 0.33; // that part is centred on the highest peaks

// Ridge colours from near to far. The nearest one continues in .footer-bar.
const COLORS = {
  dark: { ridges: ["#0f161e", "#1a2c40", "#2a4763", "#40688f"], glyph: "238,243,248", strength: 0.6 },
  light: { ridges: ["#ffffff", "#dde9f1", "#c0d7e7", "#a4c6de"], glyph: "23,33,44", strength: 0.62 },
};

export default function MountainRange() {
  const { theme } = useTheme();
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current!;
    let observer: ResizeObserver | undefined;
    let removed = false;

    import("../assets/skyline.json").then(({ default: { ridges, shade } }) => {
      if (removed) return;
      const draw = () => {
        const { clientWidth: w, clientHeight: h } = canvas;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = w * dpr;
        canvas.height = h * dpr;
        const ctx = canvas.getContext("2d")!;
        ctx.scale(dpr, dpr);

        const { ridges: colors, glyph, strength } = COLORS[theme];
        const full = Math.max(w, MIN_WIDTH);
        const left = Math.min(Math.max(full * FOCUS - w / 2, 0), full - w);
        const points = ridges[0].length - 1;
        const column = (x: number) => ((x + left) / full) * points;
        const ridgeY = (ridge: number[], x: number) => {
          const at = column(x);
          const i = Math.min(Math.floor(at), points - 1);
          return h - ((ridge[i] + (ridge[i + 1] - ridge[i]) * (at - i)) / 1000) * h;
        };

        for (let n = ridges.length - 1; n >= 0; n--) {
          ctx.fillStyle = colors[n];
          ctx.beginPath();
          ctx.moveTo(0, h);
          for (let x = 0; x <= w; x += 2) ctx.lineTo(x, ridgeY(ridges[n], x));
          ctx.lineTo(w, h);
          ctx.fill();
        }

        // Haze in the valley, so the range ends softly in the footer
        const haze = ctx.createLinearGradient(0, h * 0.68, 0, h);
        haze.addColorStop(0, `${colors[0]}00`);
        haze.addColorStop(1, colors[0]);
        ctx.fillStyle = haze;
        ctx.fillRect(0, h * 0.68, w, h);

        ctx.font = "9px monospace";
        ctx.textBaseline = "top";
        for (let y = 0; y < h; y += CELL_H) {
          const row = shade[Math.min(Math.floor(((y + CELL_H / 2) / h) * shade.length), shade.length - 1)];
          const fade = Math.min(1, ((h - y) / h) * 2.2); // runs out into the footer
          for (let x = 0; x < w; x += CELL_W) {
            if (ridges.every((ridge) => ridgeY(ridge, x) > y)) continue;
            const lit = Number(row[Math.round(column(x))]) / 9;
            const ink = theme === "light" ? 1 - lit : lit; // light slopes are snow
            const char = CHARS[Math.min(CHARS.length - 1, Math.floor(ink * 9 + Math.random() * 2))];
            ctx.fillStyle = `rgba(${glyph},${((0.12 + ink * 0.88) * strength * fade).toFixed(2)})`;
            ctx.fillText(char, x, y);
          }
        }
      };
      observer = new ResizeObserver(draw);
      observer.observe(canvas);
    });

    return () => {
      removed = true;
      observer?.disconnect();
    };
  }, [theme]);

  return (
    <div className="sky" aria-hidden="true">
      <canvas ref={ref} />
    </div>
  );
}

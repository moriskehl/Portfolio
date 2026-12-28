import { useEffect, useRef } from "react";
import { useTheme } from "../contexts/ThemeContext";

/*
 * The Allgäu Alps seen from Sonthofen, calculated from elevation data by scripts/skyline.py.
 * Only the hill in front is made up, because the valley there is flat.
 * One ridge is drawn in text characters like the mountain on the start page, the others are solid.
 * Drawn once per size, without an animation loop.
 */

const CHARS = " .,:;~+=x%#";
const TEXT_RIDGE = 2;
const MIN_WIDTH = 1300; // narrow screens show a part of the panorama
const FOCUS = 0.33; // that part is centred on the highest peaks
const COLUMNS = 190; // characters across the panorama, so they grow with very wide pages

// From near to far. The nearest one is --ridge-near, the colour of the footer.
const COLORS = {
  dark: {
    ridges: ["#0f161e", "#16263a", "#1f3650", "#345a80", "#4c7aa8"],
    glyph: "238,243,248",
    faintest: 0.18,
  },
  light: {
    ridges: ["#ffffff", "#dbe8f1", "#c2d8e9", "#a6c5de", "#8fb8da"],
    glyph: "23,33,44",
    faintest: 0.3,
  },
};

// The same place always gets the same value, so the characters stay put when resizing
const noise = (x: number, y: number) =>
  Math.abs(
    Math.sin(Math.round(x) * 12.9898 + Math.round(y) * 78.233) * 43758.5453
  ) % 1;

export default function MountainRange() {
  const { theme } = useTheme();
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current!;
    let observer: ResizeObserver | undefined;
    let removed = false;

    import("../assets/skyline.json")
      .then(({ default: { ridges, shade } }) => {
        if (removed) return;

        const draw = () => {
          const { clientWidth: w, clientHeight: h } = canvas;
          const dpr = window.devicePixelRatio || 1;
          canvas.width = Math.round(w * dpr);
          canvas.height = Math.round(h * dpr);
          const ctx = canvas.getContext("2d")!;
          ctx.scale(canvas.width / w, canvas.height / h);

          const full = Math.max(w, MIN_WIDTH);
          const left = Math.min(Math.max(full * FOCUS - w / 2, 0), full - w);
          const step = full / (ridges[0].length - 1);
          const { ridges: colors, glyph, faintest } = COLORS[theme];

          const drawText = (ridge: number[]) => {
            const cell = full / COLUMNS;
            const line = cell * 1.55;
            ctx.font = `${cell * 1.3}px monospace`;
            ctx.textBaseline = "top";
            for (let y = 0; y < h; y += line) {
              const row = shade[Math.floor((y / h) * shade.length)];
              for (let x = -(left % cell); x < w; x += cell) {
                const at = Math.min(
                  Math.round((x + left + cell / 2) / step),
                  ridge.length - 1
                );
                // Whole characters only, so the edge of the ridge stays smooth
                if (h - (ridge[at] / 1000) * h > y - line * 0.2) continue;
                const lit = Number(row[at]) / 9;
                const ink = theme === "light" ? 1 - lit : lit; // light slopes are snow
                const char =
                  CHARS[1 + Math.floor(ink * 8 + noise(x + left, y) * 1.9)];
                ctx.fillStyle = `rgba(${glyph},${(faintest + ink * 0.45).toFixed(2)})`;
                ctx.fillText(char, x, y);
              }
            }
          };

          for (let n = ridges.length - 1; n >= 0; n--) {
            const ridge = ridges[n];
            const y = (i: number) => h - (ridge[i] / 1000) * h;
            ctx.fillStyle = colors[n];
            ctx.beginPath();
            ctx.moveTo(-left, h + 1);
            ctx.lineTo(-left, y(0));
            for (let i = 0; i < ridge.length - 1; i++) {
              const x = i * step - left;
              ctx.quadraticCurveTo(
                x,
                y(i),
                x + step / 2,
                (y(i) + y(i + 1)) / 2
              );
            }
            ctx.lineTo(full - left, y(ridge.length - 1));
            ctx.lineTo(full - left, h + 1);
            ctx.fill();
            if (n === TEXT_RIDGE) drawText(ridge);
          }
        };

        observer = new ResizeObserver(draw);
        observer.observe(canvas);
      })
      .catch(() => {}); // only decoration, the footer works without it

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

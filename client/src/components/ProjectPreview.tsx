import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useTranslation } from "react-i18next";

const MODES = ["landscape", "portrait"] as const;
const POSTERS = { landscape: "desktop", portrait: "mobile" };
const ICONS = {
  landscape: { x: 2, y: 5, width: 16, height: 10 },
  portrait: { x: 5, y: 2, width: 10, height: 16 },
};

export default function ProjectPreview({
  title,
  url,
  poster,
}: {
  title: string;
  url: string;
  poster: string;
}) {
  const { t } = useTranslation();
  // Read once: after the first render only the buttons change the shape.
  const [mode, setMode] = useState<(typeof MODES)[number]>(() =>
    matchMedia("(min-width: 768px)").matches ? "landscape" : "portrait"
  );
  const [[width, height], setSize] = useState([0, 0]);
  const screen = useRef<HTMLDivElement>(null);
  const label = t("projects.previewOf", { title });
  // Narrow screens get a smaller landscape view, so the text stays readable.
  const viewWidth = mode === "portrait" ? 390 : width < 700 ? 844 : 1280;
  const scale = width / viewWidth;

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) =>
      setSize([entry.contentRect.width, entry.contentRect.height])
    );
    observer.observe(screen.current!);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="preview-frame">
      <div className="preview-bar">
        <span className="preview-address">{location.host + url}</span>
        <div
          className="preview-switch"
          role="group"
          aria-label={t("projects.viewLabel")}
        >
          {MODES.map(value => (
            <button
              key={value}
              type="button"
              aria-pressed={mode === value}
              onClick={() => setMode(value)}
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                aria-hidden="true"
              >
                <rect {...ICONS[value]} rx="2" />
              </svg>
              {t(`projects.${value}`)}
            </button>
          ))}
        </div>
      </div>
      <div className={`preview-stage preview-${mode}`}>
        <div
          className="preview-screen"
          ref={screen}
          style={
            {
              "--poster": `url(${poster}-${POSTERS[mode]}.webp)`,
            } as CSSProperties
          }
        >
          <iframe
            src={url}
            title={label}
            loading="lazy"
            style={{
              width: viewWidth,
              height: scale ? height / scale : 0,
              transform: `scale(${scale})`,
            }}
            onLoad={event =>
              event.currentTarget.classList.add("preview-loaded")
            }
          />
        </div>
      </div>
    </div>
  );
}

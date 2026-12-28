import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useTranslation } from "react-i18next";

const WIDE = "(min-width: 1024px)";
const SIZES = { desktop: [1280, 800], mobile: [390, 780] } as const;
const MODES = ["desktop", "mobile"] as const;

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
  const [wide, setWide] = useState(() => matchMedia(WIDE).matches);
  const [mode, setMode] = useState<(typeof MODES)[number]>("desktop");
  const [stageSize, setStageSize] = useState([0, 0]);
  const stage = useRef<HTMLDivElement>(null);
  const label = t("projects.previewOf", { title });
  const [width, height] = SIZES[mode];
  const scale = Math.min(1, stageSize[0] / width, stageSize[1] / height);

  useEffect(() => {
    const query = matchMedia(WIDE);
    const update = () => setWide(query.matches);
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (!stage.current) return;
    const observer = new ResizeObserver(([entry]) =>
      setStageSize([entry.contentRect.width, entry.contentRect.height])
    );
    observer.observe(stage.current);
    return () => observer.disconnect();
  }, [wide]);

  if (!wide) {
    return (
      <a
        className="preview-poster"
        href={url}
        target="_blank"
        rel="noopener noreferrer"
      >
        <img
          src={`${poster}-mobile.webp`}
          width={390}
          height={780}
          alt={label}
          loading="lazy"
        />
      </a>
    );
  }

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
              {t(`projects.${value}`)}
            </button>
          ))}
        </div>
      </div>
      <div className="preview-stage" ref={stage}>
        <div
          className={`preview-screen preview-${mode}`}
          style={
            {
              "--scale": scale,
              "--poster": `url(${poster}-${mode}.webp)`,
            } as CSSProperties
          }
        >
          <iframe
            src={url}
            title={label}
            loading="lazy"
            onLoad={event =>
              event.currentTarget.classList.add("preview-loaded")
            }
          />
        </div>
      </div>
    </div>
  );
}

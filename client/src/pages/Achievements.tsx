import { useRef, useState, type ComponentType } from "react";
import { useTranslation } from "react-i18next";
import FooterBar from "../components/FooterBar";

type Game = ComponentType<{ onClose: () => void }>;

export default function Achievements() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [Game, setGame] = useState<Game>();
  const [failed, setFailed] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const unmount = useRef<number>(undefined);
  const wanted = useRef(false); // may have been closed before the game arrived

  const close = () => {
    wanted.current = false;
    setOpen(false);
    button.current?.focus({ preventScroll: true });
    // the panel stays until it has folded away
    unmount.current = window.setTimeout(() => setGame(undefined), 300);
  };

  const toggle = () => {
    if (open) return close();
    clearTimeout(unmount.current);
    wanted.current = true;
    setOpen(true);
    // the game is only downloaded when someone wants to play
    import("../game/Game").then(
      module => wanted.current && setGame(() => module.default),
      () => setFailed(true)
    );
  };

  return (
    <div className="page footer-stick">
      <main className="wrap results-main">
        <h1 className="title-page">{t("achievements.title")}</h1>
        <p className="lead results-lead">{t("achievements.subtext")}</p>
        <button
          ref={button}
          type="button"
          className="button results-play"
          aria-expanded={open}
          onClick={toggle}
        >
          {t("achievements.play")}
        </button>

        <div
          className="results-game"
          data-open={open && (Game || failed) ? "" : undefined}
          inert={!open}
        >
          <div>
            {Game ? (
              <Game onClose={close} />
            ) : (
              failed && (
                <p className="results-game-error" role="alert">
                  {t("achievements.playError")}{" "}
                  {/* a failed import stays failed until the page is loaded again */}
                  <button
                    type="button"
                    className="button button-quiet"
                    onClick={() => location.reload()}
                  >
                    {t("achievements.reload")}
                  </button>
                </p>
              )
            )}
          </div>
        </div>

        <ol className="results-list">
          {["a2026", "a2025", "seibelseckle", "ssvNord"].map(key => (
            <li key={key} className="results-row">
              <p
                className={
                  key.startsWith("a2")
                    ? "results-period results-period-big"
                    : "results-period"
                }
              >
                {t(`achievements.items.${key}.period`)}
              </p>
              <div>
                <h2 className="title-item">
                  {t(`achievements.items.${key}.title`)}
                </h2>
                <p className="results-desc">
                  {t(`achievements.items.${key}.desc`)}
                </p>
                {key === "seibelseckle" && (
                  <img
                    className="results-photo"
                    src="/seibelseckle.jpg"
                    width={1024}
                    height={745}
                    loading="lazy"
                    alt={t("achievements.photoAlt")}
                  />
                )}
              </div>
            </li>
          ))}
        </ol>
      </main>
      <footer>
        <FooterBar />
      </footer>
    </div>
  );
}

import { useTranslation } from "react-i18next";
import FooterBar from "../components/FooterBar";

export default function Achievements() {
  const { t } = useTranslation();

  return (
    <div className="page footer-stick">
      <main className="wrap results-main">
        <h1 className="title-page">{t("achievements.title")}</h1>
        <p className="lead results-lead">{t("achievements.subtext")}</p>

        <ol className="results-list">
          {["a2026", "a2025", "seibelseckle", "ssvNord"].map((key) => (
            <li key={key} className="results-row">
              <p className={key.startsWith("a2") ? "results-period results-period-big" : "results-period"}>
                {t(`achievements.items.${key}.period`)}
              </p>
              <div>
                <h2 className="title-item">{t(`achievements.items.${key}.title`)}</h2>
                <p className="results-desc">{t(`achievements.items.${key}.desc`)}</p>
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

import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "wouter";
import { useTheme } from "../contexts/ThemeContext";
import AsciiMountain from "./AsciiMountain";

export default function Hero() {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setLoaded(true), 5000);
    return () => clearTimeout(timer);
  }, []);

  return (
    <section className="hero">
      <div className={`hero-mountain ${loaded ? "is-loaded" : ""}`}>
        <AsciiMountain
          onLoad={() => setLoaded(true)}
          light={theme === "light"}
        />
      </div>
      <div className="wrap hero-text">
        <h1>Moris Kehl</h1>
        <p>{t("hero.statement")}</p>
        <div className="hero-actions">
          <Link href="/projects" className="button">
            {t("hero.ctaProjects")}
          </Link>
          <Link href="/cv" className="button button-quiet">
            {t("hero.ctaCv")}
          </Link>
        </div>
      </div>
    </section>
  );
}

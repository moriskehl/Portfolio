import { useTranslation } from "react-i18next";
import { Link } from "wouter";

export default function SkiingSummary() {
  const { t } = useTranslation();

  return (
    <section id="skiing-summary" className="skiing">
      <img
        src="/ski.webp"
        srcSet="/ski-small.webp 900w, /ski.webp 2000w"
        sizes="100vw"
        alt={t("skiingSummary.photoAlt")}
        width={2000}
        height={1327}
        loading="lazy"
      />
      <div className="wrap skiing-text">
        <h2 className="title-section">{t("skiingSummary.title")}</h2>
        <div>
          <p className="lead">{t("skiingSummary.desc")}</p>
          <Link href="/achievements" className="button button-quiet">
            {t("skiingSummary.cta")}
          </Link>
        </div>
      </div>
    </section>
  );
}

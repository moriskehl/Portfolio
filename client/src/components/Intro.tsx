import { useTranslation } from "react-i18next";

const FACTS = ["study", "company", "ski", "location"];

export default function Intro() {
  const { t } = useTranslation();

  return (
    <section id="intro" className="wrap intro">
      <img
        src="/headshot.jpg"
        alt={t("intro.photoAlt")}
        width={1024}
        height={1024}
        loading="lazy"
      />
      <div>
        <h2 className="title-section">{t("intro.title")}</h2>
        <p className="lead">{t("intro.bio")}</p>
        <p className="lead">{t("intro.bio2")}</p>
        <dl className="facts">
          {FACTS.map(key => (
            <div key={key}>
              <dt>{t(`intro.facts.${key}`)}</dt>
              <dd>{t(`intro.facts.${key}Value`)}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

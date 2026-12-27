import { useTranslation } from "react-i18next";
import FooterBar from "../components/FooterBar";
import ProjectPreview from "../components/ProjectPreview";

const DEMO_ID = "DEMO1S";
const DEMO_CODE = "abiball-demo";

const PROJECTS = [
  {
    key: "abiball",
    tech: "PHP, JavaScript, CSS",
    url: "/demo/abiball/login.php",
    source: "https://github.com/moriskehl/Abiball",
  },
  {
    key: "schluesselerlebnis",
    tech: "Next.js, TypeScript, Tailwind CSS",
    url: "/demo/schluesselerlebnis/",
    source: "https://github.com/moriskehl/Schluesselerlebnis",
  },
  {
    key: "portfolio",
    tech: "React, TypeScript, Three.js, Vite",
    url: "/",
    source: "https://github.com/moriskehl/Portfolio",
  },
  { key: "blackjack", tech: "Python, YOLOv8" },
];

export default function Projects() {
  const { t } = useTranslation();

  return (
    <div className="page footer-stick">
      <main className="wrap projects-main">
        <h1 className="title-page">{t("projects.title")}</h1>
        <p className="lead projects-lead">{t("projects.subtext")}</p>

        {PROJECTS.map(({ key, tech, url, source }) => {
          const title = t(`projects.${key}.title`);
          return (
            <section key={key} className="projects-item">
              <div className="projects-head">
                <div>
                  <h2 className="title-section">{title}</h2>
                  <p className="projects-muted">{t(`projects.${key}.date`)}</p>
                </div>
                <div className="projects-body">
                  <p className="projects-desc">{t(`projects.${key}.desc`)}</p>
                  <p className="projects-muted">
                    {t("projects.tech")}: {tech}
                  </p>
                  {key === "abiball" && (
                    <div className="projects-demo">
                      <h3>{t("projects.abiball.demoTitle")}</h3>
                      <dl>
                        <dt>{t("projects.abiball.demoId")}</dt>
                        <dd>{DEMO_ID}</dd>
                        <dt>{t("projects.abiball.demoCode")}</dt>
                        <dd>{DEMO_CODE}</dd>
                      </dl>
                      <p className="projects-muted">{t("projects.abiball.demoNote")}</p>
                    </div>
                  )}
                  {url && (
                    <div className="projects-actions">
                      <a className="button" href={url} target="_blank" rel="noopener noreferrer">
                        {t("projects.open")}
                      </a>
                      <a className="text-link" href={source} target="_blank" rel="noopener noreferrer">
                        {t("projects.source")}
                      </a>
                    </div>
                  )}
                </div>
              </div>
              {url && <ProjectPreview title={title} url={url} poster={`/previews/${key}`} />}
            </section>
          );
        })}
      </main>
      <footer>
        <FooterBar />
      </footer>
    </div>
  );
}

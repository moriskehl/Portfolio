import { useTranslation } from "react-i18next";
import FooterBar from "../components/FooterBar";

const SECTIONS = {
  experience: ["dhbw", "sportStall", "ssc", "gww"],
  education: ["dhbw", "abitur", "gymnasium"],
};

export default function Resume() {
  const { t } = useTranslation();

  const skills = {
    web: ["HTML/CSS", "JavaScript", "React", "TypeScript", "Node.js", "PHP"],
    backend: ["Java", "Python", "MySQL", "REST APIs"],
    tools: ["Git", "VS Code", "Vite", "Three.js"],
    soft: ["teamwork", "discipline", "problemSolving", "initiative"].map((key) => t(`resume.skills.${key}`)),
  };

  return (
    <div className="page footer-stick">
      <main className="wrap resume-main">
        <h1 className="title-page">{t("resume.title")}</h1>

        {Object.entries(SECTIONS).map(([section, keys]) => (
          <section key={section} className="resume-section">
            <h2 className="title-section">{t(`resume.${section}Title`)}</h2>
            <ol>
              {keys.map((key) => (
                <li key={key} className="resume-entry">
                  <h3 className="title-item">{t(`resume.${section}.${key}.title`)}</h3>
                  <p className="resume-org">{t(`resume.${section}.${key}.org`)}</p>
                  <p className="resume-period">{t(`resume.${section}.${key}.period`)}</p>
                  <p className="resume-desc">{t(`resume.${section}.${key}.desc`)}</p>
                </li>
              ))}
            </ol>
          </section>
        ))}

        <section className="resume-section">
          <h2 className="title-section">{t("resume.skillsTitle")}</h2>
          <div className="resume-skills">
            {Object.entries(skills).map(([group, items]) => (
              <div key={group}>
                <h3>{t(`resume.skills.${group}`)}</h3>
                <ul>
                  {items.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      </main>
      <footer>
        <FooterBar />
      </footer>
    </div>
  );
}

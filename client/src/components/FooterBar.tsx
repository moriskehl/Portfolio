import { useTranslation } from "react-i18next";
import { Link } from "wouter";
import MountainRange from "./MountainRange";

export default function FooterBar() {
  const { t } = useTranslation();

  return (
    <>
      <MountainRange />
      <div className="footer-bar">
        <div className="wrap footer-row">
          <span>© {new Date().getFullYear()} Moris Kehl</span>
          <ul className="footer-links">
            {["projects", "achievements", "cv", "impressum"].map(page => (
              <li key={page}>
                <Link href={`/${page}`}>{t(`nav.${page}`)}</Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </>
  );
}

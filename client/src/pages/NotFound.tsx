import { useTranslation } from "react-i18next";
import { Link } from "wouter";
import FooterBar from "../components/FooterBar";

export default function NotFound() {
  const { t } = useTranslation();

  return (
    <div className="page footer-stick">
      <main className="wrap notfound-main">
        <h1 className="title-page">{t("notFound.title")}</h1>
        <p className="lead">{t("notFound.desc")}</p>
        <Link href="/" className="button">
          {t("notFound.back")}
        </Link>
      </main>
      <footer>
        <FooterBar />
      </footer>
    </div>
  );
}

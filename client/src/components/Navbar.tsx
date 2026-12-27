import { useEffect, useState } from "react";
import { Menu, Moon, Sun, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link, useLocation } from "wouter";
import { useTheme } from "../contexts/ThemeContext";
import LanguageSwitcher from "./LanguageSwitcher";

const LINKS = [
  { labelKey: "nav.projects", href: "/projects" },
  { labelKey: "nav.achievements", href: "/achievements" },
  { labelKey: "nav.cv", href: "/cv" },
];

export default function Navbar() {
  const { t } = useTranslation();
  const { theme, toggleTheme } = useTheme();
  const [location, navigate] = useLocation();
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 16);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const desktop = window.matchMedia("(min-width: 900px)");
    const close = () => setMenuOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKey);
    desktop.addEventListener("change", close);
    return () => {
      document.body.style.overflow = "";
      document.removeEventListener("keydown", onKey);
      desktop.removeEventListener("change", close);
    };
  }, [menuOpen]);

  const goToContact = (e: React.MouseEvent) => {
    e.preventDefault();
    setMenuOpen(false);
    if (location === "/") {
      // Wait until the closed menu no longer locks scrolling
      requestAnimationFrame(() =>
        document.getElementById("contact")?.scrollIntoView()
      );
    } else {
      navigate("/#contact");
    }
  };

  const links = (
    <>
      {LINKS.map(({ labelKey, href }) => (
        <Link
          key={href}
          href={href}
          className="nav-link"
          aria-current={location === href ? "page" : undefined}
          onClick={() => setMenuOpen(false)}
        >
          {t(labelKey)}
        </Link>
      ))}
      <a href="/#contact" className="nav-link" onClick={goToContact}>
        {t("nav.contact")}
      </a>
    </>
  );

  const settings = (
    <div className="nav-settings">
      <LanguageSwitcher />
      <button
        type="button"
        className="icon-button"
        onClick={toggleTheme}
        aria-label={t(theme === "dark" ? "nav.themeLight" : "nav.themeDark")}
      >
        {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
      </button>
    </div>
  );

  return (
    <header className={`nav ${scrolled || menuOpen ? "is-solid" : ""}`}>
      <div className="wrap nav-bar">
        <Link
          href="/"
          className="nav-logo"
          aria-label={t("nav.home")}
          onClick={() => setMenuOpen(false)}
        >
          <img src="/logo.png" alt="" width={48} height={48} />
        </Link>
        <nav className="nav-desktop">
          {links}
          {settings}
        </nav>
        <button
          type="button"
          className="icon-button nav-toggle"
          aria-expanded={menuOpen}
          aria-controls="nav-menu"
          aria-label={t(menuOpen ? "nav.menuClose" : "nav.menuOpen")}
          onClick={() => setMenuOpen(open => !open)}
        >
          {menuOpen ? <X size={22} /> : <Menu size={22} />}
        </button>
      </div>
      {menuOpen && (
        <nav id="nav-menu" className="wrap nav-menu">
          {links}
          {settings}
        </nav>
      )}
    </header>
  );
}

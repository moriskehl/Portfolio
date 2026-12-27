import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "wouter";
import LinkedInPostCard, { type LinkedInPost } from "./LinkedInPostCard";

// LinkedIn posts shown in the carousel, newest first.
// Rendered as self-hosted cards (no iframe, so no LinkedIn cookie banner).
// Images live in client/public/linkedin/.
const LINKEDIN_POSTS: LinkedInPost[] = [
  {
    url: "https://www.linkedin.com/feed/update/urn:li:activity:7509555878006661120",
    author: "SV Informatik GmbH",
    authorUrl: "https://de.linkedin.com/company/sv-informatik-gmbh",
    authorInitials: "SV",
    authorLogo: "/linkedin/sv-logo.jpg",
    authorMeta: "4.144 Follower:innen",
    age: "Okt. 2026",
    text: [
      "Ein neuer Abschnitt beginnt und am besten startet er gemeinsam. 🤩",
      "Unsere neuen dualen Studierenden und Auszubildenden sind bei der SV Informatik gestartet. Herzlich willkommen im Team! 👋",
      "Vor ihnen liegt eine spannende Zeit mit neuen Menschen, Aufgaben und Erfahrungen. Im gemeinsamen Einführungsmonat lernen sie verschiedene Abteilungen, unser Unternehmen und vor allem einander kennen.",
      "So entstehen von Anfang an neue Kontakte, ein besseres Verständnis für unsere Zusammenarbeit und hoffentlich auch schnell das Gefühl: Hier bin ich richtig.",
      "Wir freuen uns auf ihre Ideen, Fragen und neuen Perspektiven und wünschen allen einen richtig guten Start! 🚀",
      "👉 Was hat dir den Einstieg ins Berufsleben erleichtert? Teile deinen Tipp in den Kommentaren.",
    ],
    hashtags: ["SVInformatik", "ITKarriere", "AusbildungInDerIT", "DualesStudium", "GemeinsamZukunftEntwickeln"],
    images: ["/linkedin/sv-duale-studis-2026-1.jpg", "/linkedin/sv-duale-studis-2026-2.jpg"],
    imageAlt: "Die dualen Studierenden 2026 der SV Informatik",
    reactions: 29,
    comments: 1,
  },
  {
    url: "https://www.linkedin.com/feed/update/urn:li:activity:7339293685739610112",
    author: "SSC-Services GmbH",
    authorUrl: "https://de.linkedin.com/company/ssc-services-gmbh",
    authorInitials: "SSC",
    authorLogo: "/linkedin/ssc-logo.jpg",
    authorMeta: "1.350 Follower:innen",
    age: "Juni 2025",
    text: [
      "🎉Code statt Kreide: Zwei Wochen Schülerpraktikum bei SSC",
      "In den letzten zwei Wochen hatten Lucas und Moris die Gelegenheit verschiedene Teams kennenzulernen und erste spannende Einblicke in den Arbeitsalltag bei SSC zu gewinnen.",
      "Da beide bereits erste Erfahrungen im Programmieren mitgebracht haben, durften sie in der zweiten Woche ein eigenes kleines Projekt umsetzen. Sie haben gemeinsam daran gearbeitet, Dinge ausprobiert und ihre Ideen eingebracht. Heute fand dann die Abschlusspräsentation statt, bei der sie ihre Ergebnisse vorstellen konnten.",
      "Es war beeindruckend zu sehen, mit welcher Motivation die beiden an ihre Aufgaben herangegangen sind und wie sie uns mit ihrer Kreativität und Engagement bei der Präsentation begeistert haben.",
      "Wir wünschen euch weiterhin viel Erfolg auf eurem Weg und würden uns freuen, euch eines Tages wieder bei SSC begrüßen zu dürfen! 🌟",
    ],
    hashtags: ["Praktikum", "IT", "Schüler"],
    images: ["/linkedin/ssc-praktikum.jpg"],
    imageAlt: "Schülerpraktikum bei SSC-Services",
    reactions: 22,
    comments: 1,
  },
];

const AUTO_SWAP_MS = 6000;

export default function CodingSummary() {
  const { t } = useTranslation();
  const [active, setActive] = useState(0);
  const postCount = LINKEDIN_POSTS.length;
  const go = (dir: number) => setActive((i) => (i + dir + postCount) % postCount);

  // Auto-advance while the section is on screen. Hovering pauses it; any click
  // or keypress inside the carousel stops it for good so it never fights the visitor.
  const carouselRef = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [interacted, setInteracted] = useState(false);

  useEffect(() => {
    const el = carouselRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { threshold: 0.5 });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!inView || hovered || interacted || postCount < 2) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setInterval(() => setActive((i) => (i + 1) % postCount), AUTO_SWAP_MS);
    return () => window.clearInterval(id);
  }, [inView, hovered, interacted, postCount]);

  return (
    <section id="coding-summary" className="wrap coding">
      <div className="coding-text">
        <h2 className="title-section">{t("codingSummary.title")}</h2>
        <p className="lead">{t("codingSummary.desc")}</p>
        <Link href="/projects" className="button button-quiet">
          {t("codingSummary.cta")}
        </Link>
      </div>
      <div
        ref={carouselRef}
        className="posts"
        role="group"
        aria-label={t("codingSummary.posts")}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onPointerDown={() => setInteracted(true)}
        onKeyDown={() => setInteracted(true)}
      >
        <LinkedInPostCard key={LINKEDIN_POSTS[active].url} post={LINKEDIN_POSTS[active]} />
        <div className="posts-controls">
          <button type="button" className="icon-button" onClick={() => go(-1)} aria-label={t("codingSummary.prev")}>
            <ChevronLeft size={18} />
          </button>
          {LINKEDIN_POSTS.map((post, i) => (
            <button
              key={post.url}
              type="button"
              className="posts-dot"
              onClick={() => setActive(i)}
              aria-label={t("codingSummary.show", { number: i + 1 })}
              aria-current={i === active}
            />
          ))}
          <button type="button" className="icon-button" onClick={() => go(1)} aria-label={t("codingSummary.next")}>
            <ChevronRight size={18} />
          </button>
        </div>
      </div>
    </section>
  );
}

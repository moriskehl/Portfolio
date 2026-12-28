import FooterBar from "../components/FooterBar";

export default function Impressum() {
  return (
    <div className="page footer-stick">
      <main className="wrap legal-main" lang="de">
        <h1 className="title-page">Impressum</h1>

        <h2>Rechtlicher Hinweis</h2>
        <p>
          Dies ist eine rein private, nicht kommerzielle Webseite, die ausschließlich meiner persönlichen Darstellung dient.<br />
          Eine Rechts- oder Impressumspflicht nach § 5 TMG bzw. § 18 MStV besteht für diese Seite daher nicht.
        </p>

        <h2>Verantwortlich für den Inhalt & Kontakt</h2>
        <p>
          Moris Kehl<br />
          E-Mail: <a className="text-link" href="mailto:moris.kehl@gmail.com">moris.kehl@gmail.com</a>
        </p>

        <h2>Haftungsausschluss</h2>
        <p>
          Die Inhalte meiner Webseite wurden mit größter Sorgfalt erstellt. Für die Richtigkeit, Vollständigkeit und Aktualität der Inhalte kann ich jedoch keine Gewähr übernehmen.
        </p>
        <p>
          Diese Webseite kann Links zu externen Webseiten Dritter enthalten, auf deren Inhalte ich keinen Einfluss habe. Deshalb kann ich für diese fremden Inhalte auch keine Gewähr übernehmen. Für die Inhalte der verlinkten Seiten ist stets der jeweilige Anbieter oder Betreiber der Seiten verantwortlich.
        </p>

        <h2>Urheberrecht</h2>
        <p>
          Die durch mich erstellten Inhalte und Werke auf diesen Seiten unterliegen dem deutschen Urheberrecht. Die Bearbeitung, Verbreitung und jede Art der Verwertung außerhalb der Grenzen des Urheberrechtes bedürfen meiner schriftlichen Zustimmung.
        </p>
        <p>
          Das Bergpanorama am Seitenende zeigt die Allgäuer Alpen von Sonthofen aus. Höhendaten:{" "}
          <a className="text-link" href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md">Terrain Tiles von Mapzen und weiteren Quellen</a>.
        </p>
      </main>
      <footer>
        <FooterBar />
      </footer>
    </div>
  );
}

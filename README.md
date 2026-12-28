# Portfolio

Quellcode von [moriskehl.tech](https://moriskehl.tech), der persönlichen Website von Moris Kehl.

Die Seite gibt es auf Deutsch, Englisch und Französisch. Der Berg auf der Startseite ist ein 3D-Modell des Mount Hood, das Three.js im Browser live aus Textzeichen zeichnet.

## Technik

React, TypeScript, Vite, Tailwind CSS und Three.js. Ein kleiner Express-Server liefert die fertigen Dateien aus und leitet `/demo` an die Projekt-Demos weiter.

## Entwicklung

Benötigt werden Node.js 22 und pnpm.

```bash
pnpm install
pnpm dev      # Entwicklungsserver
pnpm check    # Typprüfung
pnpm build    # Website und Server nach dist/
pnpm start    # gebaute Version auf Port 3000
```

Alle Texte stehen in `client/src/locales`. Jeder Schlüssel muss in allen drei Sprachen vorhanden sein.

Das Bergpanorama im Footer zeigt die Allgäuer Alpen von Sonthofen aus. `scripts/skyline.py` berechnet es aus den [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) von Mapzen ([Quellen der Höhendaten](https://github.com/tilezen/joerd/blob/master/docs/attribution.md)).

## Projekt-Demos

Die Vorschauen auf der Projektseite sind echte, bedienbare Anwendungen. Beide laufen in einem Docker-Container:

| Adresse | Projekt |
| --- | --- |
| `/demo/abiball/` | [Abiball-Portal](https://github.com/moriskehl/Abiball) |
| `/demo/schluesselerlebnis/` | [Schlüsselerlebnis](https://github.com/moriskehl/Schluesselerlebnis) |

```bash
docker compose -f demos/compose.yml up -d --build
demos/check.sh http://localhost:3000
```

Der Testzugang für das Abiball-Portal ist `DEMO1S` mit dem Code `abiball-demo`. Alle Gäste sind erfunden, und die Daten werden stündlich zurückgesetzt.

Der Server erwartet die Demos unter `http://172.17.0.1:8099`. Mit der Umgebungsvariable `DEMO_ORIGIN` lässt sich eine andere Adresse einstellen.

## Lizenz

MIT

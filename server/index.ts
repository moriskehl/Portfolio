import express from "express";
import { createServer, request } from "http";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const demoOrigin = new URL(process.env.DEMO_ORIGIN || "http://172.17.0.1:8099");

// Forwards /demo/* to the demos container (see demos/).
const proxyDemo: express.RequestHandler = (req, res) => {
  // URL resolves dot segments, so nothing outside /demo can be requested.
  const url = new URL(`http://localhost${req.originalUrl}`);
  if (!/^\/demo(\/|$)/i.test(url.pathname)) {
    res.status(404).send("Not found");
    return;
  }

  const fail = () => {
    if (res.headersSent) res.destroy();
    else res.status(502).type("text").send("Demo derzeit nicht erreichbar.");
  };
  const upstream = request(
    {
      hostname: demoOrigin.hostname,
      port: demoOrigin.port,
      method: req.method,
      path: url.pathname + url.search,
      headers: {
        ...req.headers,
        connection: "close",
        "x-forwarded-host": req.headers.host,
        // A TLS proxy in front of this server already sets the header.
        "x-forwarded-proto": req.headers["x-forwarded-proto"] || req.protocol,
      },
      timeout: 10_000,
    },
    answer => {
      // Apache puts its internal port into its own redirects (missing slash).
      const { location } = answer.headers;
      if (location) answer.headers.location = location.replace(/^https?:\/\/[^/]+(?=\/demo\/)/i, "");
      res.writeHead(answer.statusCode!, answer.headers);
      answer.pipe(res);
      answer.on("error", fail);
    }
  );
  upstream.on("timeout", () => upstream.destroy(new Error("timeout")));
  upstream.on("error", fail);
  res.on("close", () => upstream.destroy());
  req.pipe(upstream);
};

async function startServer() {
  const app = express();
  const server = createServer(app);

  // Serve static files from dist/public in production
  const staticPath =
    process.env.NODE_ENV === "production"
      ? path.resolve(__dirname, "public")
      : path.resolve(__dirname, "..", "dist", "public");

  app.use("/demo", proxyDemo);
  app.use(express.static(staticPath));

  // Handle client-side routing - serve index.html for all routes
  app.get("*", (_req, res) => {
    res.sendFile(path.join(staticPath, "index.html"));
  });

  const port = process.env.PORT || 3000;

  server.listen(port, () => {
    console.log(`Server running on http://localhost:${port}/`);
  });
}

startServer().catch(console.error);

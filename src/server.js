require("dotenv").config();

const path = require("node:path");
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const morgan = require("morgan");
const animeRoutes = require("./routes/anime.routes");
const bffRoutes = require("./routes/bff.routes");
const downloadService = require("./services/download.service");
const { ApiError } = require("./utils/api-error");

const app = express();
const port = Number(process.env.PORT || 3100);

if (String(process.env.TRUST_PROXY).toLowerCase() === "true") {
  app.set("trust proxy", 1);
}

app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: false,
  })
);
// La API publica conserva CORS para clientes externos. El BFF es same-origin
// y no debe aceptar peticiones con credenciales desde otros origenes.
app.use(["/api/v1", "/api/anime1v", "/health"], cors());
app.use(express.json({ limit: "1mb" }));
app.use(morgan("dev"));

const downloadsDir = downloadService.getDownloadsDir();
const staticDownloadOptions = {
  index: false,
  fallthrough: false,
  setHeaders: (res, filePath) => {
    res.setHeader("Content-Disposition", `attachment; filename=\"${path.basename(filePath)}\"`);
  },
};

app.use("/downloads", express.static(downloadsDir, staticDownloadOptions));
app.use("/api/downloads", express.static(downloadsDir, staticDownloadOptions));

// Shell de la SPA en modo TV. Va antes del static para que /tv no colisione
// con la carpeta public/tv/ (que contiene los assets del modo). Express no
// distingue /tv de /tv/ por defecto, así que redirigimos la barra final para
// que las rutas relativas del shell resuelvan contra la raíz del sitio.
app.get("/tv", (req, res) => {
  if (req.path !== "/tv") {
    res.redirect(301, "/tv");
    return;
  }

  res.sendFile(path.join(__dirname, "../public/index.html"));
});
app.use(express.static(path.join(__dirname, "../public")));

app.get("/", (_req, res) => {
  res.status(200).json({
    success: true,
    message: "Anime1v API backend reconstruido",
    version: "1.0.0",
    endpoints: {
      modern: ["/api/v1/anime/search", "/api/v1/anime/info", "/api/v1/anime/episode"],
      legacy: ["/api/anime1v/search", "/api/anime1v/info", "/api/anime1v/episode"],
      bff: ["/api/bff/session", "/api/bff/anime/catalog", "/api/bff/anime/trending"],
    },
  });
});

app.get("/health", (_req, res) => {
  res.status(200).json({ success: true, status: "ok" });
});

app.use("/api/bff", bffRoutes);
app.use("/api/v1/anime", animeRoutes);
app.use("/api/anime1v", animeRoutes);

app.use((_req, _res, next) => {
  next(new ApiError(404, "Endpoint no encontrado"));
});

app.use((error, _req, res, _next) => {
  const statusCode = error.statusCode || 500;

  const response = {
    success: false,
    message: error.message || "Error interno del servidor",
  };

  if (process.env.NODE_ENV !== "production" && error.details) {
    response.error = error.details;
  }

  res.status(statusCode).json(response);
});

app.listen(port, '0.0.0.0', () => {
  // eslint-disable-next-line no-console
  console.log(`Anime1v API listening on http://0.0.0.0:${port}`);
});

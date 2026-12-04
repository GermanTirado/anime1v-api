const express = require("express");
const { ensureSession, requireCsrf } = require("../middlewares/session");
const { bffDailyRateLimit, bffIpDailyRateLimit } = require("../middlewares/rate-limit");
const controller = require("../controllers/anime.controller");
const { asyncHandler } = require("../utils/async-handler");

const router = express.Router();

// El proxy de imagenes no consume el cupo de la API ni necesita sesion: una
// vista puede cargar decenas de portadas. Su proteccion es la validacion SSRF.
router.get("/image-proxy", asyncHandler(controller.imageProxy));

// La red de seguridad por IP se aplica antes de crear la sesion para que un
// cliente abusivo no pueda llenar el almacenamiento de sesiones.
router.use(["/session", "/anime"], bffIpDailyRateLimit);

// Toda peticion al BFF recibe una sesion anonima con cookie HttpOnly.
router.use(ensureSession);

router.get("/session", (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.status(200).json({
    success: true,
    data: {
      csrfToken: req.session.csrfToken,
      createdAt: new Date(req.session.createdAt).toISOString(),
      expiresAt: new Date(req.session.expiresAt).toISOString(),
    },
  });
});

router.use("/anime", (req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  next();
});

router.use("/anime", bffDailyRateLimit, requireCsrf);

router.get("/anime/providers", asyncHandler(controller.listProviders));
router.get("/anime/search", asyncHandler(controller.searchAnime));
router.get("/anime/info", asyncHandler(controller.getAnimeInfo));
router.get("/anime/episode", asyncHandler(controller.getEpisodeLinks));
router.get("/anime/trending", asyncHandler(controller.getTrending));
router.get("/anime/catalog", asyncHandler(controller.getCatalog));
router.get("/anime/resolve", asyncHandler(controller.resolve));

module.exports = router;

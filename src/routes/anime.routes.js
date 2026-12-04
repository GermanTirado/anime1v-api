const express = require("express");
const { requireApiKey } = require("../middlewares/auth");
const { dailyRateLimit } = require("../middlewares/rate-limit");
const controller = require("../controllers/anime.controller");
const { asyncHandler } = require("../utils/async-handler");

const router = express.Router();

// Rutas publicas: no consumen la API Key ni el cupo diario.
router.get("/image-proxy", asyncHandler(controller.imageProxy));
router.get("/providers", asyncHandler(controller.listProviders));

router.use(requireApiKey, dailyRateLimit);

router.get("/search", asyncHandler(controller.searchAnime));
router.get("/info", asyncHandler(controller.getAnimeInfo));
router.get("/episode", asyncHandler(controller.getEpisodeLinks));
router.get("/trending", asyncHandler(controller.getTrending));
router.get("/catalog", asyncHandler(controller.getCatalog));
router.get("/resolve", asyncHandler(controller.resolve));

router.post("/download", asyncHandler(controller.createDownload));
router.get("/download/:id", asyncHandler(controller.getDownload));
router.post("/batch-download", asyncHandler(controller.createBatchDownload));
router.get("/batch/:id", asyncHandler(controller.getBatchDownload));

module.exports = router;

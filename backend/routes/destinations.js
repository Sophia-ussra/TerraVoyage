
const express = require("express");
const pool = require("../config/db");

const router = express.Router();

// GET : récupérer toutes les destinations
router.get("/", async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT
         id,
         name,
         country,
         description,
         image_url,
         price_per_person,
         created_at
       FROM public.destinations
       ORDER BY id DESC`
    );

    return res.json({
      success: true,
      destinations: result.rows,
    });
  } catch (error) {
    console.error("Erreur destinations :", error.message);

    return res.status(500).json({
      success: false,
      message: "Impossible de récupérer les destinations.",
    });
  }
});

// GET : récupérer une destination par son identifiant
router.get("/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isSafeInteger(id) || id <= 0) {
      return res.status(400).json({
        success: false,
        message: "Identifiant invalide.",
      });
    }

    const result = await pool.query(
      `SELECT
         id,
         name,
         country,
         description,
         image_url,
         price_per_person,
         created_at
       FROM public.destinations
       WHERE id = $1`,
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Destination introuvable.",
      });
    }

    return res.json({
      success: true,
      destination: result.rows[0],
    });
  } catch (error) {
    console.error("Erreur destination :", error.message);

    return res.status(500).json({
      success: false,
      message: "Impossible de récupérer cette destination.",
    });
  }
});

module.exports = router;
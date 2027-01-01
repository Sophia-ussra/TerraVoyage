
const express = require("express");
const pool = require("../config/db");
const {
  requireAuth,
  requireAdmin,
} = require("../middleware/auth");

const router = express.Router();

// GET : récupérer l'avis de l'utilisateur connecté pour une destination
router.get(
  "/destination/:destinationId/my-review",
  requireAuth,
  async (req, res) => {
    try {
      const destinationId = Number(req.params.destinationId);

      if (!Number.isSafeInteger(destinationId) || destinationId <= 0) {
        return res.status(400).json({
          success: false,
          message: "Identifiant de destination invalide.",
        });
      }

      const result = await pool.query(
        `SELECT
           id,
           destination_id,
           user_id,
           rating,
           comment,
           created_at
         FROM public.reviews
         WHERE destination_id = $1
           AND user_id = $2
         LIMIT 1`,
        [destinationId, req.user.id]
      );

      return res.json({
        success: true,
        review: result.rows[0] || null,
      });
    } catch (error) {
      console.error("Erreur récupération de mon avis :", error.message);

      return res.status(500).json({
        success: false,
        message: "Impossible de récupérer votre avis.",
      });
    }
  }
);

// GET : récupérer les avis paginés d'une destination
router.get("/destination/:destinationId", async (req, res) => {
  try {
    const destinationId = Number(req.params.destinationId);

    if (!Number.isSafeInteger(destinationId) || destinationId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Identifiant de destination invalide.",
      });
    }

    const pageValue = req.query.page ?? "1";
    const limitValue = req.query.limit ?? "10";

    if (
      typeof pageValue !== "string" ||
      !/^[1-9]\d*$/.test(pageValue) ||
      typeof limitValue !== "string" ||
      !/^[1-9]\d*$/.test(limitValue)
    ) {
      return res.status(400).json({
        success: false,
        message: "Paramètres de pagination invalides.",
      });
    }

    const page = Number(pageValue);
    const limit = Number(limitValue);

    if (
      !Number.isSafeInteger(page) ||
      !Number.isSafeInteger(limit) ||
      limit > 50 ||
      !Number.isSafeInteger((page - 1) * limit)
    ) {
      return res.status(400).json({
        success: false,
        message: "Paramètres de pagination invalides.",
      });
    }

    // Vérifier l'existence de la destination
    const destination = await pool.query(
      "SELECT id FROM public.destinations WHERE id = $1",
      [destinationId]
    );

    if (destination.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Destination introuvable.",
      });
    }

    const offset = (page - 1) * limit;

    // Récupérer les avis de la page demandée
    const reviewsResult = await pool.query(
      `SELECT
         r.id,
         r.destination_id,
         r.user_id,
         u.full_name AS author,
         r.rating,
         r.comment,
         r.created_at
       FROM public.reviews r
       JOIN public.users u ON u.id = r.user_id
       WHERE r.destination_id = $1
       ORDER BY r.created_at DESC, r.id DESC
       LIMIT $2 OFFSET $3`,
      [destinationId, limit, offset]
    );

    // Statistiques des avis
    const statsResult = await pool.query(
      `SELECT
         COUNT(*)::int AS total,
         COALESCE(ROUND(AVG(rating), 2), 0) AS average_rating
       FROM public.reviews
       WHERE destination_id = $1`,
      [destinationId]
    );

    const total = statsResult.rows[0].total;

    return res.json({
      success: true,
      reviews: reviewsResult.rows,
      statistics: {
        total,
        averageRating: Number(statsResult.rows[0].average_rating),
      },
      pagination: {
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error("Erreur récupération avis :", error.message);

    return res.status(500).json({
      success: false,
      message: "Impossible de récupérer les avis.",
    });
  }
});

// POST : ajouter un avis (connexion obligatoire)
router.post("/", requireAuth, async (req, res) => {
  try {
    if (
      !req.body ||
      typeof req.body !== "object" ||
      Array.isArray(req.body)
    ) {
      return res.status(400).json({
        success: false,
        message: "Format des données invalide.",
      });
    }

    const { destinationId, rating, comment } = req.body;

    // Validation de l'identifiant
    if (
      !Number.isSafeInteger(destinationId) ||
      destinationId <= 0
    ) {
      return res.status(400).json({
        success: false,
        message: "Identifiant de destination invalide.",
      });
    }

    // Validation de la note
    if (
      !Number.isInteger(rating) ||
      rating < 1 ||
      rating > 5
    ) {
      return res.status(400).json({
        success: false,
        message: "La note doit être comprise entre 1 et 5.",
      });
    }

    // Validation du commentaire
    if (
      comment !== undefined &&
      comment !== null &&
      typeof comment !== "string"
    ) {
      return res.status(400).json({
        success: false,
        message: "Format du commentaire invalide.",
      });
    }

    const normalizedComment =
      typeof comment === "string" ? comment.trim() : "";

    if (normalizedComment.length > 2000) {
      return res.status(400).json({
        success: false,
        message: "Le commentaire ne doit pas dépasser 2000 caractères.",
      });
    }

    // Vérifier l'existence de la destination
    const destination = await pool.query(
      "SELECT id FROM public.destinations WHERE id = $1",
      [destinationId]
    );

    if (destination.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Destination introuvable.",
      });
    }

    // Enregistrer l'avis
    const result = await pool.query(
      `INSERT INTO public.reviews
         (destination_id, user_id, rating, comment)
       VALUES ($1, $2, $3, $4)
       RETURNING id, destination_id, user_id, rating, comment, created_at`,
      [
        destinationId,
        req.user.id,
        rating,
        normalizedComment || null,
      ]
    );

    return res.status(201).json({
      success: true,
      message: "Votre avis a été enregistré.",
      review: result.rows[0],
    });
  } catch (error) {
    if (
      error.code === "23505" &&
      error.constraint === "reviews_one_per_user_destination"
    ) {
      return res.status(409).json({
        success: false,
        message: "Vous avez déjà publié un avis pour cette destination.",
      });
    }

    console.error("Erreur ajout avis :", error.message);

    return res.status(500).json({
      success: false,
      message: "Impossible d'enregistrer votre avis.",
    });
  }
});


// PATCH : modifier son propre avis
router.patch("/:reviewId", requireAuth, async (req, res) => {
  try {
    const reviewId = Number(req.params.reviewId);

    if (!Number.isSafeInteger(reviewId) || reviewId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Identifiant de l'avis invalide.",
      });
    }

    if (
      !req.body ||
      typeof req.body !== "object" ||
      Array.isArray(req.body)
    ) {
      return res.status(400).json({
        success: false,
        message: "Format des données invalide.",
      });
    }

    const allowedFields = ["rating", "comment"];
    const receivedFields = Object.keys(req.body);

    if (
      receivedFields.length === 0 ||
      receivedFields.some((field) => !allowedFields.includes(field))
    ) {
      return res.status(400).json({
        success: false,
        message: "Données de modification invalides.",
      });
    }

    const updates = [];
    const values = [];
    let index = 1;

    if (Object.hasOwn(req.body, "rating")) {
      const rating = req.body.rating;

      if (
        !Number.isInteger(rating) ||
        rating < 1 ||
        rating > 5
      ) {
        return res.status(400).json({
          success: false,
          message: "La note doit être comprise entre 1 et 5.",
        });
      }

      updates.push(`rating = $${index++}`);
      values.push(rating);
    }

    if (Object.hasOwn(req.body, "comment")) {
      const comment = req.body.comment;

      if (comment !== null && typeof comment !== "string") {
        return res.status(400).json({
          success: false,
          message: "Format du commentaire invalide.",
        });
      }

      const normalizedComment =
        typeof comment === "string" ? comment.trim() : "";

      if (normalizedComment.length > 2000) {
        return res.status(400).json({
          success: false,
          message: "Le commentaire ne doit pas dépasser 2000 caractères.",
        });
      }

      updates.push(`comment = $${index++}`);
      values.push(normalizedComment || null);
    }

    values.push(reviewId, req.user.id);

    const result = await pool.query(
      `UPDATE public.reviews
       SET ${updates.join(", ")}
       WHERE id = $${index++}
         AND user_id = $${index}
       RETURNING id, destination_id, user_id, rating, comment, created_at`,
      values
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Avis introuvable ou vous n'êtes pas autorisé à le modifier.",
      });
    }

    return res.json({
      success: true,
      message: "Votre avis a été modifié avec succès.",
      review: result.rows[0],
    });
  } catch (error) {
    console.error("Erreur modification avis :", error.message);

    return res.status(500).json({
      success: false,
      message: "Impossible de modifier votre avis.",
    });
  }
});

// DELETE : supprimer son propre avis
router.delete("/:reviewId", requireAuth, async (req, res) => {
  try {
    const reviewId = Number(req.params.reviewId);

    if (!Number.isSafeInteger(reviewId) || reviewId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Identifiant de l'avis invalide.",
      });
    }

    const result = await pool.query(
      `DELETE FROM public.reviews
       WHERE id = $1
         AND user_id = $2
       RETURNING id`,
      [reviewId, req.user.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Avis introuvable ou vous n'êtes pas autorisé à le supprimer.",
      });
    }

    return res.json({
      success: true,
      message: "Votre avis a été supprimé avec succès.",
    });
  } catch (error) {
    console.error("Erreur suppression avis :", error.message);

    return res.status(500).json({
      success: false,
      message: "Impossible de supprimer votre avis.",
    });
  }
});

// DELETE : supprimer un avis (administrateur uniquement)
router.delete(
  "/admin/:reviewId",
  requireAuth,
  requireAdmin,
  async (req, res) => {
    try {
      const reviewId = Number(req.params.reviewId);

      if (!Number.isSafeInteger(reviewId) || reviewId <= 0) {
        return res.status(400).json({
          success: false,
          message: "Identifiant de l'avis invalide.",
        });
      }

      const result = await pool.query(
        `DELETE FROM public.reviews
         WHERE id = $1
         RETURNING id`,
        [reviewId]
      );

      if (result.rows.length === 0) {
        return res.status(404).json({
          success: false,
          message: "Avis introuvable.",
        });
      }

      return res.json({
        success: true,
        message: "L'avis a été supprimé par l'administrateur.",
      });
    } catch (error) {
      console.error("Erreur suppression admin :", error.message);

      return res.status(500).json({
        success: false,
        message: "Impossible de supprimer cet avis.",
      });
    }
  }
);


module.exports = router;
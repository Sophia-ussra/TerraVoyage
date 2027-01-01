
const express = require("express");
const pool = require("../config/db");
const {
  requireAuth,
  requireAdmin,
} = require("../middleware/auth");

const router = express.Router();

// GET /api/users/me : récupérer son propre profil
router.get("/me", requireAuth, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT
         id,
         full_name,
         email,
         phone,
         role,
         email_verified,
         created_at
       FROM public.users
       WHERE id = $1`,
      [req.user.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Utilisateur introuvable.",
      });
    }

    return res.json({
      success: true,
      user: result.rows[0],
    });
  } catch (error) {
    console.error("Erreur récupération profil :", error.message);

    return res.status(500).json({
      success: false,
      message: "Impossible de récupérer votre profil.",
    });
  }
});

// PATCH /api/users/me : modifier son propre profil
router.patch("/me", requireAuth, async (req, res) => {
  try {
    // Vérifier le format des données reçues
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

    const allowedFields = ["fullName", "phone"];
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

    // Validation du nom
    if (Object.hasOwn(req.body, "fullName")) {
      const fullName = req.body.fullName;

      if (
        typeof fullName !== "string" ||
        !fullName.trim() ||
        fullName.trim().length > 100 ||
        /[\u0000-\u001F\u007F]/.test(fullName)
      ) {
        return res.status(400).json({
          success: false,
          message: "Le nom doit contenir entre 1 et 100 caractères.",
        });
      }

      updates.push(`full_name = $${index++}`);
      values.push(fullName.trim());
    }

    // Validation du téléphone
    if (Object.hasOwn(req.body, "phone")) {
      const phone = req.body.phone;

      if (phone !== null && typeof phone !== "string") {
        return res.status(400).json({
          success: false,
          message: "Numéro de téléphone invalide.",
        });
      }

      const normalizedPhone =
        typeof phone === "string" ? phone.trim() : "";

      if (normalizedPhone) {
        const digitCount = normalizedPhone.replace(/\D/g, "").length;

        if (
          !/^\+?[0-9\s().-]+$/.test(normalizedPhone) ||
          digitCount < 7 ||
          digitCount > 15 ||
          normalizedPhone.length > 30
        ) {
          return res.status(400).json({
            success: false,
            message: "Format du numéro de téléphone invalide.",
          });
        }
      }

      updates.push(`phone = $${index++}`);
      values.push(normalizedPhone || null);
    }

    values.push(req.user.id);

    const result = await pool.query(
      `UPDATE public.users
       SET ${updates.join(", ")}
       WHERE id = $${index}
       RETURNING
         id,
         full_name,
         email,
         phone,
         role,
         email_verified,
         created_at`,
      values
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Utilisateur introuvable.",
      });
    }

    return res.json({
      success: true,
      message: "Votre profil a été mis à jour.",
      user: result.rows[0],
    });
  } catch (error) {
    console.error("Erreur modification profil :", error.message);

    return res.status(500).json({
      success: false,
      message: "Impossible de modifier votre profil.",
    });
  }
});

// GET /api/users : liste paginée des utilisateurs, réservée à l'admin
router.get("/", requireAuth, requireAdmin, async (req, res) => {
  try {
    const pageValue = req.query.page ?? "1";
    const limitValue = req.query.limit ?? "10";
    const searchValue = req.query.search ?? "";

    // Validation de la pagination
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
      limit > 50
    ) {
      return res.status(400).json({
        success: false,
        message: "La limite doit être comprise entre 1 et 50.",
      });
    }

    // Validation de la recherche
    if (
      typeof searchValue !== "string" ||
      searchValue.trim().length > 100
    ) {
      return res.status(400).json({
        success: false,
        message: "Terme de recherche invalide (100 caractères maximum).",
      });
    }

    const search = searchValue.trim();
    const offset = (page - 1) * limit;

    const whereClause = search
      ? "WHERE full_name ILIKE $1 OR email ILIKE $1"
      : "";

    const searchPattern = `%${search}%`;

    // Compter le nombre total d'utilisateurs
    const countResult = await pool.query(
      `SELECT COUNT(*)::int AS total
       FROM public.users
       ${whereClause}`,
      search ? [searchPattern] : []
    );

    const total = countResult.rows[0].total;

    // Récupérer uniquement les utilisateurs de la page demandée
    const usersResult = await pool.query(
      `SELECT
         id,
         full_name,
         email,
         phone,
         role,
         email_verified,
         created_at
       FROM public.users
       ${whereClause}
       ORDER BY id DESC
       LIMIT $${search ? 2 : 1}
       OFFSET $${search ? 3 : 2}`,
      search
        ? [searchPattern, limit, offset]
        : [limit, offset]
    );

    return res.json({
      success: true,
      users: usersResult.rows,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error("Erreur chargement utilisateurs :", error.message);

    return res.status(500).json({
      success: false,
      message: "Impossible de récupérer les utilisateurs.",
    });
  }
});

module.exports = router;

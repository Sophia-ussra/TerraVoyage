const express = require("express");
const pool = require("../config/db");
const { requireAuth, requireAdmin } = require("../middleware/auth");
const { sendEmail } = require("../mailer");

const router = express.Router();

/* ------------------------------------------------------------------ */
/* PROTECTION                                                          */
/* ------------------------------------------------------------------ */

// Toutes les routes sont réservées aux administrateurs.
router.use(requireAuth, requireAdmin);

/* ------------------------------------------------------------------ */
/* UTILITAIRES                                                         */
/* ------------------------------------------------------------------ */

const MAX_INT4 = 2147483647;

function parseId(value) {
  const n = Number(value);

  return Number.isSafeInteger(n) && n > 0 && n <= MAX_INT4
    ? n
    : null;
}

function parsePositiveInt(value, fallback) {
  const n = Number(value);

  return Number.isSafeInteger(n) && n > 0
    ? n
    : fallback;
}

// Validation des liens d'images externes et chemins locaux.
function isSafeImageUrl(value) {
  if (typeof value !== "string" || !value.trim()) {
    return false;
  }

  const image = value.trim();

  // Liens HTTP/HTTPS
  if (/^https?:\/\//i.test(image)) {
    try {
      const url = new URL(image);

      return (
        ["http:", "https:"].includes(url.protocol) &&
        Boolean(url.hostname) &&
        !url.username &&
        !url.password
      );
    } catch {
      return false;
    }
  }

  // Chemins locaux : images/Paris.jpg
  return (
    /^\/?[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_.-]+)*$/.test(image) &&
    !image.split("/").includes("..")
  );
}

/* ------------------------------------------------------------------ */
/* VALIDATION DES DESTINATIONS                                         */
/* ------------------------------------------------------------------ */

function validateDestination(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return {
      error: "Données de destination invalides.",
    };
  }

  const {
    name,
    country,
    imageUrl,
    pricePerPerson,
    description,
  } = body;

  // Vérification des types.
  for (const value of [name, country, imageUrl, description]) {
    if (
      value !== undefined &&
      value !== null &&
      typeof value !== "string"
    ) {
      return {
        error: "Données de destination invalides.",
      };
    }
  }

  const cleanName = (name || "").trim();
  const cleanCountry = (country || "").trim();
  const cleanImage = (imageUrl || "").trim();
  const cleanDescription = (description || "").trim();

  if (cleanName.length < 2 || cleanName.length > 100) {
    return {
      error: "Le nom doit contenir entre 2 et 100 caractères.",
    };
  }

  if (cleanCountry.length > 100) {
    return {
      error: "Le pays ne peut pas dépasser 100 caractères.",
    };
  }

  if (cleanImage.length > 500) {
    return {
      error: "Le lien de l'image est trop long.",
    };
  }

  if (cleanImage && !isSafeImageUrl(cleanImage)) {
    return {
      error: "Le lien de l'image est invalide.",
    };
  }

  if (cleanDescription.length > 1000) {
    return {
      error: "La description ne peut pas dépasser 1000 caractères.",
    };
  }

  let price = null;

  if (
    pricePerPerson !== undefined &&
    pricePerPerson !== null &&
    pricePerPerson !== ""
  ) {
    if (
      typeof pricePerPerson !== "number" &&
      typeof pricePerPerson !== "string"
    ) {
      return {
        error: "Le prix est invalide.",
      };
    }

    const priceText = String(pricePerPerson).trim();

    if (!/^\d+(\.\d{1,2})?$/.test(priceText)) {
      return {
        error:
          "Le prix doit être un nombre valide avec maximum 2 décimales.",
      };
    }

    price = Number(priceText);

    if (
      !Number.isFinite(price) ||
      price < 0 ||
      price > 1000000
    ) {
      return {
        error: "Le prix doit être entre 0 et 1 000 000.",
      };
    }
  }

  return {
    data: {
      name: cleanName,
      country: cleanCountry || null,
      imageUrl: cleanImage || null,
      price,
      description: cleanDescription || null,
    },
  };
}

/* ------------------------------------------------------------------ */
/* DESTINATIONS : CRÉATION                                             */
/* ------------------------------------------------------------------ */

// POST /api/admin/destinations
router.post("/destinations", async (req, res) => {
  try {
    const { error, data } = validateDestination(req.body);

    if (error) {
      return res.status(400).json({
        success: false,
        message: error,
      });
    }

    // Vérifier si le nom existe déjà.
    const duplicate = await pool.query(
      `SELECT 1
       FROM public.destinations
       WHERE LOWER(name) = LOWER($1)
       LIMIT 1`,
      [data.name]
    );

    if (duplicate.rows.length > 0) {
      return res.status(409).json({
        success: false,
        message: "Une destination portant ce nom existe déjà.",
      });
    }

    const result = await pool.query(
      `INSERT INTO public.destinations
        (name, country, image_url, price_per_person, description)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING
        id,
        name,
        country,
        image_url,
        price_per_person,
        description`,
      [
        data.name,
        data.country,
        data.imageUrl,
        data.price,
        data.description,
      ]
    );

    return res.status(201).json({
      success: true,
      message: "Destination ajoutée avec succès.",
      destination: result.rows[0],
    });
  } catch (error) {
    if (error.code === "23505") {
      return res.status(409).json({
        success: false,
        message: "Cette destination existe déjà.",
      });
    }

    console.error("Erreur ajout destination :", error.message);

    return res.status(500).json({
      success: false,
      message: "Impossible d'ajouter la destination.",
    });
  }
});

/* ------------------------------------------------------------------ */
/* DESTINATIONS : MODIFICATION                                         */
/* ------------------------------------------------------------------ */

// PUT /api/admin/destinations/:id
router.put("/destinations/:id", async (req, res) => {
  try {
    const id = parseId(req.params.id);

    if (!id) {
      return res.status(400).json({
        success: false,
        message: "Identifiant de destination invalide.",
      });
    }

    const { error, data } = validateDestination(req.body);

    if (error) {
      return res.status(400).json({
        success: false,
        message: error,
      });
    }

    // Vérifier les doublons sans compter la destination actuelle.
    const duplicate = await pool.query(
      `SELECT 1
       FROM public.destinations
       WHERE LOWER(name) = LOWER($1)
         AND id <> $2
       LIMIT 1`,
      [data.name, id]
    );

    if (duplicate.rows.length > 0) {
      return res.status(409).json({
        success: false,
        message: "Une autre destination porte déjà ce nom.",
      });
    }

    const result = await pool.query(
      `UPDATE public.destinations
       SET
         name = $1,
         country = $2,
         image_url = $3,
         price_per_person = $4,
         description = $5
       WHERE id = $6
       RETURNING
         id,
         name,
         country,
         image_url,
         price_per_person,
         description`,
      [
        data.name,
        data.country,
        data.imageUrl,
        data.price,
        data.description,
        id,
      ]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Destination introuvable.",
      });
    }

    return res.json({
      success: true,
      message: "Destination modifiée avec succès.",
      destination: result.rows[0],
    });
  } catch (error) {
    if (error.code === "23505") {
      return res.status(409).json({
        success: false,
        message: "Une destination portant ce nom existe déjà.",
      });
    }

    console.error("Erreur modification destination :", error.message);

    return res.status(500).json({
      success: false,
      message: "Impossible de modifier la destination.",
    });
  }
});

/* ------------------------------------------------------------------ */
/* DESTINATIONS : SUPPRESSION                                          */
/* ------------------------------------------------------------------ */

// DELETE /api/admin/destinations/:id
router.delete("/destinations/:id", async (req, res) => {
  try {
    const id = parseId(req.params.id);

    if (!id) {
      return res.status(400).json({
        success: false,
        message: "Identifiant de destination invalide.",
      });
    }

    const result = await pool.query(
      `DELETE FROM public.destinations
       WHERE id = $1
       RETURNING id`,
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
      message: "Destination supprimée avec succès.",
    });
  } catch (error) {
    // 23503 : une autre table référence cette destination.
    if (error.code === "23503") {
      return res.status(409).json({
        success: false,
        message:
          "Suppression impossible : cette destination est encore utilisée ailleurs (réservations, avis, favoris...).",
      });
    }

    console.error("Erreur suppression destination :", error.message);

    return res.status(500).json({
      success: false,
      message: "Impossible de supprimer la destination.",
    });
  }
});

/* ------------------------------------------------------------------ */
/* AVIS : CONSULTATION                                                 */
/* ------------------------------------------------------------------ */

// GET /api/admin/reviews?page=1&limit=10&rating=5
router.get("/reviews", async (req, res) => {
  try {
    const page = Math.min(
      parsePositiveInt(req.query.page, 1),
      100000
    );

    const limit = Math.min(
      parsePositiveInt(req.query.limit, 10),
      50
    );

    const offset = (page - 1) * limit;

    // Filtre facultatif : note entre 1 et 5.
    let rating = null;

    if (req.query.rating !== undefined && req.query.rating !== "") {
      const ratingValue = Number(req.query.rating);

      if (
        !Number.isInteger(ratingValue) ||
        ratingValue < 1 ||
        ratingValue > 5
      ) {
        return res.status(400).json({
          success: false,
          message: "Le filtre de note doit être compris entre 1 et 5.",
        });
      }

      rating = ratingValue;
    }

    const [listResult, countResult, statsResult] =
      await Promise.all([
        pool.query(
          `SELECT
             r.id,
             r.user_id,
             r.destination_id,
             r.rating,
             r.comment,
             r.created_at,
             u.full_name AS author,
             d.name AS destination_name
           FROM public.reviews r
           LEFT JOIN public.users u
             ON u.id = r.user_id
           LEFT JOIN public.destinations d
             ON d.id = r.destination_id
           WHERE ($1::int IS NULL OR r.rating = $1)
           ORDER BY r.created_at DESC, r.id DESC
           LIMIT $2 OFFSET $3`,
          [rating, limit, offset]
        ),

        pool.query(
          `SELECT COUNT(*)::int AS total
           FROM public.reviews
           WHERE ($1::int IS NULL OR rating = $1)`,
          [rating]
        ),

        pool.query(
          `SELECT
             COUNT(*)::int AS total,
             COALESCE(
               ROUND(AVG(rating)::numeric, 1),
               0
             )::float AS average
           FROM public.reviews`
        ),
      ]);

    const filteredTotal = countResult.rows[0].total;

    return res.json({
      success: true,
      reviews: listResult.rows,

      pagination: {
        page,
        limit,
        total: filteredTotal,
        totalPages: Math.max(
          1,
          Math.ceil(filteredTotal / limit)
        ),
      },

      statistics: {
        total: statsResult.rows[0].total,
        averageRating: statsResult.rows[0].average,
      },
    });
  } catch (error) {
    console.error("Erreur chargement avis admin :", error.message);

    return res.status(500).json({
      success: false,
      message: "Impossible de charger les avis.",
    });
  }
});

/* ------------------------------------------------------------------ */
/* AVIS : SUPPRESSION                                                  */
/* ------------------------------------------------------------------ */

// DELETE /api/admin/reviews/:id
router.delete("/reviews/:id", async (req, res) => {
  try {
    const id = parseId(req.params.id);

    if (!id) {
      return res.status(400).json({
        success: false,
        message: "Identifiant d'avis invalide.",
      });
    }

    const result = await pool.query(
      `DELETE FROM public.reviews
       WHERE id = $1
       RETURNING id`,
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Avis introuvable.",
      });
    }

    return res.json({
      success: true,
      message: "Avis supprimé avec succès.",
    });
  } catch (error) {
    console.error("Erreur suppression avis admin :", error.message);

    return res.status(500).json({
      success: false,
      message: "Impossible de supprimer l'avis.",
    });
  }
});


/* ------------------------------------------------------------------ */
/* SUPPORT : CONSULTATION DES MESSAGES                                 */
/* ------------------------------------------------------------------ */

// GET /api/admin/support?page=1&limit=10&status=new&subject=reservation&search=test

router.get("/support", async (req, res) => {
  try {
    const page = Math.min(
      parsePositiveInt(req.query.page, 1),
      100000
    );

    const limit = Math.min(
      parsePositiveInt(req.query.limit, 10),
      50
    );

    const offset = (page - 1) * limit;

    const allowedStatuses = ["new", "read", "answered"];

    const allowedSubjects = [
      "reservation",
      "compte",
      "destination",
      "avis",
      "autre",
    ];

    let status = null;
    let subject = null;

    if (req.query.status) {
      if (!allowedStatuses.includes(req.query.status)) {
        return res.status(400).json({
          success: false,
          message: "Statut de message invalide.",
        });
      }

      status = req.query.status;
    }

    if (req.query.subject) {
      if (!allowedSubjects.includes(req.query.subject)) {
        return res.status(400).json({
          success: false,
          message: "Sujet de message invalide.",
        });
      }

      subject = req.query.subject;
    }

    const search = String(req.query.search || "")
      .trim()
      .slice(0, 100);

    const searchPattern = search ? `%${search}%` : null;

    const [listResult, countResult, statsResult] =
      await Promise.all([
        pool.query(
          `SELECT
             id,
             full_name,
             email,
             subject,
             reference,
             message,
             status,
             created_at
           FROM public.support_messages
           WHERE
             ($1::varchar IS NULL OR status = $1)
             AND ($2::varchar IS NULL OR subject = $2)
             AND (
               $3::varchar IS NULL
               OR full_name ILIKE $3
               OR email ILIKE $3
               OR message ILIKE $3
               OR COALESCE(reference, '') ILIKE $3
             )
           ORDER BY created_at DESC, id DESC
           LIMIT $4 OFFSET $5`,
          [status, subject, searchPattern, limit, offset]
        ),

        pool.query(
          `SELECT COUNT(*)::int AS total
           FROM public.support_messages
           WHERE
             ($1::varchar IS NULL OR status = $1)
             AND ($2::varchar IS NULL OR subject = $2)
             AND (
               $3::varchar IS NULL
               OR full_name ILIKE $3
               OR email ILIKE $3
               OR message ILIKE $3
               OR COALESCE(reference, '') ILIKE $3
             )`,
          [status, subject, searchPattern]
        ),

        pool.query(
          `SELECT
             COUNT(*)::int AS total,
             COUNT(*) FILTER (WHERE status = 'new')::int AS new,
             COUNT(*) FILTER (WHERE status = 'read')::int AS read,
             COUNT(*) FILTER (WHERE status = 'answered')::int AS answered
           FROM public.support_messages`
        ),
      ]);

    const total = countResult.rows[0].total;
    const statistics = statsResult.rows[0];

    return res.json({
      success: true,
      messages: listResult.rows,

      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },

      statistics,
    });
  } catch (error) {
    console.error("Erreur chargement messages support :", error.message);

    return res.status(500).json({
      success: false,
      message: "Impossible de charger les messages.",
    });
  }
});


/* ------------------------------------------------------------------ */
/* SUPPORT : MODIFICATION DU STATUT                                    */
/* ------------------------------------------------------------------ */

// PATCH /api/admin/support/:id/status

router.patch("/support/:id/status", async (req, res) => {
  try {
    const id = parseId(req.params.id);

    if (!id) {
      return res.status(400).json({
        success: false,
        message: "Identifiant de message invalide.",
      });
    }

    const allowedStatuses = ["new", "read", "answered"];

    const status = req.body?.status;

    if (
      typeof status !== "string" ||
      !allowedStatuses.includes(status)
    ) {
      return res.status(400).json({
        success: false,
        message: "Statut de message invalide.",
      });
    }

    const result = await pool.query(
      `UPDATE public.support_messages
       SET status = $1
       WHERE id = $2
       RETURNING
         id,
         full_name,
         email,
         subject,
         reference,
         message,
         status,
         created_at`,
      [status, id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Message introuvable.",
      });
    }

    return res.json({
      success: true,
      message: "Statut du message modifié avec succès.",
      supportMessage: result.rows[0],
    });
  } catch (error) {
    console.error("Erreur modification statut support :", error.message);

    return res.status(500).json({
      success: false,
      message: "Impossible de modifier le statut du message.",
    });
  }
});


/* ------------------------------------------------------------------ */
/* SUPPORT : ENVOI D'UNE RÉPONSE PAR E-MAIL                            */
/* ------------------------------------------------------------------ */

// POST /api/admin/support/:id/reply

router.post("/support/:id/reply", async (req, res) => {
  try {
    const id = parseId(req.params.id);

    if (!id) {
      return res.status(400).json({
        success: false,
        message: "Identifiant de message invalide.",
      });
    }

    const reply = String(req.body?.reply || "").trim();

    if (!reply) {
      return res.status(400).json({
        success: false,
        message: "Le contenu de la réponse est obligatoire.",
      });
    }

    if (reply.length > 5000) {
      return res.status(400).json({
        success: false,
        message: "La réponse ne doit pas dépasser 5000 caractères.",
      });
    }

    // Récupérer le message original
    const result = await pool.query(
      `SELECT id, full_name, email, subject, reference, status
       FROM public.support_messages
       WHERE id = $1`,
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Message introuvable.",
      });
    }

    const supportMessage = result.rows[0];

    // Vérifier l'adresse e-mail
    const email = String(supportMessage.email || "").trim();

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailRegex.test(email)) {
      return res.status(400).json({
        success: false,
        message: "Adresse e-mail du client invalide.",
      });
    }

    const subjects = {
      reservation: "Réservation",
      compte: "Compte",
      destination: "Destination",
      avis: "Avis",
      autre: "Autre",
    };

    const subjectLabel =
      subjects[supportMessage.subject] || "Support";

    // Échapper le contenu pour éviter l'injection HTML
    const escapeHtml = value =>
      String(value).replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[char]);

    const safeName = escapeHtml(supportMessage.full_name);
    const safeReply = escapeHtml(reply).replace(/\n/g, "<br>");

    // Envoyer l'e-mail avec Brevo
    await sendEmail({
      to: email,
      subject: `Réponse à votre demande - ${subjectLabel}`,
      text:
        `Bonjour ${supportMessage.full_name},\n\n` +
        `${reply}\n\n` +
        `Cordialement,\nL'équipe TerraVoyage`,

      html: `
        <div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;color:#333;line-height:1.7">
          <h2 style="color:#176b5b">TerraVoyage</h2>

          <p>Bonjour ${safeName},</p>

          <p>Nous avons traité votre demande concernant :
          <strong>${escapeHtml(subjectLabel)}</strong>.</p>

          <div style="padding:18px;background:#f5f7f6;border-radius:8px">
            ${safeReply}
          </div>

          <p>Merci de votre confiance.</p>

          <p>Cordialement,<br>
          <strong>L'équipe TerraVoyage</strong></p>
        </div>
      `,
    });

    // Mettre à jour le statut uniquement après l'envoi réussi
    const updateResult = await pool.query(
      `UPDATE public.support_messages
       SET status = 'answered'
       WHERE id = $1
       RETURNING id, status`,
      [id]
    );

    return res.json({
      success: true,
      message: "Réponse envoyée avec succès par e-mail.",
      supportMessage: updateResult.rows[0],
    });

  } catch (error) {
    console.error(
      "Erreur envoi réponse Support :",
      error.message
    );

    return res.status(500).json({
      success: false,
      message: "Échec de l'envoi de la réponse. Le statut n'a pas été modifié.",
    });
  }
});

/* ------------------------------------------------------------------ */
/* SUPPORT : SUPPRESSION                                               */
/* ------------------------------------------------------------------ */

// DELETE /api/admin/support/:id

router.delete("/support/:id", async (req, res) => {
  try {
    const id = parseId(req.params.id);

    if (!id) {
      return res.status(400).json({
        success: false,
        message: "Identifiant de message invalide.",
      });
    }

    const result = await pool.query(
      `DELETE FROM public.support_messages
       WHERE id = $1
       RETURNING id`,
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Message introuvable.",
      });
    }

    return res.json({
      success: true,
      message: "Message supprimé avec succès.",
    });
  } catch (error) {
    console.error("Erreur suppression message support :", error.message);

    return res.status(500).json({
      success: false,
      message: "Impossible de supprimer le message.",
    });
  }
});


module.exports = router;

const express = require("express");
const { rateLimit } = require("express-rate-limit");
const pool = require("../config/db");
const { requireAuth, requireAdmin } = require("../middleware/auth");

const router = express.Router();

/* ------------------------------------------------------------------ */
/* Utilitaires (à déplacer dans utils/ si tu veux)                     */
/* ------------------------------------------------------------------ */

const TIMEZONE = "Africa/Casablanca";
const MAX_YEARS_AHEAD = 2;

const ALLOWED_STATUSES = ["pending", "confirmed", "cancelled", "completed"];

// Transitions autorisées : cancelled et completed sont finaux
const STATUS_TRANSITIONS = {
  pending: ["confirmed", "cancelled"],
  confirmed: ["completed", "cancelled"],
  completed: [],
  cancelled: [],
};

const ALLOWED_BUDGETS = ["", "economique", "moyen", "confort", "premium"];

function isValidDate(value) {
  if (typeof value !== "string") return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;

  const date = new Date(`${value}T00:00:00Z`);

  return (
    !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  );
}

// Date du jour (YYYY-MM-DD) dans le fuseau du Maroc, quel que soit le serveur
function getTodayString() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function addYears(dateString, years) {
  const d = new Date(`${dateString}T00:00:00Z`);
  d.setUTCFullYear(d.getUTCFullYear() + years);
  return d.toISOString().slice(0, 10);
}

function isValidPhone(value) {
  if (typeof value !== "string") return false;

  const phoneDigits = value.replace(/\D/g, "");

  return (
    /^\+?[0-9\s().-]+$/.test(value) &&
    phoneDigits.length >= 8 &&
    phoneDigits.length <= 15
  );
}

const MAX_PAGE = 100000;

function parsePositiveInt(value, fallback) {
  if (typeof value !== "string" && typeof value !== "number") {
    return fallback;
  }

  const n = Number(value);

  return Number.isSafeInteger(n) && n > 0 ? n : fallback;
}
function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function validateReservationBody(body) {
  // Le body doit être un objet valide
  if (!isPlainObject(body)) {
    return { error: "Données de réservation invalides." };
  }

  const {
    fullName,
    email,
    phone,
    destination,
    departure,
    returnDate,
    travelers,
    budget,
    notes,
  } = body;

  // Types stricts : tous ces champs doivent être des chaînes
  if (
    typeof fullName !== "string" ||
    typeof email !== "string" ||
    typeof phone !== "string" ||
    typeof destination !== "string" ||
    typeof departure !== "string" ||
    typeof returnDate !== "string"
  ) {
    return { error: "Veuillez remplir tous les champs obligatoires." };
  }

  // Champs optionnels : absents, null ou chaîne
  if (notes !== undefined && notes !== null && typeof notes !== "string") {
    return { error: "Les notes sont invalides." };
  }

  if (budget !== undefined && budget !== null && typeof budget !== "string") {
    return { error: "Le budget sélectionné est invalide." };
  }

  // Nettoyage
  const cleanName = fullName.trim();
  const cleanEmail = email.trim();
  const cleanPhone = phone.trim();
  const cleanDestination = destination.trim();
  const cleanNotes = typeof notes === "string" ? notes.trim() || null : null;

  // Champs obligatoires (après nettoyage)
  if (
    !cleanName ||
    !cleanEmail ||
    !cleanPhone ||
    !cleanDestination ||
    !departure ||
    !returnDate ||
    travelers === undefined ||
    travelers === null ||
    travelers === ""
  ) {
    return { error: "Veuillez remplir tous les champs obligatoires." };
  }

  // Longueurs (après nettoyage)
  if (cleanName.length < 2 || cleanDestination.length < 2) {
    return { error: "Le nom et la destination sont trop courts." };
  }

  if (
    cleanName.length > 100 ||
    cleanEmail.length > 254 ||
    cleanDestination.length > 100 ||
    (cleanNotes && cleanNotes.length > 1000)
  ) {
    return { error: "Un des champs est trop long." };
  }

  // E-mail
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return { error: "Veuillez saisir une adresse e-mail valide." };
  }

  // Téléphone : caractères autorisés + 8 à 15 chiffres réels
  const phoneDigits = cleanPhone.replace(/\D/g, "");

  if (
    !isValidPhone(cleanPhone) ||
    phoneDigits.length < 8 ||
    phoneDigits.length > 15
  ) {
    return { error: "Veuillez saisir un numéro de téléphone valide." };
  }

  // Voyageurs : nombre ou chaîne de chiffres uniquement
  // (évite que true, [5] ou " " soient convertis en nombre par Number())
  const travelersIsValidType =
    typeof travelers === "number" ||
    (typeof travelers === "string" && /^\d{1,3}$/.test(travelers.trim()));

  const numberOfTravelers = travelersIsValidType ? Number(travelers) : NaN;

  if (
    !Number.isSafeInteger(numberOfTravelers) ||
    numberOfTravelers < 1 ||
    numberOfTravelers > 50
  ) {
    return { error: "Le nombre de voyageurs doit être entre 1 et 50." };
  }

  // Dates
  if (!isValidDate(departure) || !isValidDate(returnDate)) {
    return { error: "Veuillez saisir des dates valides." };
  }

  const today = getTodayString();
  const maxDate = addYears(today, MAX_YEARS_AHEAD);

  if (departure < today) {
    return { error: "La date de départ ne peut pas être dans le passé." };
  }

  if (departure > maxDate) {
    return {
      error: `La date de départ ne peut pas dépasser ${MAX_YEARS_AHEAD} ans.`,
    };
  }

  // Retour le même jour refusé ; remplace <= par < pour l'autoriser
  if (returnDate <= departure) {
    return {
      error: "La date de retour doit être postérieure à la date de départ.",
    };
  }

  if (returnDate > maxDate) {
    return {
      error: `La date de retour ne peut pas dépasser ${MAX_YEARS_AHEAD} ans.`,
    };
  }

  // Budget
  const cleanBudget = typeof budget === "string" ? budget.trim() : "";

  if (!ALLOWED_BUDGETS.includes(cleanBudget)) {
    return { error: "Le budget sélectionné est invalide." };
  }

  return {
    data: {
      fullName: cleanName,
      email: cleanEmail,
      phone: cleanPhone,
      destination: cleanDestination,
      departure,
      returnDate,
      travelers: numberOfTravelers,
      budget: cleanBudget || null,
      notes: cleanNotes,
    },
  };
}

/* ------------------------------------------------------------------ */
/* Rate limiting                                                       */
/* ------------------------------------------------------------------ */

const createReservationLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  limit: 10, // 10 demandes max par fenêtre
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Trop de demandes. Réessayez dans quelques minutes.",
  },
});

/* ------------------------------------------------------------------ */
/* Routes                                                              */
/* ------------------------------------------------------------------ */

// Statistiques admin
router.get("/stats", requireAuth, requireAdmin, async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        (SELECT COUNT(*) FROM public.users)::int
          AS users_count,
        (SELECT COUNT(*) FROM public.reservations)::int
          AS reservations_count,
        (SELECT COUNT(*)
         FROM public.reservations
         WHERE status = 'pending')::int
          AS pending_count
    `);

    return res.json({ success: true, stats: result.rows[0] });
  } catch (error) {
    console.error("Erreur statistiques admin :", error.message);

    return res.status(500).json({
      success: false,
      message: "Impossible de charger les statistiques.",
    });
  }
});

// Mes réservations
router.get("/mine", requireAuth, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT
         id,
         full_name,
         destination,
         departure_date,
         return_date,
         travelers,
         budget,
         status,
         created_at
       FROM public.reservations
       WHERE user_id = $1
       ORDER BY departure_date ASC, id DESC`,
      [req.user.id]
    );

    return res.json({ success: true, reservations: result.rows });
  } catch (error) {
    console.error("Erreur réservations personnelles :", error.message);

    return res.status(500).json({
      success: false,
      message: "Impossible de charger vos réservations.",
    });
  }
});

// Annuler ma réservation (uniquement si elle est encore "pending")
router.patch("/:id/cancel", requireAuth, async (req, res) => {
  try {
    const reservationId = Number(req.params.id);

    if (!Number.isInteger(reservationId) || reservationId < 1) {
      return res.status(400).json({
        success: false,
        message: "Identifiant de réservation invalide.",
      });
    }

    const result = await pool.query(
      `UPDATE public.reservations
       SET status = 'cancelled'
       WHERE id = $1
         AND user_id = $2
         AND status = 'pending'
       RETURNING id, status`,
      [reservationId, req.user.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message:
          "Réservation introuvable ou ne peut plus être annulée.",
      });
    }

    return res.json({
      success: true,
      message: "Votre réservation a été annulée.",
      reservation: result.rows[0],
    });
  } catch (error) {
    console.error("Erreur annulation réservation :", error.message);

    return res.status(500).json({
      success: false,
      message: "Impossible d'annuler la réservation.",
    });
  }
});

// Liste admin avec pagination : GET /?page=1&limit=20
router.get("/", requireAuth, requireAdmin, async (req, res) => {
  try {
    const page = Math.min(parsePositiveInt(req.query.page, 1), MAX_PAGE);
    const limit = Math.min(parsePositiveInt(req.query.limit, 20), 100);
    const offset = (page - 1) * limit;

    const [listResult, countResult] = await Promise.all([
      pool.query(
        `SELECT
           id,
           full_name,
           email,
           phone,
           destination,
           departure_date,
           return_date,
           travelers,
           budget,
           message,
           status,
           created_at
         FROM public.reservations
         ORDER BY created_at DESC, id DESC
         LIMIT $1 OFFSET $2`,
        [limit, offset]
      ),
      pool.query(`SELECT COUNT(*)::int AS total FROM public.reservations`),
    ]);

    const total = countResult.rows[0].total;

    return res.json({
      success: true,
      reservations: listResult.rows,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error("Erreur chargement réservations admin :", error.message);

    return res.status(500).json({
      success: false,
      message: "Impossible de charger les réservations.",
    });
  }
});

// Changer le statut (admin) avec contrôle des transitions
router.patch("/:id/status", requireAuth, requireAdmin, async (req, res) => {
  try {
    const reservationId = Number(req.params.id);
    const { status } = req.body;

    if (!Number.isInteger(reservationId) || reservationId < 1) {
      return res.status(400).json({
        success: false,
        message: "Identifiant de réservation invalide.",
      });
    }

    if (!ALLOWED_STATUSES.includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Le statut demandé est invalide.",
      });
    }

    const current = await pool.query(
      `SELECT status FROM public.reservations WHERE id = $1`,
      [reservationId]
    );

    if (current.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Réservation introuvable.",
      });
    }

    const currentStatus = current.rows[0].status;

    if (!STATUS_TRANSITIONS[currentStatus]?.includes(status)) {
      return res.status(409).json({
        success: false,
        message: `Impossible de passer de "${currentStatus}" à "${status}".`,
      });
    }

    // "AND status = $3" évite qu'un changement concurrent soit écrasé
    const result = await pool.query(
      `UPDATE public.reservations
       SET status = $1
       WHERE id = $2 AND status = $3
       RETURNING id, status`,
      [status, reservationId, currentStatus]
    );

    if (result.rows.length === 0) {
      return res.status(409).json({
        success: false,
        message: "Le statut a changé entre-temps. Rechargez la page.",
      });
    }

    return res.json({
      success: true,
      message: "Statut de la réservation mis à jour.",
      reservation: result.rows[0],
    });
  } catch (error) {
    console.error("Erreur modification du statut :", error.message);

    return res.status(500).json({
      success: false,
      message: "Impossible de modifier le statut de la réservation.",
    });
  }
});

// Créer une réservation

router.post("/", requireAuth, createReservationLimiter, async (req, res) => {
  let client;

  try {
    const { error, data } = validateReservationBody(req.body);

    if (error) {
      return res.status(400).json({
        success: false,
        message: error,
      });
    }

    client = await pool.connect();

    await client.query("BEGIN");

    // Verrouillage par utilisateur pour éviter deux réservations simultanées.
    await client.query(
      "SELECT pg_advisory_xact_lock($1::bigint)",
      [req.user.id]
    );

    // Vérifier si une réservation active chevauche cette période.
    const existing = await client.query(
      `SELECT
         id,
         destination,
         departure_date,
         return_date
       FROM public.reservations
       WHERE user_id = $1
         AND status IN ('pending', 'confirmed')
         AND departure_date <= $3
         AND return_date >= $2
       LIMIT 1`,
      [
        req.user.id,
        data.departure,
        data.returnDate,
      ]
    );

    if (existing.rows.length > 0) {
      await client.query("ROLLBACK");

      const conflict = existing.rows[0];

      return res.status(409).json({
        success: false,
        message: `Vous avez déjà une réservation active pour ${conflict.destination} pendant cette période. Veuillez choisir d'autres dates ou annuler votre réservation précédente.`,
        conflictingReservation: conflict,
      });
    }

    const result = await client.query(
      `INSERT INTO public.reservations
        (
          full_name,
          email,
          phone,
          destination,
          departure_date,
          return_date,
          travelers,
          budget,
          message,
          user_id
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
        RETURNING
          id,
          full_name,
          email,
          phone,
          destination,
          departure_date,
          return_date,
          travelers,
          budget,
          status,
          created_at`,
      [
        data.fullName,
        data.email,
        data.phone,
        data.destination,
        data.departure,
        data.returnDate,
        data.travelers,
        data.budget,
        data.notes,
        req.user.id,
      ]
    );

    await client.query("COMMIT");

    return res.status(201).json({
      success: true,
      message: "Votre réservation a été enregistrée.",
      reservation: result.rows[0],
    });

  } catch (error) {
    if (client) {
      await client.query("ROLLBACK").catch(() => { });
    }

    console.error("Erreur réservation :", error.message);

    return res.status(500).json({
      success: false,
      message: "Erreur lors de l'enregistrement de la réservation.",
    });

  } finally {
    if (client) {
      client.release();
    }
  }
});


module.exports = router;


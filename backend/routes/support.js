const express = require("express");
const rateLimit = require("express-rate-limit");
const pool = require("../config/db");

const router = express.Router();

/* ------------------------------------------------------------------ */
/* Configuration                                                       */
/* ------------------------------------------------------------------ */

const ALLOWED_SUBJECTS = [
  "reservation",
  "compte",
  "destination",
  "avis",
  "autre",
];

// 5 messages maximum par heure et par adresse IP
const supportLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message:
      "Vous avez envoyé trop de messages. Réessayez dans une heure ou écrivez-nous à contact@terravoyage.com.",
  },
});

function asTrimmedString(value) {
  return typeof value === "string" ? value.trim() : "";
}

/* ------------------------------------------------------------------ */
/* POST /api/support/messages  (public : visiteurs et utilisateurs)    */
/* ------------------------------------------------------------------ */

router.post("/messages", supportLimiter, async (req, res) => {
  try {
    const body = req.body;

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return res.status(400).json({
        success: false,
        message: "Message invalide.",
      });
    }

    // Champ piège : un robot le remplit, une personne ne le voit pas.
    // On répond « succès » sans rien enregistrer.
    if (asTrimmedString(body.website) !== "") {
      return res.status(201).json({
        success: true,
        message: "Votre message a bien été envoyé.",
      });
    }

    const fullName = asTrimmedString(body.fullName);
    const email = asTrimmedString(body.email);
    const subject = asTrimmedString(body.subject);
    const reference = asTrimmedString(body.reference);
    const message = asTrimmedString(body.message);

    if (fullName.length < 2 || fullName.length > 100) {
      return res.status(400).json({
        success: false,
        message: "Veuillez indiquer votre nom (2 à 100 caractères).",
      });
    }

    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({
        success: false,
        message: "Veuillez saisir une adresse e-mail valide.",
      });
    }

    if (!ALLOWED_SUBJECTS.includes(subject)) {
      return res.status(400).json({
        success: false,
        message: "Veuillez choisir un sujet valide.",
      });
    }

    if (reference.length > 30) {
      return res.status(400).json({
        success: false,
        message: "La référence est trop longue (30 caractères maximum).",
      });
    }

    if (message.length < 10 || message.length > 2000) {
      return res.status(400).json({
        success: false,
        message: "Votre message doit contenir entre 10 et 2000 caractères.",
      });
    }

    await pool.query(
      `INSERT INTO public.support_messages
         (full_name, email, subject, reference, message)
       VALUES ($1, $2, $3, $4, $5)`,
      [fullName, email, subject, reference || null, message]
    );

    return res.status(201).json({
      success: true,
      message:
        "Merci ! Votre message a bien été envoyé. Nous vous répondrons par e-mail.",
    });
  } catch (error) {
    console.error("Erreur message d'assistance :", error.message);

    return res.status(500).json({
      success: false,
      message: "Impossible d'envoyer votre message pour le moment.",
    });
  }
});

module.exports = router;

/*
 * ---------------------------------------------------------------
 * 1) À exécuter une seule fois dans PostgreSQL :
 * ---------------------------------------------------------------
 *
 * CREATE TABLE IF NOT EXISTS public.support_messages (
 *   id          serial       PRIMARY KEY,
 *   full_name   varchar(100) NOT NULL,
 *   email       varchar(254) NOT NULL,
 *   subject     varchar(20)  NOT NULL,
 *   reference   varchar(30),
 *   message     text         NOT NULL,
 *   status      varchar(20)  NOT NULL DEFAULT 'new'
 *               CHECK (status IN ('new', 'read', 'answered')),
 *   created_at  timestamptz  NOT NULL DEFAULT now()
 * );
 *
 * CREATE INDEX IF NOT EXISTS idx_support_messages_created
 *   ON public.support_messages (created_at DESC);
 *
 * ---------------------------------------------------------------
 * 2) À ajouter dans ton fichier principal (server.js / app.js) :
 * ---------------------------------------------------------------
 *
 * app.use("/api/support", require("./routes/support"));
 *
 * ---------------------------------------------------------------
 * 3) Lire les messages reçus (en attendant une page admin) :
 * ---------------------------------------------------------------
 *
 * SELECT id, full_name, email, subject, reference, message, status, created_at
 * FROM public.support_messages
 * ORDER BY created_at DESC;
 */
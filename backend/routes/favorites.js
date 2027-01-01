const express = require("express");
const rateLimit = require("express-rate-limit");
const pool = require("../config/db");
const { requireAuth } = require("../middleware/auth");

const router = express.Router();

/* ------------------------------------------------------------------ */
/* Utilitaires                                                         */
/* ------------------------------------------------------------------ */

const MAX_INT4 = 2147483647; // limite d'une colonne PostgreSQL "integer"
const MAX_SYNC_IDS = 100;

// Renvoie un identifiant valide ou null
function parseId(value) {
    const n = Number(value);
    return Number.isSafeInteger(n) && n > 0 && n <= MAX_INT4 ? n : null;
}

// Limite les écritures (ajout, suppression, synchronisation)
const writeLimiter = rateLimit({
    windowMs: 60 * 1000, // 1 minute
    limit: 60,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        success: false,
        message: "Trop d'actions en peu de temps. Réessayez dans un instant.",
    },
});

/* ------------------------------------------------------------------ */
/* Routes                                                              */
/* ------------------------------------------------------------------ */

// Mes favoris (avec les infos de chaque destination)
router.get("/", requireAuth, async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT
         d.id,
         d.name,
         d.country,
         d.image_url,
         d.price_per_person,
         f.created_at AS favorited_at
       FROM public.favorites f
       JOIN public.destinations d ON d.id = f.destination_id
       WHERE f.user_id = $1
       ORDER BY f.created_at DESC, d.id DESC`,
            [req.user.id]
        );

        return res.json({
            success: true,
            favorites: result.rows,
        });
    } catch (error) {
        console.error("Erreur chargement favoris :", error.message);

        return res.status(500).json({
            success: false,
            message: "Impossible de charger vos favoris.",
        });
    }
});

// Seulement les identifiants (léger, pratique pour afficher les cœurs)
router.get("/ids", requireAuth, async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT destination_id
       FROM public.favorites
       WHERE user_id = $1`,
            [req.user.id]
        );

        return res.json({
            success: true,
            ids: result.rows.map((row) => row.destination_id),
        });
    } catch (error) {
        console.error("Erreur chargement identifiants favoris :", error.message);

        return res.status(500).json({
            success: false,
            message: "Impossible de charger vos favoris.",
        });
    }
});

// Synchroniser une liste d'identifiants (ex. favoris enregistrés dans le navigateur)
router.post("/sync", requireAuth, writeLimiter, async (req, res) => {
    try {
        const rawIds = req.body && req.body.ids;

        if (!Array.isArray(rawIds)) {
            return res.status(400).json({
                success: false,
                message: "La liste des destinations est invalide.",
            });
        }

        if (rawIds.length > MAX_SYNC_IDS) {
            return res.status(400).json({
                success: false,
                message: `Vous ne pouvez pas synchroniser plus de ${MAX_SYNC_IDS} favoris à la fois.`,
            });
        }

        // Garder uniquement les identifiants valides, sans doublons
        const ids = [...new Set(rawIds.map(parseId).filter(Boolean))];

        if (ids.length === 0) {
            return res.json({ success: true, added: 0 });
        }

        // Les identifiants qui ne correspondent à aucune destination sont ignorés
        const result = await pool.query(
            `INSERT INTO public.favorites (user_id, destination_id)
       SELECT $1, d.id
       FROM public.destinations d
       WHERE d.id = ANY($2::int[])
       ON CONFLICT (user_id, destination_id) DO NOTHING
       RETURNING destination_id`,
            [req.user.id, ids]
        );

        return res.json({
            success: true,
            added: result.rowCount,
        });
    } catch (error) {
        console.error("Erreur synchronisation favoris :", error.message);

        return res.status(500).json({
            success: false,
            message: "Impossible de synchroniser vos favoris.",
        });
    }
});

// Ajouter une destination aux favoris (idempotent)
router.put("/:destinationId", requireAuth, writeLimiter, async (req, res) => {
    try {
        const destinationId = parseId(req.params.destinationId);

        if (!destinationId) {
            return res.status(400).json({
                success: false,
                message: "Identifiant de destination invalide.",
            });
        }

        const inserted = await pool.query(
            `INSERT INTO public.favorites (user_id, destination_id)
       SELECT $1, d.id
       FROM public.destinations d
       WHERE d.id = $2
       ON CONFLICT (user_id, destination_id) DO NOTHING
       RETURNING destination_id`,
            [req.user.id, destinationId]
        );

        if (inserted.rows.length === 1) {
            return res.status(201).json({
                success: true,
                message: "Destination ajoutée à vos favoris.",
                destinationId,
            });
        }

        // Rien d'inséré : soit déjà en favori, soit la destination n'existe pas
        const exists = await pool.query(
            `SELECT 1 FROM public.destinations WHERE id = $1`,
            [destinationId]
        );

        if (exists.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Destination introuvable.",
            });
        }

        return res.json({
            success: true,
            message: "Cette destination est déjà dans vos favoris.",
            destinationId,
        });
    } catch (error) {
        console.error("Erreur ajout favori :", error.message);

        return res.status(500).json({
            success: false,
            message: "Impossible d'ajouter cette destination aux favoris.",
        });
    }
});

// Retirer une destination des favoris (idempotent)
router.delete(
    "/:destinationId",
    requireAuth,
    writeLimiter,
    async (req, res) => {
        try {
            const destinationId = parseId(req.params.destinationId);

            if (!destinationId) {
                return res.status(400).json({
                    success: false,
                    message: "Identifiant de destination invalide.",
                });
            }

            const result = await pool.query(
                `DELETE FROM public.favorites
         WHERE user_id = $1 AND destination_id = $2`,
                [req.user.id, destinationId]
            );

            return res.json({
                success: true,
                message: "Destination retirée de vos favoris.",
                destinationId,
                removed: result.rowCount > 0,
            });
        } catch (error) {
            console.error("Erreur suppression favori :", error.message);

            return res.status(500).json({
                success: false,
                message: "Impossible de retirer cette destination des favoris.",
            });
        }
    }
);

module.exports = router;

/*
 * ---------------------------------------------------------------
 * 1) À exécuter une seule fois dans PostgreSQL :
 * ---------------------------------------------------------------
 *
 * CREATE TABLE IF NOT EXISTS public.favorites (
 *   user_id        integer     NOT NULL
 *                  REFERENCES public.users(id) ON DELETE CASCADE,
 *   destination_id integer     NOT NULL
 *                  REFERENCES public.destinations(id) ON DELETE CASCADE,
 *   created_at     timestamptz NOT NULL DEFAULT now(),
 *   PRIMARY KEY (user_id, destination_id)
 * );
 *
 * CREATE INDEX IF NOT EXISTS idx_favorites_user_created
 *   ON public.favorites (user_id, created_at DESC);
 *
 * (Si users.id ou destinations.id sont de type bigint, remplace
 *  "integer" par "bigint" et adapte "::int[]" en "::bigint[]".)
 *
 * ---------------------------------------------------------------
 * 2) À ajouter dans ton fichier principal (server.js / app.js) :
 * ---------------------------------------------------------------
 *
 * app.use("/api/favorites", require("./routes/favorites"));
 *
 * ---------------------------------------------------------------
 * Endpoints (tous protégés par requireAuth) :
 * ---------------------------------------------------------------
 *
 * GET    /api/favorites                    -> mes favoris + infos destination
 * GET    /api/favorites/ids                -> uniquement les identifiants
 * POST   /api/favorites/sync   { ids: [] } -> importe une liste d'identifiants
 * PUT    /api/favorites/:destinationId     -> ajoute (idempotent)
 * DELETE /api/favorites/:destinationId     -> retire (idempotent)
 */
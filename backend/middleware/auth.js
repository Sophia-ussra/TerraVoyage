
const jwt = require("jsonwebtoken");
const pool = require("../config/db");

/* ------------------------------------------------------------------ */
/* AUTHENTIFICATION                                                    */
/* ------------------------------------------------------------------ */

async function requireAuth(req, res, next) {
  const authorization = req.headers.authorization;

  // Vérifier le format Bearer Token.
  if (
    typeof authorization !== "string" ||
    !authorization.startsWith("Bearer ")
  ) {
    return res.status(401).json({
      success: false,
      message: "Veuillez vous connecter.",
    });
  }

  const token = authorization.slice(7).trim();

  if (!token || token.length > 4096) {
    return res.status(401).json({
      success: false,
      message: "Token invalide.",
    });
  }

  // Vérifier la configuration JWT.
  if (
    typeof process.env.JWT_SECRET !== "string" ||
    process.env.JWT_SECRET.length < 32
  ) {
    console.error("JWT_SECRET absent ou trop court.");

    return res.status(500).json({
      success: false,
      message: "Erreur de configuration du serveur.",
    });
  }

  let decoded;

  // Vérification du JWT.
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET, {
      algorithms: ["HS256"],
    });
  } catch (error) {
    return res.status(401).json({
      success: false,
      message: "Session invalide ou expirée. Veuillez vous reconnecter.",
    });
  }

  // Vérification de la structure du token.
  if (
    !decoded ||
    typeof decoded !== "object" ||
    typeof decoded.sub !== "string" ||
    !/^[1-9]\d*$/.test(decoded.sub) ||
    !Number.isSafeInteger(Number(decoded.sub))
  ) {
    return res.status(401).json({
      success: false,
      message: "Token invalide.",
    });
  }

  // Vérifier l'utilisateur, son email et son rôle.
  try {
    const result = await pool.query(
      `SELECT id, email_verified, role
       FROM public.users
       WHERE id = $1
       LIMIT 1`,
      [decoded.sub]
    );

    if (result.rows.length === 0) {
      return res.status(401).json({
        success: false,
        message: "Utilisateur introuvable.",
      });
    }

    const user = result.rows[0];

    // Email non vérifié.
    if (user.email_verified !== true) {
      return res.status(403).json({
        success: false,
        message: "Veuillez vérifier votre adresse email.",
      });
    }

    // Informations fiables provenant de PostgreSQL.
    req.user = {
      id: String(user.id),
      role: user.role,
    };

    return next();
  } catch (error) {
    console.error("Erreur authentification :", error.message);

    return res.status(500).json({
      success: false,
      message: "Impossible de vérifier votre session.",
    });
  }
}

/* ------------------------------------------------------------------ */
/* AUTORISATION ADMINISTRATEUR                                         */
/* ------------------------------------------------------------------ */

function requireAdmin(req, res, next) {
  if (!req.user || !req.user.id) {
    return res.status(401).json({
      success: false,
      message: "Authentification requise.",
    });
  }

  // Le rôle provient directement de PostgreSQL,
  // récupéré par requireAuth pour cette requête.
  if (req.user.role !== "admin") {
    return res.status(403).json({
      success: false,
      message: "Accès réservé aux administrateurs.",
    });
  }

  return next();
}

/* ------------------------------------------------------------------ */
/* EXPORT                                                              */
/* ------------------------------------------------------------------ */

module.exports = {
  requireAuth,
  requireAdmin,
};
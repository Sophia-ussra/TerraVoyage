
const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const pool = require("../config/db");
const { requireAuth } = require("../middleware/auth");
const crypto = require("crypto");
const { sendEmail } = require("../mailer");

const router = express.Router();

function createToken(user) {
  if (!process.env.JWT_SECRET) {
    throw new Error("JWT_SECRET manque dans le fichier .env");
  }

  return jwt.sign(
    { sub: String(user.id) },
    process.env.JWT_SECRET,
    { expiresIn: "2h" }
  );
}

function createEmailVerificationToken() {
  return crypto.randomBytes(32).toString("hex");
}

function createEmailVerificationCode() {
  return crypto.randomInt(100000, 1000000).toString();
}

router.post("/register", async (req, res) => {
  try {
    const {
      firstName,
      lastName,
      email,
      phone,
      password,
    } = req.body;

    if (
      typeof firstName !== "string" ||
      typeof lastName !== "string" ||
      typeof email !== "string" ||
      typeof password !== "string" ||
      !firstName.trim() ||
      !lastName.trim() ||
      !email.trim() ||
      password.length < 8
    ) {
      return res.status(400).json({
        success: false,
        message: "Vérifiez les champs obligatoires et le mot de passe (8 caractères minimum).",
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      return res.status(400).json({
        success: false,
        message: "Veuillez saisir une adresse e-mail valide.",
      });
    }


    const fullName = `${firstName.trim()} ${lastName.trim()}`;
    const passwordHash = await bcrypt.hash(password, 12);

    const verificationToken = createEmailVerificationToken();

    const verificationTokenHash = crypto
      .createHash("sha256")
      .update(verificationToken)
      .digest("hex");

    const verificationExpires = new Date(Date.now() + 60 * 60 * 1000);

    const verificationUrl =
      `${process.env.API_BASE_URL || "http://localhost:5000"}/api/auth/verify-email?token=${encodeURIComponent(verificationToken)}`;

    const verificationCode = createEmailVerificationCode();

    const verificationCodeHash = crypto
      .createHash("sha256")
      .update(verificationCode)
      .digest("hex");

    const verificationCodeExpires = new Date(
      Date.now() + 15 * 60 * 1000
    );
    console.log("REGISTER VERIFICATION DEBUG:", {
      email: normalizedEmail,
      verificationTokenExists: Boolean(verificationTokenHash),
      verificationExpires,
    });

    const result = await pool.query(
      `INSERT INTO public.users
   (
     full_name,
     email,
     phone,
     password_hash,
     email_verified,
     email_verification_token,
     email_verification_expires,
     email_verification_code,
     email_verification_code_expires
   )
   VALUES ($1, $2, $3, $4, FALSE, $5, $6, $7, $8)
   RETURNING id, full_name, email, phone, role, created_at`,
      [
        fullName,
        normalizedEmail,
        typeof phone === "string" ? phone.trim() || null : null,
        passwordHash,
        verificationTokenHash,
        verificationExpires,
        verificationCodeHash,
        verificationCodeExpires,
      ]
    );

    const user = result.rows[0];

    const safeFullName = fullName.replace(/[&<>"']/g, (char) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    })[char]);

    await sendEmail({
      to: normalizedEmail,
      subject: "Bienvenue chez TerraVoyage | Vérifiez votre compte",

      text: `Bonjour ${fullName},

        Bienvenue chez TerraVoyage !

        Nous sommes ravis de vous accueillir.

        Pour activer votre compte, choisissez l'une des deux méthodes :

        1. Vérification par lien :
        ${verificationUrl}

        Ce lien expire dans une heure.

        2. Vérification par code :
        ${verificationCode}

        Ce code expire dans 15 minutes.

        Une seule méthode suffit pour confirmer votre adresse email.

        Si vous n'êtes pas à l'origine de cette inscription, ignorez cet email.

        L'équipe TerraVoyage`,

      html: `
          <div style="
              margin:0;
              padding:40px 15px;
              background-color:#f3f5ef;
              font-family:Arial,Helvetica,sans-serif;
            ">

            <div style="
                max-width:580px;
                margin:0 auto;
                background:#ffffff;
                border-radius:18px;
                overflow:hidden;
                box-shadow:0 8px 30px rgba(20,50,35,0.08);
              ">

              <div style="
                  background:#164b3b;
                  padding:30px 25px;
                  text-align:center;
                ">
                <div style="
                    color:#ffffff;
                    font-size:28px;
                    font-weight:bold;
                    letter-spacing:1px;
                  ">
                  Terra<span style="color:#c6d9a5;">Voyage</span>
                </div>

                <p style="
                    color:#dce8df;
                    font-size:13px;
                    letter-spacing:2px;
                    margin-bottom:0;
                  ">
                  EXPLORE • DISCOVER • EXPERIENCE
                </p>
              </div>

              <div style="padding:35px 30px;text-align:center;">

                <div style="font-size:38px;margin-bottom:15px;">
                  ✈️  
                </div>

                <h1 style="
                    color:#164b3b;
                    font-size:25px;
                    margin:0 0 15px;
                  ">
                  Bienvenue chez TerraVoyage !
                </h1>

                <p style="
                    color:#606b64;
                    font-size:15px;
                    line-height:1.8;
                  ">
                  Bonjour <strong>${safeFullName}</strong>,<br>
                  Merci d'avoir rejoint notre communauté.
                  Il ne vous reste qu'une étape pour commencer votre aventure !
                </p>

                <div style="
                    height:1px;
                    background:#e8eee8;
                    margin:28px 0;
                "></div>

                <h2 style="
                    color:#164b3b;
                    font-size:18px;
                  ">
                  Vérification par lien
                </h2>

                <p style="
                    color:#69756e;
                    font-size:14px;
                    line-height:1.7;
                  ">
                  Cliquez sur le bouton ci-dessous pour confirmer
                  votre adresse email.
                </p>

                <a href="${verificationUrl}" style="
                    display:inline-block;
                    padding:15px 28px;
                    background:#236b50;
                    color:#ffffff;
                    text-decoration:none;
                    font-weight:bold;
                    font-size:14px;
                    border-radius:8px;
                    margin:12px 0;
                  ">
                  Vérifier mon adresse email
                </a>

                <p style="color:#89938c;font-size:12px;">
                  Ce lien expire dans 1 heure.
                </p>

                <div style="
                    height:1px;
                    background:#e8eee8;
                  margin:28px 0;
                "></div>

                <h2 style="
                    color:#164b3b;
                    font-size:18px;
                  ">
                  Ou utiliser votre code OTP
                </h2>

                <p style="
                    color:#69756e;
                    font-size:14px;
                    line-height:1.7;
                  ">
                  Saisissez ce code à 6 chiffres sur la page
                  de vérification de TerraVoyage.
                </p>

                <div style="
                    display:inline-block;
                    background:#f0f5ed;
                    border:1px dashed #8aa78e;
                    border-radius:12px;
                    padding:18px 30px;
                    margin:12px 0;
                  ">
                  <div style="
                      color:#164b3b;
                      font-size:32px;
                      font-weight:bold;
                      letter-spacing:9px;
                    ">
                    ${verificationCode}
                  </div>
                </div>

                <p style="color:#89938c;font-size:12px;">
                  Ce code expire dans 15 minutes.
                </p>

                <div style="
                    background:#f8f8f2;
                    border-radius:9px;
                    padding:14px;
                    margin-top:25px;
                  ">
                  <p style="
                      color:#526458;
                      font-size:13px;
                      line-height:1.7;
                      margin:0;
                    ">
                    <strong>Important :</strong>
                      Une seule méthode suffit pour vérifier votre adresse email.
                      Vous pouvez utiliser le lien ou le code.
                  </p>
                </div>

              </div>

              <div style="
                  background:#f5f7f2;
                  padding:24px;
                  text-align:center;
                ">
                <p style="
                    color:#164b3b;
                    font-size:14px;
                    font-weight:bold;
                  ">
                  Votre prochaine aventure commence ici.
                </p>

                <p style="
                    color:#89938c;
                    font-size:12px;
                    line-height:1.7;
                  ">
                  Si vous n'êtes pas à l'origine de cette inscription,
                  vous pouvez ignorer cet email.
                  <br>
                  © ${new Date().getFullYear()} TerraVoyage. Tous droits réservés.
                </p>
              </div>

            </div>
          </div>
        `,
    });


    return res.status(201).json({
      success: true,
      message: "Compte créé. Consultez votre boîte email pour confirmer votre adresse.",
      user: {
        id: user.id,
        full_name: user.full_name,
        email: user.email,
      },
    });

  } catch (error) {
    if (error.code === "23505") {
      return res.status(409).json({
        success: false,
        message: "Cette adresse e-mail possède déjà un compte.",
      });
    }

    console.error("Erreur inscription :", error.message);

    return res.status(500).json({
      success: false,
      message: "Impossible de créer le compte pour le moment.",
    });
  }
});

router.get("/verify-email", async (req, res) => {
  try {
    const { token } = req.query;

    if (typeof token !== "string" || !token.trim()) {
      return res.status(400).json({
        success: false,
        message: "Lien de vérification invalide.",
      });
    }

    const tokenHash = crypto
      .createHash("sha256")
      .update(token)
      .digest("hex");

    const result = await pool.query(
      `UPDATE public.users
       SET email_verified = TRUE,
           email_verification_token = NULL,
           email_verification_expires = NULL,
           email_verification_code = NULL,
           email_verification_code_expires = NULL
       WHERE email_verification_token = $1
         AND email_verification_expires > NOW()
         AND email_verified = FALSE
       RETURNING id, full_name, email`,
      [tokenHash]
    );

    if (result.rows.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Lien invalide, expiré ou déjà utilisé.",
      });
    }

    return res.redirect(
      "http://127.0.0.1:5500/frontend/login.html?verified=1"
    );

  } catch (error) {
    console.error("Erreur vérification email :", error.message);

    return res.status(500).json({
      success: false,
      message: "Impossible de vérifier votre adresse email pour le moment.",
    });
  }
});

router.post("/verify-email-code", async (req, res) => {
  try {
    const { email, code } = req.body;

    if (
      typeof email !== "string" ||
      !email.trim() ||
      typeof code !== "string" ||
      !/^\d{6}$/.test(code)
    ) {
      return res.status(400).json({
        success: false,
        message: "Veuillez saisir une adresse email et un code valide à 6 chiffres.",
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    const codeHash = crypto
      .createHash("sha256")
      .update(code)
      .digest("hex");

    const result = await pool.query(
      `UPDATE public.users
       SET email_verified = TRUE,
           email_verification_token = NULL,
           email_verification_expires = NULL,
           email_verification_code = NULL,
           email_verification_code_expires = NULL
       WHERE email = $1
         AND email_verification_code = $2
         AND email_verification_code_expires > NOW()
         AND email_verified = FALSE
       RETURNING id, full_name, email`,
      [normalizedEmail, codeHash]
    );

    if (result.rows.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Code invalide, expiré ou déjà utilisé.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Votre adresse email a été vérifiée avec succès ! Vous pouvez maintenant vous connecter.",
    });

  } catch (error) {
    console.error("Erreur vérification code OTP :", error.message);

    return res.status(500).json({
      success: false,
      message: "Impossible de vérifier votre adresse email pour le moment.",
    });
  }
});


router.post("/resend-verification", async (req, res) => {
  try {
    const { email } = req.body;

    if (typeof email !== "string" || !email.trim()) {
      return res.status(400).json({
        success: false,
        message: "Veuillez saisir votre adresse email.",
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    const result = await pool.query(
      `SELECT id, full_name, email, email_verified
       FROM public.users
       WHERE email = $1`,
      [normalizedEmail]
    );

    const user = result.rows[0];
    if (!user || user.email_verified) {
      return res.status(200).json({
        success: true,
        message: "Si un compte non vérifié correspond à cette adresse, un nouvel email de vérification a été envoyé.",
      });
    }

    const verificationToken = createEmailVerificationToken();

    const verificationTokenHash = crypto
      .createHash("sha256")
      .update(verificationToken)
      .digest("hex");

    const verificationExpires = new Date(Date.now() + 60 * 60 * 1000);

    const verificationCode = createEmailVerificationCode();

    const verificationCodeHash = crypto
      .createHash("sha256")
      .update(verificationCode)
      .digest("hex");

    const verificationCodeExpires = new Date(
      Date.now() + 15 * 60 * 1000
    );

    await pool.query(
      `UPDATE public.users
      SET email_verification_token = $1,
        email_verification_expires = $2,
        email_verification_code = $3,
        email_verification_code_expires = $4
      WHERE id = $5`,
      [
        verificationTokenHash,
        verificationExpires,
        verificationCodeHash,
        verificationCodeExpires,
        user.id,
      ]
    );

    const verificationUrl =
      `${process.env.API_BASE_URL || "http://localhost:5000"}/api/auth/verify-email?token=${encodeURIComponent(verificationToken)}`;

    const safeFullName = user.full_name.replace(/[&<>"']/g, (char) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    }[char]));

    await sendEmail({
      to: normalizedEmail,
      subject: "Votre nouveau code de vérification - TerraVoyage",

      text: `Bonjour ${user.full_name},

        Vous avez demandé une nouvelle vérification de votre adresse email.

        Votre code de vérification : ${verificationCode}

        Ce code expire dans 15 minutes.

        Vous pouvez également vérifier votre adresse en cliquant sur ce lien : ${verificationUrl}

        Le lien expire dans une heure

        Vous pouvez utiliser le code OU le lien. Une seule méthode suffit.

        L'équipe TerraVoyage`,

      html: `
        <!DOCTYPE html>
        <html lang="fr">
        <head>
          <meta charset="UTF-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <title>Vérification TerraVoyage</title>
        </head>
        <body style="margin:0; padding:30px 12px; background-color:#f4f5ef; font-family:Arial,sans-serif;">
          <div style="max-width:560px; margin:0 auto; background:#ffffff; border-radius:16px; overflow:hidden;">
            <div style="background:#174c3c; padding:35px 25px; text-align:center;">
              <h1 style="margin:0; color:#ffffff; font-size:28px; letter-spacing:1px;">
                TerraVoyage
              </h1>
              <p style="color:#dce9df; margin:12px 0 0; font-size:14px;">
                Découvrez le monde, voyagez autrement.
              </p>
            </div>
            <div style="padding:35px 28px; color:#333333;">
              <h2 style="color:#174c3c; font-size:22px;">
                Bonjour ${safeFullName} !
              </h2>
              <p style="font-size:15px; line-height:1.7; color:#555;">
                Vous avez demandé un nouveau code de vérification
                pour votre compte TerraVoyage.
              </p>
              <p style="font-size:15px; color:#555; text-align:center; margin-top:30px;">
                Votre code de vérification
              </p>
              <div style="background:#f0f5ef; border:1px dashed #6c9b7d; border-radius:12px; padding:22px; text-align:center;">
                <span style="font-size:34px; font-weight:bold; letter-spacing:9px; color:#174c3c;">
                  ${verificationCode}
                </span>
              </div>
              <p style="text-align:center; font-size:13px; color:#a36d2c; margin-top:12px;">
                Ce code expire dans 15 minutes.
              </p>
              <div style="text-align:center; margin:30px 0 20px;">
                <p style="font-size:14px; color:#555; margin-bottom:18px;">
                  Vous pouvez également vérifier votre adresse avec le lien :
                </p>
                <a href="${verificationUrl}"
                  style="display:inline-block; background:#1d654d; color:#ffffff; text-decoration:none; padding:15px 28px; border-radius:8px; font-weight:bold; font-size:14px;">
                  Vérifier mon adresse email
                </a>
              </div>
              <p style="font-size:13px; line-height:1.7; color:#777; text-align:center;">
                Le lien expire dans une heure.
                <br>
                Vous pouvez utiliser le code ou le lien :
                une seule méthode suffit.
              </p>
              <hr style="border:none; border-top:1px solid #eeeeee; margin:28px 0;">
              <p style="font-size:12px; color:#999; line-height:1.6; text-align:center;">
                Si vous n'avez pas demandé cette vérification,
                vous pouvez ignorer cet email.
                <br><br>
                © TerraVoyage — Tous droits réservés.
              </p>
            </div>
          </div>
        </body>
        </html>
       `,
    });

    return res.status(200).json({
      success: true,
      message: "Si un compte non vérifié correspond à cette adresse, un nouvel email de vérification a été envoyé.",
    });

  } catch (error) {
    console.error("Erreur renvoi email :", error.message);

    return res.status(500).json({
      success: false,
      message: "Impossible d'envoyer un nouvel email pour le moment.",
    });
  }
});



router.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    if (
      typeof email !== "string" ||
      typeof password !== "string" ||
      !email.trim() ||
      !password
    ) {
      return res.status(400).json({
        success: false,
        message: "Veuillez saisir votre e-mail et votre mot de passe.",
      });
    }

    const result = await pool.query(
      `SELECT
        id,
        full_name,
        email,
        phone,
        password_hash,
        role,
        email_verified
      FROM public.users
      WHERE email = $1`,
      [email.trim().toLowerCase()]
    );

    const user = result.rows[0];

    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      return res.status(401).json({
        success: false,
        message: "Adresse e-mail ou mot de passe incorrect.",
      });
    }

    if (!user.email_verified) {
      return res.status(403).json({
        success: false,
        message: "Veuillez vérifier votre adresse email avant de vous connecter.",
        canResendVerification: true,
      });
    }

    const token = createToken(user);

    return res.json({
      success: true,
      message: "Connexion réussie.",
      token,
      user: {
        id: user.id,
        full_name: user.full_name,
        email: user.email,
        phone: user.phone,
        role: user.role,
      },
    });
  } catch (error) {
    console.error("Erreur connexion :", error.message);

    return res.status(500).json({
      success: false,
      message: "Impossible de vous connecter pour le moment.",
    });
  }
});


router.get("/me", requireAuth, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT id, full_name, email, phone, role, created_at
       FROM public.users
       WHERE id = $1`,
      [req.user.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Compte introuvable.",
      });
    }

    return res.json({
      success: true,
      user: result.rows[0],
    });
  } catch (error) {
    console.error("Erreur profil :", error.message);

    return res.status(500).json({
      success: false,
      message: "Impossible de charger votre profil.",
    });
  }
});

router.patch("/change-password", requireAuth, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;

    if (
      typeof currentPassword !== "string" ||
      typeof newPassword !== "string" ||
      !currentPassword ||
      newPassword.length < 8
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Saisissez votre mot de passe actuel et un nouveau mot de passe de 8 caractères minimum.",
      });
    }

    const result = await pool.query(
      `SELECT id, password_hash
       FROM public.users
       WHERE id = $1`,
      [req.user.id]
    );

    const user = result.rows[0];

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "Compte introuvable.",
      });
    }

    const passwordMatches = await bcrypt.compare(
      currentPassword,
      user.password_hash
    );

    if (!passwordMatches) {
      return res.status(400).json({
        success: false,
        message: "Le mot de passe actuel est incorrect.",
      });
    }

    const samePassword = await bcrypt.compare(
      newPassword,
      user.password_hash
    );

    if (samePassword) {
      return res.status(400).json({
        success: false,
        message:
          "Le nouveau mot de passe doit être différent de l'ancien.",
      });
    }

    const newPasswordHash = await bcrypt.hash(newPassword, 12);

    await pool.query(
      `UPDATE public.users
       SET password_hash = $1
       WHERE id = $2`,
      [newPasswordHash, user.id]
    );

    return res.json({
      success: true,
      message:
        "Mot de passe modifié avec succès. Reconnectez-vous avec votre nouveau mot de passe.",
    });
  } catch (error) {
    console.error("Erreur changement mot de passe :", error.message);

    return res.status(500).json({
      success: false,
      message: "Impossible de modifier le mot de passe pour le moment.",
    });
  }
});


module.exports = router;
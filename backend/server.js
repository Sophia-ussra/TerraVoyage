

const path = require("path");

// Environment variables
require("dotenv").config({
  path: path.join(__dirname, "../.env"),
});

// Dependencies
const express = require("express");
const cors = require("cors");
const pool = require("./config/db");

// Middlewares
const securityHeaders = require("./middleware/securityHeaders");

// Routes
const authRouter = require("./routes/auth");
const usersRouter = require("./routes/users");
const destinationsRouter = require("./routes/destinations");
const reviewsRouter = require("./routes/reviews");
const reservationsRouter = require("./routes/reservations");
const favoritesRouter = require("./routes/favorites");
const adminRouter = require("./routes/admin");
const supportRouter = require("./routes/support");

// App
const app = express();

app.disable("x-powered-by");


const PORT = Number(process.env.PORT || 5000);

const allowedOrigins = [
  "http://127.0.0.1:5500",
  "http://localhost:5500",
  "http://192.168.11.109:5500",
];

const corsOptions = {
  origin(origin, callback) {
    // Autoriser les requêtes sans Origin (Postman, scripts locaux).
    if (!origin || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }

    return callback(new Error("Origine non autorisée par CORS."));
  },

  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],

  allowedHeaders: [
    "Content-Type",
    "Authorization",
  ],
};


app.use(securityHeaders);
app.use(cors(corsOptions));
app.use(express.json({ limit: "1mb" }));


app.use("/api/auth", authRouter);

app.use("/api/users", usersRouter);

app.use("/api/destinations", destinationsRouter);

app.use("/api/reviews", reviewsRouter);

app.use("/api/reservations", reservationsRouter);

app.use("/api/favorites", favoritesRouter);

app.use("/api/support", supportRouter);

// Routes réservées aux administrateurs.
app.use("/api/admin", adminRouter);

app.get("/api/health", async (req, res) => {
  try {
    await pool.query("SELECT 1");

    return res.json({
      success: true,
      message: "TerraVoyage API et PostgreSQL fonctionnent.",
    });
  } catch (error) {
    console.error(
      "Database health check failed:",
      error.message
    );

    return res.status(503).json({
      success: false,
      message: "Base de données indisponible.",
    });
  }
});


app.use((req, res) => {
  return res.status(404).json({
    success: false,
    message: "Route API introuvable.",
    path: req.originalUrl,
  });
});


app.use((error, req, res, next) => {
  console.error("Erreur serveur :", error.message);

  if (res.headersSent) {
    return next(error);
  }

  // JSON invalide
  if (error instanceof SyntaxError && error.status === 400 && "body" in error) {
    return res.status(400).json({
      success: false,
      message: "Format JSON invalide.",
    });
  }

  // Erreur CORS
  if (error.message === "Origine non autorisée par CORS.") {
    return res.status(403).json({
      success: false,
      message: "Origine non autorisée.",
    });
  }

  return res.status(500).json({
    success: false,
    message: "Une erreur interne est survenue.",
  });
});


app.listen(PORT, () => {
  console.log("----------------------------------------");
  console.log("       TerraVoyage API démarrée");
  console.log("----------------------------------------");
  console.log(`URL : http://localhost:${PORT}`);
  console.log(`Health : http://localhost:${PORT}/api/health`);
  console.log("----------------------------------------");
});

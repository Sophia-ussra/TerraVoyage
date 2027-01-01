# 🌍 TerraVoyage

### Full-Stack Travel Reservation Platform

\<p align="center">
&#x20; \<strong>Discover the world. Plan your journey. Manage your reservations.\</strong>
\</p>

\<p align="center">   A full-stack travel platform built to make destination discovery and reservation management simple, intuitive, and secure. \</p>

\<p align="center">   \<img src="[https://img.shields.io/badge/Project-Full--Stack-0D9488?style=for-the-badge](https://img.shields.io/badge/Project-Full--Stack-0D9488?style=for-the-badge)" alt="Full Stack">   \<img src="[https://img.shields.io/badge/Status-Functional-16A34A?style=for-the-badge](https://img.shields.io/badge/Status-Functional-16A34A?style=for-the-badge)" alt="Functional">   \<img src="[https://img.shields.io/badge/Database-PostgreSQL-4169E1?style=for-the-badge](https://img.shields.io/badge/Database-PostgreSQL-4169E1?style=for-the-badge)" alt="PostgreSQL">   \<img src="[https://img.shields.io/badge/License-MIT-yellow?style=for-the-badge](https://img.shields.io/badge/License-MIT-yellow?style=for-the-badge)" alt="License"> \</p>

---

## 📖 Overview

**TerraVoyage** is a full-stack web application designed to simplify travel discovery and reservation management.

The platform provides an interactive experience for travelers while offering administrators a dedicated dashboard to manage destinations, users, reservations, reviews, and customer support.

Built with modern web technologies, TerraVoyage combines a responsive frontend, a RESTful backend API, and a PostgreSQL database.

## ✨ Key Features

### 👤 User Experience

- User registration and login.
- Secure authentication using JWT.
- Browse and explore travel destinations.
- Create and manage reservations.
- Track reservation statuses.
- Add and manage favorite destinations.
- Submit reviews and ratings.
- Personal user dashboard.
- Contact customer support.

### 🛠️ Administration

- Dedicated administration dashboard.
- Manage users and destinations.
- Monitor and manage reservations.
- Update reservation statuses.
- Review and manage customer feedback.
- Handle support messages.

### 🔐 Security & Reliability

- Password hashing with bcryptjs.
- JWT-based authentication.
- Protected administrative routes.
- Security headers.
- CORS configuration.
- API rate limiting.
- Environment-based configuration for sensitive credentials.

## 🧰 Technology Stack

| Layer             | Technologies                    |
| ----------------- | ------------------------------- |
| Frontend          | HTML5, CSS3, JavaScript         |
| Backend           | Node.js, Express.js             |
| Database          | PostgreSQL                      |
| ORM               | Prisma                          |
| Authentication    | JWT, bcryptjs                   |
| Email Service     | Nodemailer, Brevo SMTP          |
| Development Tools | Git, GitHub, Visual Studio Code |

## 🏗️ Architecture & Project Structure

```text
TerraVoyage/
│
├── backend/
│   ├── config/
│   ├── middleware/
│   ├── routes/
│   ├── mailer.js
│   └── server.js
│
├── frontend/
│   ├── css/
│   ├── js/
│   ├── images/
│   └── HTML pages
│
├── prisma/
│   └── schema.prisma
│
├── package.json
├── package-lock.json
├── prisma7.config.ts
├── .gitignore
└── README.md
```

## ⚙️ Getting Started

Follow these steps to run TerraVoyage locally.

### 1. Clone the repository

```bash
git clone https://github.com/Sophia-ussra/TerraVoyage.git
cd TerraVoyage
```

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment variables

Create a `.env` file in the project root and configure the environment variables required by the backend.

These include:

- PostgreSQL database connection.
- JWT secret key.
- Brevo SMTP credentials.

> **Important:** Never share or commit your `.env` file or sensitive credentials.

### 4. Configure the database

- Install and start PostgreSQL.
- Create a database named `terravoyage`.
- Configure the database connection string.
- Ensure the Prisma schema and database are synchronized.

### 5. Start the backend

Development mode:

```bash
npm run dev
```

Production mode:

```bash
npm start
```

### 6. Access the application

| Service          | URL                                |
| ---------------- | ---------------------------------- |
| Backend API      | `http://localhost:5000`            |
| API Health Check | `http://localhost:5000/api/health` |

To access the frontend, open `frontend/index.html` using a local development server.

## 📌 Project Status

**Current status: Functional local development version.**

TerraVoyage has been tested locally with PostgreSQL. The application is available as a source-code repository on GitHub and has not yet been deployed as a public live application.

## 👩‍💻 Author

**Youssra EL ORCH**

Computer Science Student | Full-Stack Development

GitHub: [@Sophia-ussra](https://github.com/Sophia-ussra)

---

\<p align="center">
&#x20; \<strong>🌍 TerraVoyage\</strong>\<br>
&#x20; \<em>Discover the world, one journey at a time.\</em>
\</p>



*# TerraVoyage 🌍*



*### Full-Stack Travel Reservation Platform*



*TerraVoyage is a full-stack web application designed to simplify travel discovery and reservation management. It provides users with an interactive travel experience and administrators with tools to manage the platform.*



*## ✨ Features*



*- User registration and authentication.*

*- Secure password hashing and JWT-based authentication.*

*- Travel destination browsing.*

*- Reservation creation and management.*

*- Reservation status tracking.*

*- User favorites management.*

*- Reviews and ratings.*

*- User dashboard.*

*- Administration dashboard.*

*- User and destination management.*

*- Customer support messaging.*

*- Secure API with middleware and rate limiting.*



*## 🛠️ Technologies*



*\*\*Frontend\*\**

*- HTML5*

*- CSS3*

*- JavaScript*



*\*\*Backend\*\**

*- Node.js*

*- Express.js*

*- PostgreSQL*

*- Prisma*

*- JWT*

*- bcryptjs*

*- Nodemailer*



*\*\*Tools\*\**

*- Git \& GitHub*

*- Visual Studio Code*

*- Brevo SMTP*



*## 🏗️ Project Structure*



*```text*

*TerraVoyage/*

*│*

*├── backend/*

*│   ├── config/*

*│   ├── middleware/*

*│   ├── routes/*

*│   ├── mailer.js*

*│   └── server.js*

*│*

*├── frontend/*

*│   ├── css/*

*│   ├── js/*

*│   ├── images/*

*│   └── HTML pages*

*│*

*├── prisma/*

*│   └── schema.prisma*

*│*

*├── package.json*

*├── package-lock.json*

*├── prisma7.config.ts*

*├── .gitignore*

*└── README.md*

*```*



*## ⚙️ Installation*



*### 1. Clone the repository*



*```bash*

*git clone https://github.com/YOUR-USERNAME/TerraVoyage.git*

*cd TerraVoyage*

*```*



*### 2. Install dependencies*



*```bash*

*npm install*

*```*



*### 3. Configure environment variables*



*Create a `.env` file in the project root.*



*Configure your PostgreSQL connection, JWT secret and Brevo SMTP credentials using the variable names expected by the backend.*



*Never commit your `.env` file.*



*### 4. Configure PostgreSQL*



*Create the `terravoyage` database and configure its connection credentials.*



*Ensure the required database tables are available.*



*### 5. Start the backend*



*Development:*



*```bash*

*npm run dev*

*```*



*Production mode:*



*```bash*

*npm start*

*```*



*### 6. Access the application*



*Backend API:*



*```text*

*http://localhost:5000*

*```*



*Health check:*



*```text*

*http://localhost:5000/api/health*

*```*



*Frontend:*



*Open `frontend/index.html` using a local development server.*



*## 🔐 Security*



*- Environment variables for sensitive configuration.*

*- Password hashing with bcryptjs.*

*- JWT authentication.*

*- Security headers.*

*- CORS configuration.*

*- API rate limiting.*

*- Protected administrative routes.*



*## 📌 Project Status*



*Functional local development version.*



*The application has been tested locally with PostgreSQL.*



*## 👩‍💻 Author*



*\*\*Youssra EL ORCH\*\**



*Computer Science Student | Full-Stack Development*



*---*



*\*TerraVoyage — Discover the world, one journey at a time.\**




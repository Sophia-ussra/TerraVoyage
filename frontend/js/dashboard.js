
document.addEventListener("DOMContentLoaded", async () => {
  const API =
    location.hostname === "localhost" ||
      location.hostname === "127.0.0.1"
      ? "http://localhost:5000/api"
      : "http://192.168.11.109:5000/api";

  function getToken() {
    return (
      localStorage.getItem("terraToken") ||
      sessionStorage.getItem("terraToken")
    );
  }

  function logout() {
    localStorage.removeItem("terraToken");
    sessionStorage.removeItem("terraToken");
    window.location.replace("login.html");
  }

  function showError(message) {
    let notice = document.getElementById("dashboardNotice");

    if (!notice) {
      notice = document.createElement("p");
      notice.id = "dashboardNotice";
      notice.setAttribute("role", "alert");

      const content = document.querySelector(".dashboard-content");
      if (content) content.prepend(notice);
    }

    if (notice) notice.textContent = message;
  }

  async function apiGet(path, token) {
    const response = await fetch(`${API}${path}`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    const data = await response.json();

    if (response.status === 401) {
      logout();
      throw new Error("Votre session a expiré. Veuillez vous reconnecter.");
    }

    if (!response.ok) {
      throw new Error(data.message || "Erreur lors du chargement.");
    }

    return data;
  }

  function formatDate(value) {
    if (!value) return "Date non précisée";

    const date = new Date(`${String(value).slice(0, 10)}T12:00:00`);
    return new Intl.DateTimeFormat("fr-FR", {
      day: "2-digit",
      month: "long",
      year: "numeric",
    }).format(date);
  }

  function setText(selector, value) {
    document.querySelectorAll(selector).forEach((element) => {
      element.textContent = value;
    });
  }

  function renderProfile(user) {
    const fullName = user.full_name || "Voyageur TerraVoyage";
    const firstName = fullName.trim().split(/\s+/)[0];

    const welcomeTitle = document.querySelector(".dashboard-welcome h1");
    if (welcomeTitle) {
      welcomeTitle.replaceChildren(
        document.createTextNode(`Bonjour, ${firstName} ! `)
      );

      const star = document.createElement("span");
      star.textContent = "✦";
      welcomeTitle.appendChild(star);
    }

    setText(".sidebar-profile strong", fullName);
    setText(".sidebar-profile span", user.email || "Voyageur TerraVoyage");

    const profileHeading = document.querySelector(".profile-info-text h3");
    const profileText = document.querySelector(".profile-info-text p");

    if (profileHeading) profileHeading.textContent = fullName;

    if (profileText) {
      profileText.textContent = [
        `E-mail : ${user.email || "Non renseigné"}`,
        `Téléphone : ${user.phone || "Non renseigné"}`,
      ].join(" · ");
    }

    const profileLink = document.querySelector(".profile-login-link");
    if (profileLink) profileLink.hidden = true;

    const initials = fullName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join("");

    setText(".profile-avatar, .topbar-avatar", initials || "TV");
  }

  function renderReservations(reservations) {
    const section = document.querySelector("#reservations");
    if (!section) return;

    const emptyState = section.querySelector(".empty-state");
    let list = document.getElementById("myReservationsList");

    if (!list) {
      list = document.createElement("div");
      list.id = "myReservationsList";
      list.className = "dashboard-stats";
      if (emptyState) {
        emptyState.insertAdjacentElement("beforebegin", list);
      } else {
        section.appendChild(list);
      }
    }

    list.replaceChildren();

    if (reservations.length === 0) {
      list.hidden = true;
      if (emptyState) emptyState.hidden = false;
      return;
    }

    list.hidden = false;
    if (emptyState) emptyState.hidden = true;

    reservations.forEach((reservation) => {
      const card = document.createElement("article");
      card.className = "dashboard-stat-card";

      const destination = document.createElement("h3");
      destination.textContent = reservation.destination || "Destination";

      const departure = document.createElement("p");
      departure.textContent = `Départ : ${formatDate(reservation.departure_date)}`;

      const retour = document.createElement("p");
      retour.textContent = `Retour : ${formatDate(reservation.return_date)}`;

      const travelers = document.createElement("p");
      const count = Number(reservation.travelers) || 1;
      travelers.textContent =
        `${count} voyageur${count > 1 ? "s" : ""}`;

      const status = document.createElement("p");
      status.textContent = `Statut : ${reservation.status || "En attente"}`;

      card.append(destination, departure, retour, travelers, status);
      list.appendChild(card);
    });
  }

  function addLogoutLink() {
    const sidebarBottom = document.querySelector(".sidebar-bottom");
    if (!sidebarBottom || document.getElementById("dashboardLogout")) return;

    const link = document.createElement("a");
    link.href = "#";
    link.id = "dashboardLogout";
    link.className = "dashboard-logout";
    link.textContent = "↪ Se déconnecter";

    link.addEventListener("click", (event) => {
      event.preventDefault();
      logout();
    });

    sidebarBottom.prepend(link);
  }

  const year = document.getElementById("dashboardYear");
  if (year) year.textContent = new Date().getFullYear();

  const token = getToken();

  if (!token) {
    window.location.replace("login.html");
    return;
  }

  try {
    const profileData = await apiGet("/auth/me", token);
    const reservationsData = await apiGet("/reservations/mine", token);

    const user = profileData.user;
    const reservations = reservationsData.reservations || [];

    renderProfile(user);
    renderReservations(reservations);
    addLogoutLink();

    const statNumbers = document.querySelectorAll(".stat-number");

    if (statNumbers[0]) statNumbers[0].textContent = reservations.length;
    if (statNumbers[1]) statNumbers[1].textContent = reservations.length;

    // Les cartes de destination sont des suggestions,
    // pas des favoris enregistrés par l'utilisateur.
    if (statNumbers[2]) statNumbers[2].textContent = "0";

    const statDescriptions = document.querySelectorAll(
      ".dashboard-stat-card > p"
    );

    if (statDescriptions[0]) {
      statDescriptions[0].textContent =
        reservations.length === 1
          ? "1 réservation enregistrée"
          : `${reservations.length} réservations enregistrées`;
    }

    if (statDescriptions[1]) {
      statDescriptions[1].textContent =
        "Toutes vos réservations personnelles";
    }
  } catch (error) {
    console.error("Dashboard :", error);
    showError(error.message || "Impossible de charger votre espace.");
  }
});
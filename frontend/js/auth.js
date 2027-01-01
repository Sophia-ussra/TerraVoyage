
document.addEventListener("DOMContentLoaded", () => {
  const API_URL = `http://${location.hostname === "localhost" || location.hostname === "127.0.0.1" ? "localhost" : "192.168.11.109"}:5000/api/auth`;

  function showMessage(element, text, type = "info") {
    if (!element) return;

    const styles = {
      info: ["#fff4dd", "#805b12"],
      success: ["#e8f7f4", "#176c5d"],
      error: ["#fdecec", "#9b2525"],
    };

    const [background, color] = styles[type] || styles.info;

    element.textContent = text;
    element.style.display = "block";
    element.style.background = background;
    element.style.color = color;
    element.setAttribute("role", "status");
  }

  function saveSession(token, remember = false) {
    localStorage.removeItem("terraToken");
    sessionStorage.removeItem("terraToken");

    const storage = remember ? localStorage : sessionStorage;
    storage.setItem("terraToken", token);
  }

  async function sendRequest(endpoint, data) {
    const response = await fetch(`${API_URL}/${endpoint}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(data),
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.message || "Une erreur est survenue.");
    }

    return result;
  }

  // Afficher ou masquer les mots de passe
  document.querySelectorAll(".toggle-password").forEach((button) => {
    button.addEventListener("click", () => {
      const input = document.getElementById(button.dataset.target);
      if (!input) return;

      const reveal = input.type === "password";
      input.type = reveal ? "text" : "password";
      button.textContent = reveal ? "Masquer" : "Afficher";
      button.setAttribute("aria-pressed", String(reveal));
      button.setAttribute(
        "aria-label",
        reveal ? "Masquer le mot de passe" : "Afficher le mot de passe"
      );
    });
  });

  // INSCRIPTION
  const registerForm = document.getElementById("registerForm");

  if (registerForm) {
    const message = document.getElementById("registerMessage");
    const password = document.getElementById("password");
    const confirmPassword = document.getElementById("confirmPassword");
    const passwordMessage = document.getElementById("passwordMessage");

    let pendingEmail = "";

    const registerHeading = document.getElementById("registerHeading");
    const authSwitch = document.getElementById("authSwitch");

    const verificationSection =
      document.getElementById("verificationSection");

    const verificationEmail =
      document.getElementById("verificationEmail");

    const verificationForm =
      document.getElementById("verificationForm");

    const verificationCode =
      document.getElementById("verificationCode");

    const verificationMessage =
      document.getElementById("verificationMessage");

    const resendCodeButton =
      document.getElementById("resendCode");
    function checkPasswordMatch() {
      if (!password || !confirmPassword || !passwordMessage) return true;

      if (!confirmPassword.value) {
        passwordMessage.textContent = "";
        return true;
      }

      const matches = password.value === confirmPassword.value;

      passwordMessage.textContent = matches
        ? "Les mots de passe correspondent."
        : "Les mots de passe ne correspondent pas.";

      passwordMessage.style.color = matches ? "#176c5d" : "#9b2525";
      return matches;
    }

    password?.addEventListener("input", checkPasswordMatch);
    confirmPassword?.addEventListener("input", checkPasswordMatch);

    registerForm.addEventListener("submit", async (event) => {
      event.preventDefault();

      if (!registerForm.reportValidity()) return;

      const firstName = document.getElementById("firstName").value.trim();
      const lastName = document.getElementById("lastName").value.trim();
      const email = document.getElementById("email").value.trim();
      const phone = document.getElementById("phone")?.value.trim() || "";
      const passwordValue = password.value;
      const confirmValue = confirmPassword.value;
      const terms = document.getElementById("terms");

      if (firstName.length < 2 || lastName.length < 2) {
        showMessage(message, "Le prénom et le nom doivent contenir au moins 2 caractères.", "error");
        return;
      }

      if (passwordValue.length < 8) {
        showMessage(message, "Le mot de passe doit contenir au moins 8 caractères.", "error");
        return;
      }

      if (passwordValue !== confirmValue || !checkPasswordMatch()) {
        showMessage(message, "Les deux mots de passe ne correspondent pas.", "error");
        return;
      }

      if (terms && !terms.checked) {
        showMessage(message, "Veuillez accepter les conditions pour continuer.", "error");
        return;
      }

      const submitButton = registerForm.querySelector('button[type="submit"]');
      if (submitButton) submitButton.disabled = true;

      try {
        showMessage(message, "Création de votre compte en cours…", "info");

        const result = await sendRequest("register", {
          firstName,
          lastName,
          email,
          phone,
          password: passwordValue,
        });
        pendingEmail = email;

        verificationEmail.textContent = pendingEmail;

        // Cacher complètement le formulaire d'inscription
        registerForm.hidden = true;
        registerHeading.hidden = true;
        authSwitch.hidden = true;

        // Afficher uniquement la vérification
        verificationSection.hidden = false;

        verificationCode.focus();
      } catch (error) {
        showMessage(message, error.message, "error");
      } finally {
        if (submitButton) submitButton.disabled = false;
      }
    });

    // Vérification du code OTP
    verificationForm?.addEventListener("submit", async (event) => {
      event.preventDefault();

      const code = verificationCode.value.trim();

      if (!/^\d{6}$/.test(code)) {
        showMessage(
          verificationMessage,
          "Veuillez saisir un code valide de 6 chiffres.",
          "error"
        );
        return;
      }

      const submitButton = verificationForm.querySelector(
        'button[type="submit"]'
      );

      if (submitButton) submitButton.disabled = true;

      try {
        showMessage(
          verificationMessage,
          "Vérification en cours…",
          "info"
        );

        const result = await sendRequest("verify-email-code", {
          email: pendingEmail,
          code
        });

        showMessage(
          verificationMessage,
          result.message || "Adresse e-mail vérifiée avec succès !",
          "success"
        );

        setTimeout(() => {
          window.location.href = "login.html?verified=1";
        }, 1200);

      } catch (error) {
        showMessage(verificationMessage, error.message, "error");
      } finally {
        if (submitButton) submitButton.disabled = false;
      }
    });

    // Renvoyer le code OTP
    resendCodeButton?.addEventListener("click", async () => {
      if (!pendingEmail) return;

      resendCodeButton.disabled = true;

      try {
        showMessage(
          verificationMessage,
          "Envoi d'un nouveau code en cours…",
          "info"
        );

        const result = await sendRequest("resend-verification", {
          email: pendingEmail
        });

        showMessage(
          verificationMessage,
          result.message || "Un nouveau code a été envoyé.",
          "success"
        );

      } catch (error) {
        showMessage(verificationMessage, error.message, "error");
      } finally {
        resendCodeButton.disabled = false;
      }
    });

  }

  // CONNEXION
  const loginForm = document.getElementById("loginForm");

  if (loginForm) {
    const message = document.getElementById("message");

    const resendButton = document.getElementById("resendVerification");

    resendButton?.addEventListener("click", async () => {
      const email = document.getElementById("email").value.trim();

      if (!email) {
        showMessage(
          message,
          "Veuillez saisir votre adresse email avant de demander un nouveau lien.",
          "error"
        );
        return;
      }

      resendButton.disabled = true;

      try {
        showMessage(message, "Envoi du nouveau lien en cours…", "info");

        const result = await sendRequest("resend-verification", {
          email,
        });

        showMessage(message, result.message, "success");
      } catch (error) {
        showMessage(message, error.message, "error");
      } finally {
        resendButton.disabled = false;
      }
    });

    loginForm.addEventListener("submit", async (event) => {
      event.preventDefault();

      if (!loginForm.reportValidity()) return;

      const email = document.getElementById("email").value.trim();
      const password = document.getElementById("password").value;
      const remember = document.getElementById("remember")?.checked || false;
      const submitButton = loginForm.querySelector('button[type="submit"]');

      if (submitButton) submitButton.disabled = true;

      try {
        showMessage(message, "Connexion en cours…", "info");

        const result = await sendRequest("login", {
          email,
          password,
        });

        if (!result.success || !result.token || !result.user) {
          throw new Error("Réponse de connexion invalide.");
        }

        saveSession(result.token, remember);

        showMessage(message, "Connexion réussie ! Redirection…", "success");

        window.setTimeout(() => {
          if (result.user.role === "admin") {
            window.location.href = "admin.html";
          } else {
            window.location.href = "dashboard.html";
          }
        }, 800);
      } catch (error) {
        showMessage(message, error.message, "error");
      } finally {
        if (submitButton) submitButton.disabled = false;
      }
    });

    document.getElementById("forgotPassword")?.addEventListener("click", (event) => {
      event.preventDefault();
      showMessage(
        message,
        "La réinitialisation du mot de passe n'est pas encore activée.",
        "info"
      );
    });
  }

  // Année automatique sur la page d'inscription
  const currentYear = document.getElementById("currentYear");
  if (currentYear) {
    currentYear.textContent = new Date().getFullYear();
  }
});
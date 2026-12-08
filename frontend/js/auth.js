function setAuthMessage(element, message, isError = false) {
  element.textContent = message;
  element.classList.toggle("error", isError);
  element.classList.toggle("visible", Boolean(message));
}

function setFormPending(form, pending) {
  const submit = form.querySelector('button[type="submit"]');
  if (!submit) return;
  if (!submit.dataset.originalText) submit.dataset.originalText = submit.textContent.trim();
  submit.disabled = pending;
  submit.textContent = pending ? "Please wait…" : submit.dataset.originalText;
}

function showPasswordToggles() {
  document.querySelectorAll("[data-password-toggle]").forEach(button => {
    button.addEventListener("click", () => {
      const input = document.getElementById(button.dataset.passwordToggle);
      if (!input) return;
      const showing = input.type === "password";
      input.type = showing ? "text" : "password";
      button.textContent = showing ? "Hide" : "Show";
      button.setAttribute("aria-label", `${showing ? "Hide" : "Show"} password`);
    });
  });
}

function getPostLoginPath() {
  const requested = new URLSearchParams(location.search).get("next") || "";
  const allowed = new Set([
    "analyzer.html",
    "dashboard.html",
    "history.html",
    "improver.html",
    "templates.html",
  ]);
  return allowed.has(requested) ? requested : "dashboard.html";
}

function setupLoginForm() {
  const form = document.querySelector("#loginForm");
  if (!form) return;
  form.addEventListener("submit", async event => {
    event.preventDefault();
    const message = document.querySelector("#loginMessage");
    setAuthMessage(message, "");
    setFormPending(form, true);
    try {
      const result = await api("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({
          email: form.elements.email.value.trim(),
          password: form.elements.password.value,
          remember_me: form.elements.remember_me.checked,
        }),
      });
      setAuthMessage(message, result.message || "Signed in successfully.");
      location.replace(getPostLoginPath());
    } catch (error) {
      setAuthMessage(message, error.message, true);
      setFormPending(form, false);
    }
  });
}

function passwordStrength(password) {
  if (password.length < 8) {
    return {
      score: 0,
      label: "Password must be at least 8 characters long.",
      color: "var(--danger)",
    };
  }
  let score = 1;
  if (password.length >= 12) score += 1;
  if (password.length >= 16) score += 1;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1;
  if (/\d/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password)) score += 1;
  const levels = [
    { label: "Password must be at least 8 characters long.", color: "var(--danger)" },
    { label: "Fair", color: "var(--warning)" },
    { label: "Good", color: "var(--chart-blue)" },
    { label: "Strong", color: "var(--success)" },
    { label: "Very strong", color: "var(--success)" },
    { label: "Excellent", color: "var(--success)" },
    { label: "Excellent", color: "var(--success)" },
  ];
  return { score, ...levels[score] };
}

function setupPasswordStrength() {
  const input = document.querySelector("#signupPassword");
  const bar = document.querySelector("#passwordStrengthBar");
  const label = document.querySelector("#passwordStrengthLabel");
  if (!input || !bar || !label) return;
  input.addEventListener("input", () => {
    const strength = passwordStrength(input.value);
    bar.style.width = `${strength.score / 6 * 100}%`;
    bar.style.backgroundColor = strength.color;
    label.textContent = strength.label;
  });
}

function setupMinimumPasswordValidation() {
  const message = "Password must be at least 8 characters long.";
  document.querySelectorAll(
    "#signupPassword, #signupConfirmPassword, #resetPassword, #resetConfirmPassword",
  ).forEach(input => {
    const validate = () => {
      input.setCustomValidity(input.value.length > 0 && input.value.length < 8 ? message : "");
    };
    input.addEventListener("input", validate);
    input.addEventListener("blur", validate);
    validate();
  });
}

function setupSignupForm() {
  const form = document.querySelector("#signupForm");
  if (!form) return;
  form.addEventListener("submit", async event => {
    event.preventDefault();
    const message = document.querySelector("#signupMessage");
    setAuthMessage(message, "");
    if (form.elements.password.value.length < 8) {
      setAuthMessage(message, "Password must be at least 8 characters long.", true);
      return;
    }
    if (form.elements.password.value !== form.elements.confirm_password.value) {
      setAuthMessage(message, "Your passwords do not match.", true);
      return;
    }
    if (!form.elements.terms_accepted.checked) {
      setAuthMessage(message, "Please accept the terms to create an account.", true);
      return;
    }
    setFormPending(form, true);
    try {
      const result = await api("/api/auth/register", {
        method: "POST",
        body: JSON.stringify({
          full_name: form.elements.full_name.value.trim(),
          email: form.elements.email.value.trim(),
          password: form.elements.password.value,
          confirm_password: form.elements.confirm_password.value,
          terms_accepted: form.elements.terms_accepted.checked,
        }),
      });
      setAuthMessage(message, result.message || "Account created successfully.");
      location.replace("dashboard.html");
    } catch (error) {
      setAuthMessage(message, error.message, true);
      setFormPending(form, false);
    }
  });
}

function setupForgotPasswordForm() {
  const form = document.querySelector("#forgotPasswordForm");
  if (!form) return;
  form.addEventListener("submit", async event => {
    event.preventDefault();
    const message = document.querySelector("#forgotMessage");
    setAuthMessage(message, "");
    setFormPending(form, true);
    try {
      const result = await api("/api/auth/forgot-password", {
        method: "POST",
        body: JSON.stringify({ email: form.elements.email.value.trim() }),
      });
      setAuthMessage(message, result.message || "If the address is registered, a reset link has been sent.");
    } catch (error) {
      setAuthMessage(message, error.message, true);
    } finally {
      setFormPending(form, false);
    }
  });
}

function setupResetPasswordForm() {
  const form = document.querySelector("#resetPasswordForm");
  if (!form) return;
  const token = new URLSearchParams(location.search).get("token");
  const message = document.querySelector("#resetMessage");
  if (token) history.replaceState(null, "", location.pathname);
  if (!token) {
    setAuthMessage(message, "This reset link is incomplete. Request a new one to continue.", true);
    form.querySelector('button[type="submit"]').disabled = true;
    return;
  }
  form.addEventListener("submit", async event => {
    event.preventDefault();
    setAuthMessage(message, "");
    if (form.elements.password.value.length < 8) {
      setAuthMessage(message, "Password must be at least 8 characters long.", true);
      return;
    }
    if (form.elements.password.value !== form.elements.confirm_password.value) {
      setAuthMessage(message, "Your passwords do not match.", true);
      return;
    }
    setFormPending(form, true);
    try {
      const result = await api("/api/auth/reset-password", {
        method: "POST",
        body: JSON.stringify({
          token,
          password: form.elements.password.value,
        }),
      });
      setAuthMessage(message, result.message || "Password reset successfully.");
      form.reset();
    } catch (error) {
      setAuthMessage(message, error.message, true);
    } finally {
      setFormPending(form, false);
    }
  });
}

document.addEventListener("DOMContentLoaded", () => {
  showPasswordToggles();
  setupMinimumPasswordValidation();
  setupLoginForm();
  setupPasswordStrength();
  setupSignupForm();
  setupForgotPasswordForm();
  setupResetPasswordForm();
});

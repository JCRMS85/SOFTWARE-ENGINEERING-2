document.addEventListener("DOMContentLoaded", () => {
  const form = document.querySelector("#login-form");
  if (!form) return;

  const apiUrl = new URL(
    "../../Kitchenette_BackEnd/auth/login.php",
    window.location.href,
  );
  const configUrl = new URL(
    "../../Kitchenette_BackEnd/auth/registration_config.php",
    window.location.href,
  );

  const emailInput = form.elements.email;
  const passwordInput = form.elements.password;
  const submitButton = form.querySelector("#login-btn");
  const formError = form.querySelector(".form-error");
  const emailError = document.getElementById("email-error");
  const passwordError = document.getElementById("password-error");
  const captchaError = form.querySelector('[data-error="captcha"]');

  let captchaWidgetId = null;
  let captchaToken = "";

  function showErrorMessage(message) {
    formError.textContent = message;
  }

  function showFieldError(name, message) {
    if (name === "captcha") {
      captchaError.textContent = message;
      return;
    }

    const input = form.elements[name];
    if (!input) return;
    input.classList.add("is-invalid");
    input.setAttribute("aria-invalid", "true");
    const errorEl = document.getElementById(`${name}-error`);
    if (errorEl) errorEl.textContent = message;
  }

  function clearErrors() {
    formError.textContent = "";
    emailError.textContent = "";
    passwordError.textContent = "";
    captchaError.textContent = "";
    form.querySelectorAll(".is-invalid").forEach((input) => {
      input.classList.remove("is-invalid");
    });
    form.querySelectorAll('[aria-invalid="true"]').forEach((input) => {
      input.removeAttribute("aria-invalid");
    });
  }

  function resetCaptcha() {
    captchaToken = "";
    if (window.grecaptcha && captchaWidgetId !== null) {
      window.grecaptcha.reset(captchaWidgetId);
    }
  }

  function validateLogin() {
    const values = {
      email: emailInput.value.trim(),
      password: passwordInput.value,
    };
    const errors = {};

    if (!values.email) {
      errors.email = "Email address is required.";
    } else if (
      values.email.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)
    ) {
      errors.email = "Enter a valid email address.";
    }

    if (!values.password) {
      errors.password = "Password is required.";
    }

    if (!captchaToken) {
      errors.captcha = "Please complete the CAPTCHA.";
    }

    return { values, errors };
  }

  async function submitLogin(values) {
    submitButton.disabled = true;
    submitButton.textContent = "Logging in…";

    try {
      const response = await fetch(apiUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "submitLogin",
          ...values,
          captchaToken,
        }),
      });
      const result = await response.json();

      if (!response.ok) {
        if (result.errors) {
          Object.entries(result.errors).forEach(([name, message]) =>
            showFieldError(name, message),
          );
        }
        resetCaptcha();
        showErrorMessage(result.message || "Login could not be completed.");
        return;
      }

      if (result.redirectUrl) {
        location.assign(result.redirectUrl);
      } else {
        location.assign("dashboard.html");
      }
    } catch (error) {
      resetCaptcha();
      showErrorMessage(
        "Login is temporarily unavailable. Please try again later.",
      );
    } finally {
      submitButton.disabled = false;
      submitButton.textContent = "Login";
    }
  }

  async function initializeCaptcha() {
    try {
      const response = await fetch(configUrl, {
        headers: { Accept: "application/json" },
      });
      if (!response.ok) {
        throw new Error("CAPTCHA configuration is unavailable.");
      }

      const { captchaSiteKey } = await response.json();
      if (!captchaSiteKey) {
        throw new Error("CAPTCHA configuration is unavailable.");
      }

      window.onLoginCaptchaLoaded = () => {
        captchaWidgetId = window.grecaptcha.render("captcha-widget", {
          sitekey: captchaSiteKey,
          callback: (token) => {
            captchaToken = token;
            captchaError.textContent = "";
          },
          "expired-callback": () => {
            captchaToken = "";
          },
          "error-callback": () => {
            captchaToken = "";
            captchaError.textContent =
              "CAPTCHA could not load. Refresh the page and try again.";
          },
        });
      };

      const script = document.createElement("script");
      script.src =
        "https://www.google.com/recaptcha/api.js?render=explicit&onload=onLoginCaptchaLoaded";
      script.async = true;
      script.defer = true;
      script.onerror = () => {
        captchaError.textContent =
          "CAPTCHA could not load. Refresh the page and try again.";
      };
      document.head.append(script);
    } catch (error) {
      captchaError.textContent =
        "CAPTCHA is temporarily unavailable. Please try again later.";
    }
  }

  form.querySelectorAll(".eye").forEach((button) => {
    button.addEventListener("click", () => {
      const input = button.closest(".input-group")?.querySelector("input");
      if (!input) return;
      const show = input.type === "password";
      input.type = show ? "text" : "password";
      button.setAttribute("aria-pressed", String(show));
      button.setAttribute(
        "aria-label",
        show ? "Hide password" : "Show password",
      );
    });
  });

  emailInput.addEventListener("input", () => {
    emailError.textContent = "";
    emailInput.classList.remove("is-invalid");
    formError.textContent = "";
  });

  passwordInput.addEventListener("input", () => {
    passwordError.textContent = "";
    passwordInput.classList.remove("is-invalid");
    formError.textContent = "";
  });

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    clearErrors();
    const { values, errors } = validateLogin();
    if (Object.keys(errors).length) {
      Object.entries(errors).forEach(([name, message]) =>
        showFieldError(name, message),
      );
      const firstInvalid = form.querySelector('[aria-invalid="true"]');
      firstInvalid?.focus();
      return;
    }
    submitLogin(values);
  });

  initializeCaptcha();
});

const form = document.querySelector("#registration-form");

if (form) {
  const apiUrl = new URL(
    "../../backend/auth/registration.php",
    window.location.href,
  );
  const formError = form.querySelector(".form-error");
  const submitButton = form.querySelector("#create-account");
  const passwordInput = form.elements.password;
  const captchaError = form.querySelector('[data-error="captcha"]');
  let captchaWidgetId = null;
  let captchaToken = "";

  const passwordRules = {
    length: (value) =>
      Array.from(value).length >= 8 &&
      Array.from(value).length <= 64 &&
      new TextEncoder().encode(value).length <= 72,
    upper: (value) => /[A-Z]/.test(value),
    lower: (value) => /[a-z]/.test(value),
    digit: (value) => /\d/.test(value),
    special: (value) => /[^A-Za-z0-9\s]/.test(value),
  };

  function showErrorMessage(message) {
    formError.textContent = message;
  }

  function showFieldError(name, message) {
    if (name === "captcha") {
      captchaError.textContent = message;
      return;
    }

    const input = form.elements[name];
    const label = input.closest("label");
    input.classList.add("invalid");
    input.setAttribute("aria-invalid", "true");
    label.querySelector("small").textContent = message;
  }

  function showValidationErrors(errors) {
    Object.entries(errors).forEach(([name, message]) =>
      showFieldError(name, message),
    );
    const firstInvalid = form.querySelector('[aria-invalid="true"]');
    firstInvalid?.focus();
  }

  function clearErrors() {
    formError.textContent = "";
    captchaError.textContent = "";
    form
      .querySelectorAll(".invalid")
      .forEach((input) => input.classList.remove("invalid"));
    form.querySelectorAll('[aria-invalid="true"]').forEach((input) => {
      input.removeAttribute("aria-invalid");
    });
    form.querySelectorAll("small").forEach((element) => {
      element.textContent = "";
    });
  }

  function updatePasswordRules() {
    Object.entries(passwordRules).forEach(([name, test]) => {
      form
        .querySelector(`[data-rule="${name}"]`)
        .classList.toggle("met", test(passwordInput.value));
    });
  }

  function validateRegistration() {
    const values = {
      first_name: form.elements.first_name.value.trim(),
      last_name: form.elements.last_name.value.trim(),
      email: form.elements.email.value.trim(),
      contact_number: form.elements.contact_number.value.replace(/\s/g, ""),
      password: passwordInput.value,
      confirm_password: form.elements.confirm_password.value,
    };
    const errors = {};

    for (const [name, label] of [
      ["first_name", "First name"],
      ["last_name", "Last name"],
    ]) {
      if (!values[name]) errors[name] = `${label} is required.`;
      else if (values[name].length > 80)
        errors[name] = `${label} must be 80 characters or fewer.`;
    }
    if (!values.email) errors.email = "Email address is required.";
    else if (
      values.email.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)
    ) {
      errors.email = "Enter a valid email address.";
    }
    if (!values.contact_number)
      errors.contact_number = "Mobile number is required.";
    else if (!/^09\d{9}$/.test(values.contact_number)) {
      errors.contact_number = "Use 11 digits starting with 09.";
    }
    if (!values.password) errors.password = "Password is required.";
    else if (
      !Object.values(passwordRules).every((test) => test(values.password))
    ) {
      errors.password =
        "Use 8-64 characters with uppercase, lowercase, a number, and a symbol.";
    }
    if (!values.confirm_password)
      errors.confirm_password = "Please confirm your password.";
    else if (values.confirm_password !== values.password) {
      errors.confirm_password = "Passwords do not match.";
    }
    if (!form.elements.agreedToTerms.checked) {
      errors.agreedToTerms =
        "Please accept the Terms of Service and Privacy Policy.";
    }
    if (!captchaToken) errors.captcha = "Please complete the CAPTCHA.";

    return { values, errors };
  }

  async function submitRegistration(values) {
    submitButton.disabled = true;
    submitButton.textContent = "Creating account…";

    try {
      const response = await fetch(apiUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "submitRegistration",
          ...values,
          agreedToTerms: form.elements.agreedToTerms.checked,
          captchaToken,
        }),
      });
      const result = await response.json();

      if (!response.ok) {
        if (result.errors) showValidationErrors(result.errors);
        if (
          result.errors?.captcha &&
          window.grecaptcha &&
          captchaWidgetId !== null
        ) {
          captchaToken = "";
          window.grecaptcha.reset(captchaWidgetId);
        }
        showErrorMessage(
          result.message || "Registration could not be completed.",
        );
        return;
      }

      sessionStorage.setItem("registrationFlowToken", result.flowToken);
      location.assign("check-email.html");
    } catch (error) {
      showErrorMessage(
        "Registration is temporarily unavailable. Please try again later.",
      );
    } finally {
      submitButton.disabled = false;
      submitButton.textContent = "Create Account";
    }
  }

  async function initializeCaptcha() {
    try {
      const configUrl = new URL(
        "../../backend/auth/registration_config.php",
        window.location.href,
      );
      const response = await fetch(configUrl, {
        headers: { Accept: "application/json" },
      });
      if (!response.ok)
        throw new Error("CAPTCHA configuration is unavailable.");
      const { captchaSiteKey } = await response.json();
      if (!captchaSiteKey)
        throw new Error("CAPTCHA configuration is unavailable.");

      window.onRegistrationCaptchaLoaded = () => {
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
        "https://www.google.com/recaptcha/api.js?render=explicit&onload=onRegistrationCaptchaLoaded";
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
      const input = button.previousElementSibling;
      const show = input.type === "password";
      input.type = show ? "text" : "password";
      button.setAttribute("aria-pressed", String(show));
      button.setAttribute(
        "aria-label",
        show ? "Hide password" : "Show password",
      );
    });
  });

  passwordInput.addEventListener("input", updatePasswordRules);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    clearErrors();
    const { values, errors } = validateRegistration();
    if (Object.keys(errors).length) {
      showValidationErrors(errors);
      return;
    }
    submitRegistration(values);
  });

  initializeCaptcha();
}

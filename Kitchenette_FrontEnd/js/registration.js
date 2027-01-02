const form = document.querySelector("#registration-form");
const fields = form.elements;
const button = form.querySelector(".submit-btn");

// Update the password checklist while the visitor types.
fields.password.addEventListener("input", () => {
  // Recheck each SDD password requirement as the visitor types.
  const rules = checkPasswordRules(fields.password.value);

  // Mark each satisfied requirement in the checklist.
  Object.entries(rules).forEach(([name, passed]) => {
    form.querySelector(`[data-rule="${name}"]`).classList.toggle("met", passed);
  });

  // Update the same Weak, Medium, and Strong meter used on password reset.
  updatePasswordStrength(form, fields.password.value, rules);
});

// Validate the form and send the registration request to PHP.
async function submitRegistration(event) {
  // Stop the browser from sending the form as a page navigation.
  event.preventDefault();
  clearErrors(form);

  // Read the Google CAPTCHA token for server-side verification.
  const captchaToken = getCaptcha();
  const data = {
    action: "submitRegistration",
    captchaToken,
    agreedToTerms: fields.agreedToTerms.checked,
  };
  let valid = true;

  // Check each required field before sending the request.
  ["first_name", "last_name", "email", "contact_number", "password", "confirm_password"].forEach((name) => {
    data[name] = name.includes("password")
      ? fields[name].value
      : fields[name].value.trim();

    if (!data[name]) {
      showFieldError(fields[name], "This field is required.");
      valid = false;
    }
  });

  // Keep the mobile number in digits before checking its format.
  data.contact_number = data.contact_number.replace(/\s/g, "");

  // Check the email format before the server request.
  if (data.email && !isEmail(data.email)) {
    showFieldError(fields.email, "Enter a valid email address.");
    valid = false;
  }

  // Keep the existing local mobile-number format check.
  if (data.contact_number && !/^09\d{9}$/.test(data.contact_number)) {
    showFieldError(fields.contact_number, "Use 11 digits starting with 09.");
    valid = false;
  }

  // Check all password requirements and the confirmation value.
  const passwordRules = checkPasswordRules(data.password);
  if (data.password && !Object.values(passwordRules).every(Boolean)) {
    showFieldError(fields.password, "Follow all the password rules.");
    valid = false;
  }
  if (data.confirm_password && data.password !== data.confirm_password) {
    showFieldError(fields.confirm_password, "Passwords do not match.");
    valid = false;
  }

  // Require a real CAPTCHA response before sending the form.
  if (!captchaToken) {
    showBelow("captcha-error", "Please complete the CAPTCHA.");
    valid = false;
  }

  // Require acceptance of the Terms of Service and Privacy Policy.
  if (!data.agreedToTerms) {
    showBelow("terms-error", "Accept the Terms of Service and Privacy Policy.");
    valid = false;
  }

  // Keep invalid values on the page and focus the first field with an error.
  if (!valid) {
    form.querySelector(".invalid input")?.focus();
    return;
  }

  // Prevent repeated clicks while PHP processes registration.
  button.disabled = true;

  try {
    // Send the form to the real registration PHP endpoint.
    const { ok, result } = await KitchenetteAuth.post("registration.php", data);

    if (ok && result.flowToken) {
      // Keep the server-issued token and email for the verification page.
      sessionStorage.setItem("registrationFlowToken", result.flowToken);
      sessionStorage.setItem("registrationEmail", data.email);
      sessionStorage.removeItem("cooldown_registrationFlowToken");
      location.assign("check-email.html");
      return;
    }

    // Show field errors returned by PHP without revealing duplicate accounts.
    Object.entries(result.errors || {}).forEach(([name, message]) => {
      if (name === "captcha") showBelow("captcha-error", message);
      else if (name === "agreedToTerms") showBelow("terms-error", message);
      else if (fields[name]) showFieldError(fields[name], message);
    });

    // Display the server message for validation, CAPTCHA, or request errors.
    showErrorMessage(form, result.message || "Registration could not be completed.");
  } catch (error) {
    // Display a clear message when the PHP server cannot be reached or read.
    showErrorMessage(form, error.message || "Registration is temporarily unavailable.");
  } finally {
    // Allow another attempt and require a fresh CAPTCHA token.
    button.disabled = false;
    resetCaptcha();
  }
}
form.addEventListener("submit", submitRegistration);

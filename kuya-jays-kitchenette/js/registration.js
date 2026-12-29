// Registration checks, in the same order as the Login swimlane (run on Create Account)
const form = document.querySelector("#registration-form, #signup-form");

if (form) {
  const {
    first_name,
    last_name,
    email,
    mobile,
    password,
    confirm,
    terms,
    captcha,
  } = form.elements;
  const formError = form.querySelector(".form-error");
  const rules = {
    length: /.{8,}/,
    upper: /[A-Z]/,
    lower: /[a-z]/,
    digit: /\d/,
    special: /[^A-Za-z0-9\s]/,
  };

  // Each eye button shows or hides only its own box
  form.querySelectorAll(".eye").forEach((button) => {
    button.addEventListener("click", () => {
      const input = button.previousElementSibling;
      const show = input.type === "password";
      input.type = show ? "text" : "password";
      button.setAttribute("aria-pressed", show);
      button.setAttribute(
        "aria-label",
        show ? "Hide password" : "Show password",
      );
    });
  });

  // The checklist turns green as each rule is met
  const updateRules = () =>
    Object.entries(rules).map(([name, rule]) => {
      const met = rule.test(password.value);
      form.querySelector(`[data-rule="${name}"]`).classList.toggle("met", met);
      return met;
    });
  password.addEventListener("input", updateRules);

  const showError = (input, message) => {
    input.classList.add("invalid");
    input.closest("label").querySelector("small").textContent = message;
  };

  const clearErrors = () => {
    formError.textContent = "";
    form
      .querySelectorAll(".invalid")
      .forEach((el) => el.classList.remove("invalid"));
    form.querySelectorAll("small").forEach((el) => (el.textContent = ""));
  };

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    clearErrors();

    // 1. CAPTCHA
    if (!captcha.checked) {
      formError.textContent = "CAPTCHA error: please try again.";
      return;
    }

    // 2. Fields complete and in a valid format
    const bad = [
      first_name,
      last_name,
      email,
      mobile,
      password,
      confirm,
    ].filter((input) => {
      let message = "";
      if (!input.value.trim()) message = "This field is required.";
      else if (input === email && !/^\S+@\S+\.\S+$/.test(input.value.trim()))
        message = "Enter a valid email address.";
      else if (
        input === mobile &&
        !/^09\d{9}$/.test(input.value.replace(/\s/g, ""))
      )
        message = "Use 11 digits starting with 09.";
      if (message) showError(input, message);
      return message;
    });
    if (bad.length) return bad[0].focus();

    // 3. Password meets the policy and matches
    const passed = updateRules().every(Boolean);
    if (!passed)
      return showError(password, "Complete all the password rules below.");
    if (password.value !== confirm.value)
      return showError(confirm, "Passwords do not match.");

    // 4. Terms of Service and Privacy Policy
    if (!terms.checked) {
      formError.textContent =
        "Please accept the Terms of Service and Privacy Policy.";
      return;
    }

    // Next: the back end checks the email and sends the 6-digit code
    location.href = "check-email.html";
  });
}

const form = document.querySelector("#password-form");
const { new_password: password, confirm_password: confirm } = form.elements;
const popup = document.querySelector("#confirm");
const submit = form.querySelector(".submit-btn");

// Check password requirements and update the list beside the form.
function updatePasswordRules() {
  // Check the five password requirements separately from password confirmation.
  const rules = checkPasswordRules(password.value);
  const match = password.value !== "" && password.value === confirm.value;

  // Update the five requirement marks and the separate confirmation mark.
  Object.entries(rules).forEach(([name, passed]) => {
    form.querySelector(`[data-rule="${name}"]`).classList.toggle("met", passed);
  });
  form.querySelector('[data-rule="match"]').classList.toggle("met", match);

  // Rate strength from the five password requirements, not the match result.
  updatePasswordStrength(form, password.value, rules);

  return { ...rules, match };
}

// Require the verified reset token and email before allowing a password change.
if (!sessionStorage.getItem("resetToken") || !sessionStorage.getItem("resetEmail")) {
  showErrorMessage(form, "Your reset session has ended. Go to Forgot Password and start again.");
  submit.disabled = true;
} else {
  showSuccessMessage(form, "OTP verified. Enter your new password.");
}

// Update the password checklist while the visitor types.
form.addEventListener("input", updatePasswordRules);

// Validate the new password before asking the visitor to confirm the change.
function resetPassword(event) {
  // Stop the browser from sending the form before the confirmation step.
  event.preventDefault();
  clearErrors(form);

  const rules = updatePasswordRules();

  // Require every password rule; confirmation is checked as a separate condition.
  const passwordIsStrong = Object.values(checkPasswordRules(password.value)).every(Boolean);

  if (!passwordIsStrong) {
    showFieldError(password, "Follow all five password requirements.");
  }
  if (!rules.match) {
    showFieldError(confirm, "Passwords do not match.");
  }

  // Ask for confirmation only when all five rules pass and both passwords match.
  if (passwordIsStrong && rules.match) popup.showModal();
}
form.addEventListener("submit", resetPassword);

// Close the confirmation dialog without changing the password.
function cancelPasswordChange() {
  popup.close();
}
document.querySelector("#cancel").addEventListener("click", cancelPasswordChange);

// Send the confirmed password change to PHP.
async function confirmPasswordChange() {
  // Close the dialog and stop duplicate submissions.
  popup.close();
  submit.disabled = true;

  try {
    // Send the verified reset flow, email, and new password to PHP.
    const { ok, result } = await KitchenetteAuth.post("password_reset.php", {
      action: "resetPassword",
      flowToken: sessionStorage.getItem("resetToken"),
      email: sessionStorage.getItem("resetEmail"),
      new_password: password.value,
      confirm_password: confirm.value,
    });

    if (!ok) {
      // Show server validation errors beside the matching password fields.
      Object.entries(result.errors || {}).forEach(([name, message]) => {
        if (name === "new_password") showFieldError(password, message);
        if (name === "confirm_password") showFieldError(confirm, message);
      });

      showErrorMessage(form, result.message || "Password could not be changed.");
      return;
    }

    // Remove the verified reset token after the server confirms the password change.
    sessionStorage.removeItem("resetToken");
    sessionStorage.removeItem("resetEmail");

    // Show the success screen after PHP ends the old sessions and trusted devices.
    form.hidden = true;
    document.querySelector(".done").hidden = false;
  } catch (error) {
    // Keep the visitor on the page when the server cannot be reached.
    showErrorMessage(form, error.message || "Password reset is temporarily unavailable.");
  } finally {
    // Allow another attempt when PHP did not navigate away from this page.
    submit.disabled = false;
  }
}
document.querySelector("#yes").addEventListener("click", confirmPasswordChange);

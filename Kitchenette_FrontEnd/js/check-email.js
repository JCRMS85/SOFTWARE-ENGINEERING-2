codePage({
  file: "registration.php",
  tokenKey: "registrationFlowToken",
  emailKey: "registrationEmail",
  verifyAction: "verifyRegistrationOtp",
  onVerified() {
    // Remove the completed registration flow details from this browser tab.
    sessionStorage.removeItem("registrationFlowToken");
    sessionStorage.removeItem("registrationEmail");

    // Show the verified screen so the customer can return to the login page.
    form.hidden = true;
    document.querySelector(".done").hidden = false;
  },
});

// Coming from Login, the account exists, so the SDD's direct wording is used.
if (new URLSearchParams(location.search).get("from") === "login") {
  document.querySelector("#code-form .hint").textContent =
    "A 6-digit code was sent to your email. It expires in 5 minutes.";
}

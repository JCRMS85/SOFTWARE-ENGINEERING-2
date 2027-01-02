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

codePage({
  file: "registration.php",
  tokenKey: "registrationFlowToken",
  verifyAction: "verifyRegistrationOtp",
  onVerified() {
    sessionStorage.removeItem("registrationFlowToken");
    form.hidden = true;
    document.querySelector(".done").hidden = false;
  },
});

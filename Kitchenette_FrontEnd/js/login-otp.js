// Reuse the shared 6-digit code page for the management login OTP.
codePage({
  file: "login.php",
  tokenKey: "loginFlowToken",
  emailKey: "loginEmail",
  verifyAction: "verifyLoginOtp",
  // Include the checkbox choice when verifying.
  extraData: () => ({ trustDevice: document.querySelector("#trust-device").checked }),
  // After 5 wrong codes the user must log in again.
  onRestart: () => redirectToLogin("?otp=locked"),
  onVerified(result) {
    sessionStorage.removeItem("loginFlowToken");
    sessionStorage.removeItem("loginEmail");
    if (!redirectToDashboard(result)) showErrorMessage(form, "The dashboard could not be opened.");
  },
});

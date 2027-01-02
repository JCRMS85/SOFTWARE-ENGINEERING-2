codePage({
  file: "password_reset.php",
  tokenKey: "resetToken",
  emailKey: "resetEmail",
  verifyAction: "verifyResetOtp",
  onVerified() {
    // Move to the new-password form after PHP confirms the reset OTP.
    location.assign("new-password.html");
  },
});

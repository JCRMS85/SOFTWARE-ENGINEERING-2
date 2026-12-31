codePage({
  file: "password_reset.php",
  tokenKey: "resetToken",
  verifyAction: "verifyResetOtp",
  onVerified: () => location.assign("new-password.html"),
});

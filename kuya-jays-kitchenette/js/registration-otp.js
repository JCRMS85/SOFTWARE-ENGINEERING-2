const otpForm = document.querySelector("#otp-form");

if (otpForm) {
  const apiUrl = new URL(
    "../../backend/auth/registration.php",
    window.location.href,
  );
  const otpInput = otpForm.elements.otp;
  const otpError = document.querySelector("#otp-error");
  const formError = otpForm.querySelector(".form-error");
  const otpStatus = otpForm.querySelector(".otp-status");
  const verifyButton = document.querySelector("#verify-code");
  const resendButton = document.querySelector("#resend-code");
  const flowTokenKey = "registrationFlowToken";
  let flowToken = sessionStorage.getItem(flowTokenKey);
  let resendTimer;

  function showOtpVerificationView() {
    otpForm.hidden = false;
    document.querySelector("#verified-view").hidden = true;
    document.querySelector("#verification-title").textContent =
      "Check Your Email";
  }

  function showAccountVerifiedView() {
    otpForm.hidden = true;
    document.querySelector("#verified-view").hidden = false;
    document.querySelector("#verification-title").textContent =
      "Email Verified";
  }

  function showSuccessMessage(message) {
    otpStatus.textContent = message;
  }

  function showErrorMessage(message) {
    formError.textContent = message;
  }

  function setResendCooldown(seconds) {
    clearInterval(resendTimer);
    let remaining = seconds;
    resendButton.disabled = true;
    resendButton.textContent = `Resend code in ${remaining}s`;
    resendTimer = setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        clearInterval(resendTimer);
        resendButton.disabled = false;
        resendButton.textContent = "Resend code";
      } else {
        resendButton.textContent = `Resend code in ${remaining}s`;
      }
    }, 1000);
  }

  async function requestRegistrationAction(action, values = {}) {
    const response = await fetch(apiUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, flowToken, ...values }),
    });
    const result = await response.json();
    if (!response.ok)
      throw new Error(result.message || "The request could not be completed.");
    if (result.flowToken) {
      flowToken = result.flowToken;
      sessionStorage.setItem(flowTokenKey, flowToken);
    }
    return result;
  }

  async function verifyRegistrationOtp(event) {
    event.preventDefault();
    otpError.textContent = "";
    formError.textContent = "";
    otpStatus.textContent = "";
    otpInput.removeAttribute("aria-invalid");

    if (!/^\d{6}$/.test(otpInput.value.trim())) {
      otpError.textContent = "Enter the six-digit code from your email.";
      otpInput.setAttribute("aria-invalid", "true");
      otpInput.focus();
      return;
    }

    verifyButton.disabled = true;
    try {
      const result = await requestRegistrationAction("verifyRegistrationOtp", {
        otp: otpInput.value.trim(),
      });
      sessionStorage.removeItem(flowTokenKey);
      clearInterval(resendTimer);
      document.querySelector("#verified-view .success-message").textContent =
        result.message;
      showAccountVerifiedView();
    } catch (error) {
      showErrorMessage(
        error instanceof TypeError
          ? "Verification is temporarily unavailable. Please try again."
          : error.message,
      );
    } finally {
      verifyButton.disabled = false;
    }
  }

  async function clickResendOtp() {
    formError.textContent = "";
    otpStatus.textContent = "";
    resendButton.disabled = true;
    try {
      const result = await requestRegistrationAction("clickResendOtp");
      showSuccessMessage(result.message);
      setResendCooldown(60);
    } catch (error) {
      showErrorMessage(
        error instanceof TypeError
          ? "A new code could not be requested. Please try again."
          : error.message,
      );
      resendButton.disabled = false;
    }
  }

  otpForm.addEventListener("submit", verifyRegistrationOtp);
  resendButton.addEventListener("click", clickResendOtp);
  showOtpVerificationView();

  if (!flowToken) {
    formError.textContent =
      "Your verification session is unavailable. Please start registration again.";
    verifyButton.disabled = true;
    resendButton.disabled = true;
  } else {
    setResendCooldown(60);
  }
}

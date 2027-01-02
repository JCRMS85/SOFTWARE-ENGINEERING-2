const form = document.querySelector("#code-form");
const boxes = [...form.querySelectorAll(".code input")];
const resend = document.querySelector("#resend");
const getCode = () => boxes.map((box) => box.value).join("");

// Spread typed, pasted, or browser-filled digits across the six OTP boxes.
function fillCode(start, text) {
  const digits = text.replace(/\D/g, "").slice(0, boxes.length - start);

  digits.split("").forEach((digit, index) => {
    boxes[start + index].value = digit;
  });

  boxes[Math.min(start + digits.length, boxes.length - 1)].focus();
}

// Allow browser OTP autofill in the first box.
boxes.forEach((box, index) => {
  box.removeAttribute("maxlength");
  if (index === 0) box.autocomplete = "one-time-code";

  // Move typed digits into the correct boxes.
  box.addEventListener("input", () => {
    const typed = box.value;
    box.value = "";
    fillCode(index, typed);
  });

  // Move focus back when the current box is empty and Backspace is pressed.
  box.addEventListener("keydown", (event) => {
    if (event.key === "Backspace" && !box.value) boxes[index - 1]?.focus();
  });

  // Spread a pasted six-digit code across all boxes.
  box.addEventListener("paste", (event) => {
    event.preventDefault();
    fillCode(0, event.clipboardData.getData("text"));
  });
});

// Connect the registration and password-reset OTP pages to their PHP actions.
// Make the user wait before asking for another code.
function startCooldown(key) {
  const timer = setInterval(showTimeLeft, 1000);

  function showTimeLeft() {
    // The saved end time keeps the wait going after a page refresh.
    const left = Math.ceil((sessionStorage.getItem(key) - Date.now()) / 1000);
    resend.disabled = left > 0;
    resend.textContent = left > 0 ? `Resend OTP in ${left}s` : "Resend OTP";
    if (left <= 0) clearInterval(timer);
  }

  showTimeLeft();
}

function codePage({ file, tokenKey, emailKey, verifyAction, onVerified, extraData, onRestart }) {
  // Keeps the last PHP reply so onVerified can read it.
  let reply = {};
  const submit = form.querySelector(".submit-btn");

  // Require the server-issued flow token and the email saved by the previous page.
  if (!sessionStorage.getItem(tokenKey) || !sessionStorage.getItem(emailKey)) {
    showErrorMessage(form, "Your verification session has ended. Return to Login and start again.");
    submit.disabled = true;
    resend.disabled = true;
    return;
  }

  // Send OTP verification or resend requests to the correct PHP endpoint.
  const cooldownKey = "cooldown_" + tokenKey;

  async function call(data) {
    try {
      const { ok, result } = await KitchenetteAuth.post(file, {
        ...data,
        email: sessionStorage.getItem(emailKey),
        flowToken: sessionStorage.getItem(tokenKey),
      });

      reply = result;

      // PHP asks for a fresh login after too many wrong codes.
      if (result.restartLogin && onRestart) {
        onRestart();
        return false;
      }

      // PHP sends a new token after a resend, so save it for the next check.
      if (ok && result.flowToken) {
        sessionStorage.setItem(tokenKey, result.flowToken);
      }

      if (!ok) {
        // Use a fallback that matches the action that failed.
        const fallback = data.action === "clickResendOtp"
          ? "The code could not be resent. Please try again."
          : "Incorrect or expired OTP. Please try again.";
        showErrorMessage(form, result.message || fallback);
        return false;
      }

      return true;
    } catch (error) {
      // Show a connection error rather than treating the OTP as verified.
      showErrorMessage(form, error.message || "Verification is temporarily unavailable.");
      return false;
    }
  }

  // Verify the six-digit code with PHP.
  form.addEventListener("submit", async (event) => {
    // Stop the browser from navigating before PHP checks the code.
    event.preventDefault();
    clearErrors(form);

    // Require exactly six digits before sending the request.
    const otp = getCode();
    if (!/^\d{6}$/.test(otp)) {
      showErrorMessage(form, "Enter the 6-digit code.");
      return;
    }

    // Prevent another verification request while PHP checks this code.
    submit.disabled = true;

    if (await call({ action: verifyAction, otp, ...extraData?.() })) {
      onVerified(reply);
      return;
    }

    // Clear an incorrect code so the visitor can enter another one.
    submit.disabled = false;
    boxes.forEach((box) => {
      box.value = "";
    });
    boxes[0].focus();
  });

  // Ask PHP to enforce the resend cooldown and hourly request limit.
  async function clickResendOtp() {
    resend.disabled = true;
    clearErrors(form);

    const sent = await call({ action: "clickResendOtp" });

    if (sent) {
      // Start a new 60-second wait.
      sessionStorage.setItem(cooldownKey, Date.now() + 60000);
      // Show a generic success message without displaying the code or account status.
      showSuccessMessage(form, "A new OTP has been sent to your email.");
      boxes.forEach((box) => {
        box.value = "";
      });
    }

    // Re-enable the button; PHP remains responsible for all resend limits.
    startCooldown(cooldownKey);
  }
  resend.addEventListener("click", clickResendOtp);

  // A code was just sent, so start the wait when the page opens.
  if (!sessionStorage.getItem(cooldownKey)) {
    sessionStorage.setItem(cooldownKey, Date.now() + 60000);
  }
  startCooldown(cooldownKey);
  boxes[0].focus();
}

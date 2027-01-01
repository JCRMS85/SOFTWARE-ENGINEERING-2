const form = document.querySelector("#code-form");
const boxes = [...form.querySelectorAll(".code input")]; // six digit boxes
const resend = document.querySelector("#resend");
const getCode = () => boxes.map((box) => box.value).join("");

function fill(start, text) {
  // spread typed, pasted or auto-filled digits across the boxes
  const digits = text.replace(/\D/g, "").slice(0, boxes.length - start);
  [...digits].forEach((digit, i) => (boxes[start + i].value = digit));
  boxes[Math.min(start + digits.length, boxes.length - 1)].focus();
}

boxes.forEach((box, i) => {
  box.removeAttribute("maxlength"); // so auto-fill is not cut to one digit
  if (i === 0) box.autocomplete = "one-time-code";
  box.addEventListener("input", () => {
    const typed = box.value;
    box.value = "";
    fill(i, typed);
  });
  box.addEventListener("keydown", (event) => {
    if (event.key === "Backspace" && !box.value) boxes[i - 1]?.focus();
  });
  box.addEventListener("paste", (event) => {
    event.preventDefault();
    fill(0, event.clipboardData.getData("text"));
  });
});

let timer;
function cooldown(seconds) {
  // wait before resending
  clearTimeout(timer);
  resend.disabled = seconds > 0;
  resend.textContent = seconds > 0 ? `Resend OTP in ${seconds}s` : "Resend OTP";
  if (seconds > 0) timer = setTimeout(() => cooldown(seconds - 1), 1000);
}

function codePage({ file, tokenKey, verifyAction, onVerified }) {
  // shared by Verify Email and Reset OTP
  const submit = form.querySelector(".submit-btn");
  if (!sessionStorage.getItem(tokenKey)) {
    // opened directly, so there is nothing to verify
    showMessage(
      form,
      "Your session has ended. Go back to Login and start again.",
    );
    submit.disabled = resend.disabled = true;
    return;
  }

  async function call(data) {
    try {
      const { ok, result } = await sendToServer(file, {
        ...data,
        flowToken: sessionStorage.getItem(tokenKey),
      });
      if (result.flowToken) sessionStorage.setItem(tokenKey, result.flowToken); // newest token
      if (!ok)
        showMessage(form, result.message || "Incorrect or expired code.");
      return ok;
    } catch {
      showMessage(form, "Verification is temporarily unavailable. Try again.");
      return false;
    }
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    showMessage(form, "");
    showSuccess(form, "");
    const otp = getCode();
    if (otp.length !== 6) return showMessage(form, "Enter the 6-digit code.");
    submit.disabled = true;
    if (await call({ action: verifyAction, otp })) return onVerified();
    submit.disabled = false;
    boxes.forEach((box) => (box.value = ""));
    boxes[0].focus();
  });

  resend.addEventListener("click", async () => {
    resend.disabled = true;
    showMessage(form, "");
    showSuccess(form, "");
    if (await call({ action: "clickResendOtp" })) {
      // confirm the new code (worded so it never reveals if an email exists)
      showSuccess(form, "A new code was requested. Check your email.");
      boxes.forEach((box) => (box.value = ""));
      cooldown(60);
      showDemoMail();
    } else resend.disabled = false;
  });

  cooldown(60); // a code was just sent
  boxes[0].focus();
  showDemoMail(); // demo only: the code "arrives" on this page
}

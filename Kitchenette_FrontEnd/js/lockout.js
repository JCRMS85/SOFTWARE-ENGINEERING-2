// Lockout countdown shared by Customer and Management Login.
// The page script must define: form, button and email.
let lockTimer;

// Show the time left while the account is locked.
function showLockoutState(seconds) {
  const end = Date.now() + seconds * 1000;
  clearInterval(lockTimer);
  lockTimer = setInterval(showTimeLeft, 1000);

  function showTimeLeft() {
    const left = Math.ceil((end - Date.now()) / 1000);
    if (left <= 0) {
      stopLockCountdown();
      return;
    }
    button.disabled = true;
    const minutes = String(Math.floor(left / 60)).padStart(2, "0");
    const secs = String(left % 60).padStart(2, "0");
    showErrorMessage(form, `Login temporarily locked\nToo many failed attempts. Try again in ${minutes}:${secs}.`);
  }

  showTimeLeft();
}

function stopLockCountdown() {
  clearInterval(lockTimer);
  button.disabled = false;
  showErrorMessage(form, "");
}

// Stop the countdown when a different email is typed (call once per page).
function watchLockedEmail() {
  email.addEventListener("input", () => {
    if (button.disabled) stopLockCountdown();
  });
}

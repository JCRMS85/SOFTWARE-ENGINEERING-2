const BACKEND = "../../Kitchenette_BackEnd/auth/"; // folder of the PHP files

// FRONT-END STAGE: no backend or database yet, so the browser pretends to be one.
// Change to false when the PHP files are ready.
const USE_DEMO = true;
const DEMO = USE_DEMO && ["localhost", "127.0.0.1"].includes(location.hostname);

async function sendToServer(file, data) {
  // sends form data to PHP
  if (DEMO) return demoReply(file, data);
  const response = await fetch(BACKEND + file, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  const result = await response.json(); // read the reply
  return { ok: response.ok, result };
}

// ----- Pretend server (demo only). PHP must enforce these rules for real. -----
// Accounts and codes are kept in this browser, so use made-up passwords.
const CODE_LIFE = 5 * 60 * 1000; // a code works for 5 minutes
const MAX_TRIES = 5; // wrong guesses before a code stops working
const MAX_CODES = 5; // codes per email per hour
const HOUR = 60 * 60 * 1000;
const LIMIT_MESSAGE = "Maximum OTP Requests Reached, Try Again After 1 Hour.";

const load = (key) => JSON.parse(localStorage.getItem(key)) || {};
const store = (key, value) => localStorage.setItem(key, JSON.stringify(value));

// Makes a new code. deliver = false means no code is emailed (the page looks the same).
// Returns false when this email already asked for too many codes.
function sendCode(email, deliver, notice = "") {
  const codes = load("demoCodes");
  const sent = (codes[email]?.sent || []).filter(
    (time) => Date.now() - time < HOUR,
  );
  if (sent.length >= MAX_CODES) return false;

  const code = String(Math.floor(100000 + Math.random() * 900000));
  codes[email] = {
    code: deliver ? code : "none", // "none" can never be typed
    expires: Date.now() + CODE_LIFE,
    tries: 0,
    sent: [...sent, Date.now()],
  };
  store("demoCodes", codes);
  sessionStorage.setItem(
    "demoMail",
    deliver ? "Your verification code is " + code : notice,
  );
  return true;
}

// Returns "" when the code is right, otherwise the error to show.
function checkCode(email, typed) {
  const codes = load("demoCodes");
  const entry = codes[email];
  if (!entry?.code)
    return "This code is no longer valid. Click Resend OTP for a new one.";
  if (Date.now() > entry.expires)
    return "This code has expired. Click Resend OTP for a new one.";

  let error = "";
  if (typed === entry.code) {
    entry.code = ""; // a code can be used only once
  } else {
    entry.tries += 1;
    const left = MAX_TRIES - entry.tries;
    error = `Incorrect or expired code. Attempts left: ${left}.`;
    if (left <= 0) {
      entry.code = "";
      error = "Too many incorrect attempts. Click Resend OTP for a new code.";
    }
  }
  store("demoCodes", codes);
  return error;
}

// Stands in for the email inbox: shows the "email" on screen
function showDemoMail() {
  const mail = sessionStorage.getItem("demoMail");
  sessionStorage.removeItem("demoMail");
  if (mail) setTimeout(() => alert(mail), 100);
}

function demoReply(file, data) {
  const accounts = load("demoAccounts");
  const save = () => store("demoAccounts", accounts);
  const email = (data.email || data.flowToken || "").toLowerCase(); // token = email
  const account = accounts[email];
  const ok = (result = {}) => ({ ok: true, result });
  const no = (result) => ({ ok: false, result });
  const tooMany = () => no({ message: LIMIT_MESSAGE });
  const EXISTS =
    "Account Already Exists: this email is already registered. Please log in.";

  if (data.otp) {
    const error = checkCode(email, data.otp);
    if (error) return no({ message: error });
  }

  switch (data.action) {
    case "submitRegistration":
      // a verified email gets a notice instead of a code
      if (!sendCode(email, !account?.verified, EXISTS)) return tooMany();
      if (!account?.verified) {
        accounts[email] = { password: data.password, verified: false };
        save();
      }
      return ok({ flowToken: email });

    case "verifyRegistrationOtp":
      if (account) account.verified = true;
      save();
      return ok();

    case "submitLogin": {
      const locks = load("demoLocks");
      const lock = locks[email] || { tries: 0, until: 0 };
      const wait = Math.ceil((lock.until - Date.now()) / 1000);
      if (wait > 0) return no({ lockSeconds: wait });
      if (account?.password === data.password) {
        delete locks[email];
        store("demoLocks", locks);
        if (account.verified) return ok();
        const sent = sendCode(email, true);
        return no({
          unverified: true,
          flowToken: email,
          message: sent ? "" : LIMIT_MESSAGE,
        });
      }
      lock.tries = lock.until ? 1 : lock.tries + 1;
      lock.until = lock.tries >= 3 ? Date.now() + 300000 : 0; // 5-minute lock
      locks[email] = lock;
      store("demoLocks", locks);
      return no(lock.until ? { lockSeconds: 300 } : {});
    }

    case "requestPasswordResetOtp":
      // same answer whether or not the email has an account
      if (!sendCode(email, Boolean(account))) return tooMany();
      return ok({ flowToken: email });

    case "clickResendOtp": {
      const resetting = file === "password_reset.php";
      const deliver = resetting ? Boolean(account) : !account?.verified;
      if (!sendCode(email, deliver, resetting ? "" : EXISTS)) return tooMany();
      return ok({ flowToken: email });
    }

    case "resetPassword": {
      if (account) {
        account.password = data.new_password;
        save();
        const locks = load("demoLocks");
        delete locks[email]; // failed attempts are cleared
        store("demoLocks", locks);
      }
      return ok();
    }

    default: // the reset code was correct (checked above)
      return ok({ flowToken: email });
  }
}

> **Current status:** only `registration.php` and `registration_config.php` exist. `login.php`, `password_reset.php`, `logout.php`, `session_status.php` and `csrf_token.php` still need to be built. The front end accepts replies without `success` and works without a CSRF token until `csrf_token.php` is added.

> **Database alignment:** `database/schema.sql` (from the SDD data dictionary) is the source of truth. Where this guide mentions `customers`, `registration_otps`, `registration_otp_events` or `registration_records`, use `users`, `otp_tokens` and `roles` instead. Registration PHP already does.

# Backend Guide: Customer Authentication

This guide explains the PHP work needed to connect the front end to the backend. The PHP files are **not included** in this front-end project. Do not replace the requests with browser demo data or hard-coded responses.

**API contract note:** The SRS and SDD describe the authentication actions and security rules, but they do not prescribe exact PHP filenames or JSON field names. The endpoint filenames and the `success`, `message`, `errors`, `csrfToken`, `flowToken`, `lockSeconds`, and `redirectUrl` fields below are the explicit integration contract for this ZIP. The PHP backend should implement this contract as written. `flowToken` is an additional opaque server-issued value used to bind each OTP/reset step to its email and flow; it is a front-end/backend integration detail, not a field named in the SDD sequence diagrams. If the backend team uses a different flow-state method, coordinate that change with the front-end before integration.

## 1. Folder layout

Put the two public project folders beside each other inside `public_html`. Keep the names and relative locations shown here. Keep private configuration outside `public_html`, one level above it, as required by the SDD:

```text
HostingAccount/
├── private_config/
│   └── config.php              (private; outside the public web folder)
└── public_html/
    ├── Kitchenette_FrontEnd/
    │   ├── auth/
    │   ├── css/
    │   ├── images/
    │   ├── includes/
    │   ├── js/
    │   ├── pages/
    │   └── index.html
    └── Kitchenette_BackEnd/
        └── auth/
            ├── csrf_token.php
            ├── registration_config.php
            ├── session_status.php
            ├── registration.php
            ├── login.php
            ├── password_reset.php
            └── logout.php
```

The backend folder path is kept in one place: `js/api.js` uses `../../Kitchenette_BackEnd/auth/`. If the folder layout changes, update that one value only. PHP files can load the private settings file from outside `public_html`; do not move the secret keys or database password into the public folder.

The browser must access the site through an HTTP or HTTPS web server. Do not open the HTML pages with a `file://` address. Use HTTPS when deployed.

## 2. Request and response format

All endpoints in `auth/` must return JSON and set `Content-Type: application/json`. Every response must contain a Boolean `success` field.

A successful response can look like this:

```json
{
  "success": true,
  "message": "The request was completed."
}
```

A failed response can look like this:

```json
{
  "success": false,
  "message": "Please check the information and try again.",
  "errors": {
    "email": "Enter a valid email address."
  }
}
```

Use safe, user-friendly error messages. Do not return SQL errors, stack traces, passwords, OTP values, secret keys, or other private details. Use suitable HTTP status codes, but still return the JSON response body.

For every POST request, the front end automatically adds `csrfToken` to the JSON body. The backend must check it before making a change. A missing or wrong token must be rejected.

## 3. PHP files and exact actions

### `csrf_token.php` (GET)

- Start or continue the PHP session.
- Create a cryptographically random CSRF token if the session does not have one.
- Return the token in JSON. Example:

```json
{
  "success": true,
  "csrfToken": "SERVER_GENERATED_RANDOM_TOKEN"
}
```

- The token is not a password or OTP. Keep it in the PHP session and compare submitted tokens safely (for example, with `hash_equals`).
- The front end requests a token before every POST and sends it as `csrfToken`.

### `registration_config.php` (GET)

- Return only the public Google reCAPTCHA site key. Example:

```json
{
  "success": true,
  "captchaSiteKey": "YOUR_PUBLIC_RECAPTCHA_SITE_KEY"
}
```

- Never return the reCAPTCHA secret key from this endpoint.
- The front end uses this file on Registration, Login, and Forgot Password pages.

### `session_status.php` (GET)

- Check the PHP session cookie and session validity on the server.
- Return `authenticated: false` when there is no valid login. Example:

```json
{
  "success": true,
  "authenticated": false
}
```

- Return `authenticated: true` for a valid logged-in session. Include the role when available. Example:

```json
{
  "success": true,
  "authenticated": true,
  "role": "Customer"
}
```

- For a logged-in Customer, also return `name` (full name) and `email`. The profile dropdown shows them (SDD 5.1).
- The front end calls `logout.php` after 30 idle minutes in the browser. PHP must still expire idle sessions itself.
- The shared navigation uses this response to decide whether to show Login or the profile menu. It does not use browser storage to decide whether a user is logged in.
- This endpoint must work from `index.html`, the public pages, and the authentication pages.

### `registration.php` (POST)

This file handles account creation, registration OTP verification, and registration OTP resend. Check the CSRF token and verify CAPTCHA before processing `submitRegistration`.

**Action: `submitRegistration`**

Data sent:

| Field | Meaning |
|---|---|
| `action` | `submitRegistration` |
| `first_name` | Customer first name |
| `last_name` | Customer last name |
| `email` | Customer email address |
| `contact_number` | Customer mobile number |
| `password` | Password entered by the customer |
| `confirm_password` | Password confirmation |
| `agreedToTerms` | Boolean: Terms of Service and Privacy Policy accepted |
| `captchaToken` | Google reCAPTCHA response token |
| `csrfToken` | Added by `js/api.js` |

For a valid new email, create a six-digit Registration OTP and send it by email. Do not return the OTP to the browser. For an email that already exists, send the SDD's `ACCOUNT_EXISTS` notice email and do not send an OTP. **Both cases must return the same public response and flow to avoid revealing whether an email is registered.** Return an opaque, server-generated `flowToken` so the next page can submit the OTP flow. Example response for either case:

```json
{
  "success": true,
  "message": "Check Your Email for the Code.",
  "flowToken": "SERVER_GENERATED_OPAQUE_FLOW_TOKEN"
}
```

**Action: `verifyRegistrationOtp`**

Data sent: `action`, `email`, `flowToken`, `otp`, and `csrfToken`.

- Confirm that the token belongs to this registration flow and this email.
- Check the six-digit OTP, expiry, and remaining attempts.
- On success, activate the Customer account and record the registration. Return `{ "success": true }` with a short message.
- On failure, return `{ "success": false, "message": "Incorrect or expired OTP. Please try again." }` (or a similarly safe message).
- Do not create a logged-in session just because the email was verified. The SDD's flow returns the user to Login after verification.

**Action: `clickResendOtp`**

Data sent: `action`, `email`, `flowToken`, and `csrfToken`.

- Check the server-side 60-second resend cooldown and five-requests-per-hour limit.
- Send a replacement code only when the flow is valid and the limits allow it.
- Return a generic success message. Never return the OTP value.

### `login.php` (POST)

Data sent: `action: "submitLogin"`, `email`, `password`, `captchaToken`, and `csrfToken`.

- Verify CAPTCHA on the server before checking the credentials.
- Validate the email and required fields on the server.
- Check account and IP lock status before checking the password.
- Enforce three failed attempts followed by a 300-second lock. Store the attempt count and lock expiry on the server/database, not in JavaScript.
- For a wrong password, unknown email, or inactive account, use the same message: `Invalid email or password.`
- If the password is correct but the Customer email is not verified, send a Registration OTP and return `success: false`, `unverified: true`, an opaque `flowToken`, and a safe message. The front end then opens the Registration OTP page.
- On a successful Customer login, reset failed attempts, regenerate the session ID, and create a server session with a 30-minute inactivity timeout. Return a same-origin `redirectUrl`. Example:

```json
{
  "success": true,
  "redirectUrl": "../index.html"
}
```

- For an unverified Customer, an example response is:

```json
{
  "success": false,
  "unverified": true,
  "flowToken": "SERVER_GENERATED_OPAQUE_FLOW_TOKEN",
  "message": "Account not verified. A verification code was sent to your email."
}
```

- For a locked account or IP, return `success: false`, a safe `message`, and integer `lockSeconds` (remaining seconds). The browser only displays the server's result; it does not create or count lockouts.

This front end is the **Customer** login. The SDD specifies a separate login page and an additional OTP/trusted-device flow for the Owner, Event Organizer, and System Admin. The management screens are described below.

### `password_reset.php` (POST)

This file handles the Forgot Password request, password-reset OTP verification/resend, and password change. Check the CSRF token on every action. Verify CAPTCHA on `requestPasswordResetOtp`.

**Action: `requestPasswordResetOtp`**

Data sent: `action`, `email`, `captchaToken`, and `csrfToken`.

- Apply the five-requests-per-hour limit on the server.
- If the email exists, send a six-digit Password Reset OTP. If it does not exist, do not send a code.
- Return the same generic response either way so the browser cannot discover registered email addresses.
- Return an opaque `flowToken` for the next step. Example:

```json
{
  "success": true,
  "message": "If the Email Is Registered, an OTP Was Sent.",
  "flowToken": "SERVER_GENERATED_OPAQUE_FLOW_TOKEN"
}
```

**Action: `verifyResetOtp`**

Data sent: `action`, `email`, `flowToken`, `otp`, and `csrfToken`.

- Check the flow token, email, six-digit OTP, expiry, and remaining attempts.
- Return `success: true` only after a valid OTP. The flow token must be required again when the password is reset.

**Action: `clickResendOtp`**

Data sent: `action`, `email`, `flowToken`, and `csrfToken`.

- Enforce the 60-second cooldown and maximum five OTP requests per hour on the server.
- Never send the OTP value in a JSON response.

**Action: `resetPassword`**

Data sent: `action`, `email`, `flowToken`, `new_password`, `confirm_password`, and `csrfToken`.

- Require a valid, already-verified password-reset flow token bound to the same email.
- Enforce the password policy on the server and confirm that the two password fields match.
- After the user confirms the change in the front end, update the password, end all active sessions, revoke trusted devices, reset failed attempts, send the password-changed email, and record the reset in the activity log.
- Return `success: true` only after the change is accepted. Return field errors under `errors` when validation fails.

### `logout.php` (POST)

Data sent: `action: "logout"` and `csrfToken`.

- Check the CSRF token.
- Destroy the server session, expire the session cookie, and clear session data.
- Record admin logout in the activity log when the logged-in user is an administrative role.
- Return JSON such as `{ "success": true, "message": "You have been logged out." }`.
- Make logout safe to call when the session has already expired. The front end redirects only after this endpoint confirms success. If the server cannot be reached, the page shows an error and lets the user retry.

## 4. Rules the PHP backend must enforce

### SDD Section 1.1: Security

- Use HTTPS with TLS. Configure secure session cookies with `HttpOnly`, `Secure`, and `SameSite` settings.
- Regenerate the session ID after successful login.
- End Customer sessions after 30 minutes without activity. The administrative timeout is 15 minutes.
- Use bcrypt via PHP `password_hash()` with cost 12 and verify with `password_verify()`.
- The SDD limits passwords to 64 characters because bcrypt only processes the first 72 bytes. Enforce this limit on the server as well as the minimum of eight characters, one uppercase letter, one lowercase letter, one number, and one symbol.
- The front-end strength meter counts those five requirements: 1–2 satisfied is Weak, 3–4 is Medium, and all 5 is Strong. This meter is only a guide; PHP must always enforce the complete password policy itself.
- Hash OTP values before saving them. OTPs have six digits, expire after five minutes, and can be used only once.
- Allow no more than five incorrect OTP attempts. Invalidate the OTP after the fifth incorrect attempt.
- Enforce a 60-second resend wait and a maximum of five OTP requests per email per hour.
- Verify Google reCAPTCHA on the server before Login, Registration, and Forgot Password processing.
- Enforce three failed login attempts followed by a five-minute lockout. Keep account/IP counters and lock expiry on the server.
- Delete unverified accounts after 24 hours using the scheduled server task described in the SDD.
- Use CSRF tokens for every request that changes data.
- Use PDO prepared statements, validate all inputs on the server, and do not show database errors to users.
- Keep customer login errors generic. Do not reveal whether an email exists through Registration or Forgot Password.
- On password reset, end all active sessions and trusted devices, clear failed attempts, send the password-change email, and record the activity.

### SDD Section 2.2: Login Function sequence diagrams

- Use the action names and data fields documented above.
- Registration uses `first_name`, `last_name`, `email`, `contact_number`, `password`, `confirm_password`, `agreedToTerms`, and `captchaToken`.
- The duplicate-registration path sends the `ACCOUNT_EXISTS` notice email but shows the same Check Your Email screen as a new email.
- A Customer whose email is not verified cannot log in. Send the Registration OTP and continue through email verification.
- A successful Registration OTP verification activates the account and returns the user to Login.
- The Forgot Password response must not reveal whether the email is registered.
- A successful password reset ends all current sessions and returns the user to Login.
- Logout destroys the PHP session. The SDD also requires administrative logouts to be recorded.

### SRS Section 5: Business Rules

- Customer email addresses must be valid, unique, and verified using an OTP.
- Three failed login attempts lock the account for five minutes.
- Customers cannot create administrative accounts. The System Admin creates Owner and Event Organizer accounts.
- Users cannot delete their own accounts through the system.

### Registration consent wording

The SRS business rules use the phrase “Terms and Conditions,” while the SDD uses “Terms of Service and Privacy Policy.” This front end follows the SDD wording. Record the customer's acceptance time in the backend, as described by the SDD data design.

### Mobile-number format note

The current front end keeps the starter project's local check for an 11-digit number beginning with `09` (spaces are removed before checking). The SRS/SDD require a mobile number but do not define a specific format. Confirm the accepted formats with the project team before making the PHP validation stricter or broader.

## 5. Where the reCAPTCHA keys go

1. Create a reCAPTCHA key pair for the actual website domain in Google's reCAPTCHA admin console.
2. Put the **site key** in the server's public authentication configuration response. `registration_config.php` returns it as `captchaSiteKey`. The front-end JavaScript reads it from that response.
3. Put the **secret key** only in a private PHP configuration file outside the public web folder (for example, `Kitchenette_BackEnd/private/config.php`, or the hosting provider's environment settings). Do not put the secret key in this front-end ZIP, an HTML file, JavaScript, a public PHP response, or version control.
4. `registration.php`, `login.php`, and `password_reset.php` must send the CAPTCHA response token to Google's verification service using the secret key. Accept the form only when server verification succeeds.
5. Register the deployed domain with Google and test the production key on that domain. The demo/test key must not be used in production.

## 6. What is not included in this front-end task

- The PHP files listed above, database tables, email delivery, scheduled cleanup task, session storage, logging, and Google reCAPTCHA server verification still need to be built and tested.
- The Owner, Event Organizer, and System Admin login flow is separate in the SDD and is not included in this Customer login update.
- The existing `pages/terms.html` and `pages/privacy.html` are placeholder pages. The links now open those pages normally; the project team must add the approved policy text.
- Twenty-one HTML files in the supplied ZIP were empty (0 bytes), including the unfinished administrative portal and customer/role modules. They remain empty and do not yet have a rendered navigation bar. When those pages are implemented, load `js/api.js` before `js/include.js` and include the shared header so they use the same server logout action.

## 7. Quick integration checklist

- [ ] Put `Kitchenette_BackEnd` beside `Kitchenette_FrontEnd` using the folder layout above.
- [ ] Build all seven PHP endpoints and return the JSON fields documented here.
- [ ] Configure the PHP session, CSRF token, database, email sender, and reCAPTCHA secret on the server.
- [ ] Verify registration, duplicate email, wrong/expired OTP, OTP resend limits, login, unverified login, account lockout, forgot password, reset password, and logout.
- [ ] Confirm Logout works from `index.html`, all public pages, and all authentication pages after a valid PHP session is present.
- [ ] Test the 30-minute Customer idle timeout, HTTPS, session cookie flags, CSRF rejection, and server-side input validation.

## Management login (System Admin, Owner, Event Organizer)

Proposed contract used by the front end, all on `login.php` (POST):

- `submitLogin` with `portal: "management"`, `email`, `password`, `captchaToken`. Reply with `otpRequired: true` and `flowToken`, or `redirectUrl` for a trusted device, or `lockSeconds`, or a failure `message`.
- `verifyLoginOtp` with `email`, `flowToken`, `otp`, `trustDevice`. Reply with `redirectUrl`. After 5 wrong codes reply `success: false`, `restartLogin: true`.
- `clickResendOtp` with `email`, `flowToken`. Reply with a new `flowToken`.

`redirectUrl` examples: `../owner/dashboard.html`, `../event_organizer/dashboard.html`, `../system_admin/dashboard.html`.
PHP must enforce roles, sessions (15 minutes), trusted-device cookies and activity logs.

## System Admin pages

Endpoint: `Kitchenette_BackEnd/auth/admin.php`. Every request is a JSON `POST`: `{ "action": "...", ...fields, "csrfToken": "..." }`.

Success must include `"success": true`. Failure: non-2xx status or `"success": false`, with `message`. Dates are ISO 8601 with offset (`2027-01-02T14:00:00+08:00`). Roles: `System Admin`, `Owner`, `Event Organizer`, `Customer`.

| Action | Request fields | Reply besides `success` |
|---|---|---|
| `getAccounts` | none | `accounts: [{user_id, first_name, last_name, email, contact_number, role_name, last_login_at, created_at}]` |
| `sendOtpEmail` | `email`, `purpose: "ACCOUNT_CREATION"` | `flowToken`, or `errors: {email}` |
| `submitOtp` | `email`, `otp`, `flowToken` | or `errors: {otp}` (wrong or expired) |
| `saveAccount` | `account: {role_name, first_name, last_name, email, contact_number, password}`, `flowToken` | |
| `confirmEditAccount` | `user_id`, `changes: {first_name, last_name, contact_number}` | |
| `confirmAccountDeletion` | `user_id` | |
| `getLogs` | none | `activity: [{log_id, user_id, first_name, last_name, role_name, activity, logged_at}]`, `errors: [{error_id, error_type, error_message, logged_at}]` |
| `getTechContactMessages` | none | `messages: [{message_id, sender_name, sender_email, subject, message, sent_at, status, reply_message, replied_by, replied_at}]`; `status` is `Awaiting Reply` or `Replied` |
| `confirmSendReply` | `message_id`, `reply_message` | on email failure: `success: false, emailFailed: true` |
| `viewProfile` | none | `profile: {first_name, last_name, email, contact_number}` |
| `confirmSaveChanges` | `changes: {first_name, last_name, contact_number}` | |
| `confirmPasswordChange` | `current_password`, `new_password`, `confirm_password` | or `errors: {current_password}` / `{new_password}` |
| `getNotifications` | none | `notifications: [{id, title, description, created_at, page, read, alert}]`; `page` like `messages.html?id=5` |
| `markNotificationRead` | `id` (`null` = mark all) | |

Field names follow the SDD data dictionary. `contact_number` is 11 digits starting with `09`. Return lists newest first. The 3-year deletion rule uses `last_login_at`, or `created_at` if the customer never logged in.

Login replies must include `success: true`; without it the browser does not sign the user in.

Also required: `csrf_token.php` returns `{csrfToken}`; `session_status.php` returns `{authenticated, role}`; `logout.php` ends the session.

PHP must enforce: System Admin session on every action, CSRF, all validation and password rules, hashing, OTP expiry and attempt limits (tie `flowToken` to the verified email before `saveAccount`), deletion rules, removing only personal data for customers, sending email, ending sessions after a password change, and activity logs. Log search, filters and CSV export run in the browser on the returned rows.

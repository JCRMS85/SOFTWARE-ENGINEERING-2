# Code guide (for the defense)

Every form follows the same path: **event → check input → send to PHP → show the reply**.

| Screen | Page | Script | Main function |
|---|---|---|---|
| Registration | `auth/registration.html` | `registration.js` | `submitRegistration` |
| Verify email | `auth/check-email.html` | `check-email.js`, `code-boxes.js` | `clickResendOtp` |
| Customer login | `auth/customer-login.html` | `customer-login.js` | `submitLogin` |
| Admin, Owner, Organizer login | `auth/management-login.html` | `management-login.js` | `submitLogin`, `redirectToDashboard` |
| Login OTP | `auth/login-otp.html` | `login-otp.js`, `code-boxes.js` | `codePage` |
| Password reset | `forgot-password`, `reset-code`, `new-password` | same names | `requestPasswordResetOtp`, `resetPassword` |
| System Admin | `system_admin/*.html` | `admin-<page>.js` | all requests go through `adminApi` |

Shared: `api.js` (requests), `form-helpers.js` (errors and password rules), `captcha.js`, `lockout.js`, `include.js` (header, logout, idle timer), `management-session.js` (role check on dashboards).

Styles: `management.css` for the three management roles; `form.css` and `login.css` for the login and registration forms; `style.css` holds the colors.

JavaScript checks only help the user. PHP must repeat every check.

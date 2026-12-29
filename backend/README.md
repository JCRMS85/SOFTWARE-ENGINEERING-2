# Customer registration backend

The registration endpoints require PHP 8.1 or later with PDO MySQL and cURL enabled, a MySQL-compatible database, outbound HTTPS access to Google reCAPTCHA, and a working PHP `mail()` transport.

1. Import `database/schema.sql` into the registration database.
2. Configure these environment variables for the PHP runtime:
   - `DB_DSN` (for example, `mysql:host=127.0.0.1;dbname=kitchenette;charset=utf8mb4`)
   - `DB_USERNAME` and `DB_PASSWORD`
   - `APP_HOSTNAME` (the exact hostname configured for the reCAPTCHA v2 checkbox; use `localhost` for local development)
   - `GOOGLE_RECAPTCHA_SITE_KEY` and `GOOGLE_RECAPTCHA_SECRET_KEY`
   - `MAIL_FROM` (a verified sender address)
3. Register a reCAPTCHA v2 "I'm not a robot" checkbox in the Google reCAPTCHA Admin Console and add every hostname you use (including `localhost` for XAMPP development). Serve the repository from a PHP-enabled web server so the frontend can reach `/backend/auth/registration.php` and `/backend/auth/registration_config.php`. Configure the two reCAPTCHA keys and other secrets in the PHP server environment; never put the secret key in browser code.
   For local XAMPP, you can add these Apache directives to `apache/conf/httpd.conf`, replacing the placeholders with your Google keys, then restart Apache:

   ```apache
   SetEnv APP_HOSTNAME "localhost"
   SetEnv GOOGLE_RECAPTCHA_SITE_KEY "your-site-key"
   SetEnv GOOGLE_RECAPTCHA_SECRET_KEY "your-secret-key"
   ```

   Keep this file local and do not commit real keys.
4. Schedule `php backend/auth/purge_unverified_registrations.php` to run hourly. It removes unverified registrations after 24 hours.

The API creates an inactive customer account, stores only a hashed OTP and a hashed random flow token, and activates the account only after successful email verification. PHP mail transport errors are logged privately and registration fails rather than claiming that an email was sent.

Run the focused registration input checks with:

```sh
php backend/tests/registration_validation_test.php
```

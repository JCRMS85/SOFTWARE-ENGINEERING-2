# Customer registration backend

The registration endpoints require PHP 8.1 or later with PDO MySQL and cURL enabled, a MySQL-compatible database, outbound HTTPS access to Cloudflare Turnstile, and a working PHP `mail()` transport.

1. Import `database/schema.sql` into the registration database.
2. Configure these environment variables for the PHP runtime:
   - `DB_DSN` (for example, `mysql:host=127.0.0.1;dbname=kitchenette;charset=utf8mb4`)
   - `DB_USERNAME` and `DB_PASSWORD`
   - `APP_HOSTNAME` (the exact public hostname configured for the Turnstile widget)
   - `TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY`
   - `MAIL_FROM` (a verified sender address)
3. Serve the repository from a PHP-enabled web server so the frontend can reach `/backend/auth/registration.php` and `/backend/auth/registration_config.php`. Keep the database credentials and Turnstile secret in the server environment, never in browser code.
4. Schedule `php backend/auth/purge_unverified_registrations.php` to run hourly. It removes unverified registrations after 24 hours.

The API creates an inactive customer account, stores only a hashed OTP and a hashed random flow token, and activates the account only after successful email verification. PHP mail transport errors are logged privately and registration fails rather than claiming that an email was sent.

Run the focused registration input checks with:

```sh
php backend/tests/registration_validation_test.php
```

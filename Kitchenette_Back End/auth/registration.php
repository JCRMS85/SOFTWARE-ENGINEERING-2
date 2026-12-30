//NEED POLISHING SINCE D PA ALIGN SA PAPER
<?php

declare(strict_types=1);

require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/registration_service.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

function respond(int $status, array $body): never
{
    http_response_code($status);
    echo json_encode($body, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
    exit;
}

function requestIsSameOrigin(): bool
{
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    if ($origin === '') {
        return true;
    }

    $originHost = parse_url($origin, PHP_URL_HOST);
    $originPort = parse_url($origin, PHP_URL_PORT);
    $requestHost = strtolower((string) ($_SERVER['HTTP_HOST'] ?? ''));
    $originHostWithPort = strtolower((string) $originHost)
        . ($originPort ? ':' . $originPort : '');

    return $originHostWithPort === $requestHost;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    respond(405, ['message' => 'Method not allowed.']);
}
if (!requestIsSameOrigin()) {
    respond(403, ['message' => 'Request origin is not allowed.']);
}
if (strtolower(trim(explode(';', $_SERVER['CONTENT_TYPE'] ?? '')[0])) !== 'application/json') {
    respond(415, ['message' => 'Expected a JSON request.']);
}

$payload = json_decode(file_get_contents('php://input'), true);
if (!is_array($payload)) {
    respond(400, ['message' => 'Invalid request.']);
}

$action = (string) ($payload['action'] ?? '');
try {
    if ($action === 'submitRegistration') {
        [$fields, $errors] = validateRegistrationInput($payload);
        if (!empty($errors)) {
            respond(422, ['errors' => $errors, 'message' => 'Please correct the highlighted fields.']);
        }

        $captchaToken = trim(registrationString($payload, 'captchaToken'));
        if ($captchaToken === '' || !verifyCaptcha($captchaToken)) {
            respond(422, [
                'errors' => ['captcha' => 'CAPTCHA verification failed. Please try again.'],
                'message' => 'Please complete the CAPTCHA and try again.',
            ]);
        }

        $pdo = databaseConnection();
        $query = $pdo->prepare(
            'SELECT id, first_name, email, email_verified_at
             FROM customers WHERE email = :email LIMIT 1'
        );
        $query->execute(['email' => $fields['email']]);
        $existing = $query->fetch();
        $flowToken = bin2hex(random_bytes(32));

        if ($existing && $existing['email_verified_at'] !== null) {
            if (!sendExistingAccountNotice($existing['email'], $existing['first_name'])) {
                throw new RuntimeException('Account notice email could not be accepted for delivery.');
            }
            respond(200, [
                'flowToken' => $flowToken,
                'message' => 'If this address can be used to continue, a verification email has been sent.',
            ]);
        }

        $otp = str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);
        $pdo->beginTransaction();
        if ($existing) {
            $query = $pdo->prepare(
                'SELECT customer_id FROM registration_otps WHERE customer_id = :customer_id FOR UPDATE'
            );
            $query->execute(['customer_id' => $existing['id']]);
            $otpRecord = $query->fetch();
            if (!$otpRecord) {
                throw new DomainException('Pending registration is unavailable. Please register again.');
            }
            resendOtpEmail($pdo, $existing, $flowToken);
            $customerId = (int) $existing['id'];
        } else {
            $query = $pdo->prepare(
                'INSERT INTO customers
                 (first_name, last_name, email, contact_number, password_hash, terms_accepted_at, created_at, updated_at)
                 VALUES (:first_name, :last_name, :email, :contact_number, :password_hash,
                         UTC_TIMESTAMP(), UTC_TIMESTAMP(), UTC_TIMESTAMP())'
            );
            $query->execute([
                'first_name' => $fields['first_name'],
                'last_name' => $fields['last_name'],
                'email' => $fields['email'],
                'contact_number' => $fields['contact_number'],
                'password_hash' => password_hash($fields['password'], PASSWORD_BCRYPT),
            ]);
            $customerId = (int) $pdo->lastInsertId();

            $query = $pdo->prepare(
                'INSERT INTO registration_otps
                 (customer_id, flow_token_hash, otp_hash, expires_at, attempts, last_sent_at)
                 VALUES (:customer_id, :flow_token_hash, :otp_hash,
                         UTC_TIMESTAMP() + INTERVAL 5 MINUTE, 0, UTC_TIMESTAMP())'
            );
            $query->execute([
                'customer_id' => $customerId,
                'flow_token_hash' => hash('sha256', $flowToken),
                'otp_hash' => password_hash($otp, PASSWORD_BCRYPT),
            ]);
            $query = $pdo->prepare(
                'INSERT INTO registration_otp_events (customer_id, sent_at)
                 VALUES (:customer_id, UTC_TIMESTAMP())'
            );
            $query->execute(['customer_id' => $customerId]);
            if (!sendOtpEmail($fields['email'], $fields['first_name'], $otp)) {
                throw new RuntimeException('OTP email could not be accepted for delivery.');
            }
        }
        $pdo->commit();

        respond(200, [
            'flowToken' => $flowToken,
            'message' => 'If this address can be used to continue, a verification email has been sent.',
        ]);
    }

    if ($action === 'verifyRegistrationOtp') {
        $flowToken = registrationString($payload, 'flowToken');
        $otp = trim(registrationString($payload, 'otp'));
        if (!preg_match('/^[a-f0-9]{64}$/', $flowToken) || !preg_match('/^\d{6}$/', $otp)) {
            respond(422, ['message' => 'Enter the six-digit verification code.']);
        }

        $pdo = databaseConnection();
        $pdo->beginTransaction();
        $query = $pdo->prepare(
            'SELECT c.id, o.otp_hash, o.attempts,
                    o.expires_at <= UTC_TIMESTAMP() AS is_expired
             FROM registration_otps o
             JOIN customers c ON c.id = o.customer_id
             WHERE o.flow_token_hash = :flow_token_hash AND c.email_verified_at IS NULL
             LIMIT 1 FOR UPDATE'
        );
        $query->execute(['flow_token_hash' => hash('sha256', $flowToken)]);
        $registration = $query->fetch();
        if (!$registration) {
            $pdo->rollBack();
            respond(422, ['message' => 'The code is invalid or expired. Request a new code and try again.']);
        }

        if ((int) $registration['attempts'] >= 5 || (int) $registration['is_expired'] === 1) {
            invalidateOtp($pdo, (int) $registration['id']);
            $pdo->commit();
            respond(422, ['message' => 'The code is invalid or expired. Request a new code and try again.']);
        }

        if (!password_verify($otp, $registration['otp_hash'])) {
            $attempts = addOtpAttempt($pdo, (int) $registration['id']);
            if ($attempts >= 5) {
                invalidateOtp($pdo, (int) $registration['id']);
            }
            $pdo->commit();
            respond(422, [
                'message' => $attempts >= 5
                    ? 'Too many incorrect attempts. Request a new code to continue.'
                    : 'The code is incorrect. Check it and try again.',
            ]);
        }

        activateAccount($pdo, (int) $registration['id']);
        recordRegistration($pdo, (int) $registration['id']);
        invalidateOtp($pdo, (int) $registration['id']);
        $pdo->commit();
        respond(200, ['message' => 'Your email has been verified. Your account is ready.']);
    }

    if ($action === 'clickResendOtp') {
        $flowToken = registrationString($payload, 'flowToken');
        if (!preg_match('/^[a-f0-9]{64}$/', $flowToken)) {
            respond(422, ['message' => 'Your verification session has expired. Start registration again.']);
        }

        $pdo = databaseConnection();
        $pdo->beginTransaction();
        $query = $pdo->prepare(
            'SELECT c.id, c.first_name, c.email
             FROM registration_otps o
             JOIN customers c ON c.id = o.customer_id
             WHERE o.flow_token_hash = :flow_token_hash AND c.email_verified_at IS NULL
             LIMIT 1 FOR UPDATE'
        );
        $query->execute(['flow_token_hash' => hash('sha256', $flowToken)]);
        $registration = $query->fetch();
        if (!$registration) {
            $pdo->rollBack();
            respond(422, ['message' => 'Your verification session has expired. Start registration again.']);
        }

        $newFlowToken = bin2hex(random_bytes(32));
        resendOtpEmail($pdo, $registration, $newFlowToken);
        $pdo->commit();
        respond(200, [
            'flowToken' => $newFlowToken,
            'message' => 'A new verification code has been sent.',
        ]);
    }

    respond(400, ['message' => 'Unknown registration action.']);
} catch (DomainException $exception) {
    if (isset($pdo) && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    respond(429, ['message' => $exception->getMessage()]);
} catch (Throwable $exception) {
    if (isset($pdo) && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('Registration request failed: ' . $exception->getMessage());
    respond(500, ['message' => 'Registration is temporarily unavailable. Please try again later.']);
}

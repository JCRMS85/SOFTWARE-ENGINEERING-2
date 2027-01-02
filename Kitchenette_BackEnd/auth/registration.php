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

// The session links the browser to its pending registration.
session_start([
    'cookie_httponly' => true,
    'cookie_samesite' => 'Strict',
    'cookie_secure' => !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off',
    'use_strict_mode' => true,
]);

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
            'SELECT user_id, first_name, email, is_verified FROM users WHERE email = :email LIMIT 1'
        );
        $query->execute(['email' => $fields['email']]);
        $existing = $query->fetch();
        // The same reply is sent whether or not the email is already registered.
        $message = 'If this address can be used to continue, a verification email has been sent.';

        if ($existing && (int) $existing['is_verified'] === 1) {
            if (!sendExistingAccountNotice($existing['email'], $existing['first_name'])) {
                throw new RuntimeException('Account notice email could not be accepted for delivery.');
            }
            respond(200, ['flowToken' => startRegistrationFlow(0), 'message' => $message]);
        }

        $pdo->beginTransaction();
        if ($existing) {
            $userId = (int) $existing['user_id'];
            createAndSendOtp($pdo, $userId, $existing['email'], $existing['first_name']);
        } else {
            $query = $pdo->prepare(
                "INSERT INTO users
                 (role_id, first_name, last_name, email, password, contact_number,
                  is_verified, failed_attempts, terms_accepted_at, created_at, updated_at)
                 SELECT role_id, :first_name, :last_name, :email, :password, :contact_number,
                        0, 0, UTC_TIMESTAMP(), UTC_TIMESTAMP(), UTC_TIMESTAMP()
                 FROM roles WHERE role_name = 'Customer'"
            );
            $query->execute([
                'first_name' => $fields['first_name'],
                'last_name' => $fields['last_name'],
                'email' => $fields['email'],
                'password' => password_hash($fields['password'], PASSWORD_BCRYPT),
                'contact_number' => $fields['contact_number'],
            ]);
            if ($query->rowCount() !== 1) {
                throw new RuntimeException('The Customer role is missing from the roles table.');
            }
            $userId = (int) $pdo->lastInsertId();
            createAndSendOtp($pdo, $userId, $fields['email'], $fields['first_name']);
        }
        $pdo->commit();

        respond(200, ['flowToken' => startRegistrationFlow($userId), 'message' => $message]);
    }

    if ($action === 'verifyRegistrationOtp') {
        $flowToken = registrationString($payload, 'flowToken');
        $otp = trim(registrationString($payload, 'otp'));
        if (!preg_match('/^[a-f0-9]{64}$/', $flowToken) || !preg_match('/^\d{6}$/', $otp)) {
            respond(422, ['message' => 'Enter the six-digit verification code.']);
        }

        $invalid = 'The code is invalid or expired. Request a new code and try again.';
        $userId = registrationFlowUser($flowToken);
        if (!$userId) {
            respond(422, ['message' => $invalid]);
        }

        $pdo = databaseConnection();
        $pdo->beginTransaction();
        // Only the newest code can be used.
        $query = $pdo->prepare(
            "SELECT otp_id, code_hash, attempts, used_at, expires_at <= UTC_TIMESTAMP() AS is_expired
             FROM otp_tokens
             WHERE user_id = :user_id AND purpose = 'Registration'
             ORDER BY otp_id DESC LIMIT 1 FOR UPDATE"
        );
        $query->execute(['user_id' => $userId]);
        $code = $query->fetch();

        if (!$code || $code['used_at'] !== null || (int) $code['attempts'] >= 5 || (int) $code['is_expired'] === 1) {
            $pdo->rollBack();
            respond(422, ['message' => $invalid]);
        }

        if (!password_verify($otp, $code['code_hash'])) {
            $attempts = addOtpAttempt($pdo, (int) $code['otp_id']);
            if ($attempts >= 5) {
                invalidateOtp($pdo, (int) $code['otp_id']);
            }
            $pdo->commit();
            respond(422, [
                'message' => $attempts >= 5
                    ? 'Too many incorrect attempts. Request a new code to continue.'
                    : 'The code is incorrect. Check it and try again.',
            ]);
        }

        activateAccount($pdo, $userId);
        $query = $pdo->prepare('UPDATE otp_tokens SET used_at = UTC_TIMESTAMP() WHERE otp_id = :otp_id');
        $query->execute(['otp_id' => $code['otp_id']]);
        $pdo->commit();
        unset($_SESSION['registration']);
        respond(200, ['message' => 'Your email has been verified. Your account is ready.']);
    }

    if ($action === 'clickResendOtp') {
        $expired = 'Your verification session has expired. Start registration again.';
        $userId = registrationFlowUser(registrationString($payload, 'flowToken'));
        if ($userId === null) {
            respond(422, ['message' => $expired]);
        }

        if ($userId > 0) {
            $pdo = databaseConnection();
            $pdo->beginTransaction();
            $query = $pdo->prepare(
                'SELECT first_name, email FROM users WHERE user_id = :user_id AND is_verified = 0 FOR UPDATE'
            );
            $query->execute(['user_id' => $userId]);
            $user = $query->fetch();
            if (!$user) {
                $pdo->rollBack();
                respond(422, ['message' => $expired]);
            }
            createAndSendOtp($pdo, $userId, $user['email'], $user['first_name']);
            $pdo->commit();
        }

        respond(200, [
            'flowToken' => startRegistrationFlow($userId),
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

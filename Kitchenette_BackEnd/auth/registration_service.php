<?php
declare(strict_types=1);

function registrationString(array $input, string $key): string
{
    $value = $input[$key] ?? '';

    return is_string($value) || is_numeric($value) ? (string) $value : '';
}

function validateRegistrationInput(array $input): array
{
    $fields = [
        'first_name' => trim(registrationString($input, 'first_name')),
        'last_name' => trim(registrationString($input, 'last_name')),
        'email' => strtolower(trim(registrationString($input, 'email'))),
        'contact_number' => preg_replace('/\s+/', '', trim(registrationString($input, 'contact_number'))),
        'password' => registrationString($input, 'password'),
        'confirm_password' => registrationString($input, 'confirm_password'),
    ];
    $errors = [];

    foreach (['first_name' => 'First name', 'last_name' => 'Last name'] as $field => $label) {
        $length = preg_match_all('/./us', $fields[$field]);
        if ($fields[$field] === '') {
            $errors[$field] = "$label is required.";
        } elseif ($length === false || $length > 80) {
            $errors[$field] = "$label must be 80 characters or fewer.";
        } elseif (preg_match('/[\p{C}]/u', $fields[$field])) {
            $errors[$field] = "$label contains invalid characters.";
        }
    }

    if ($fields['email'] === '') {
        $errors['email'] = 'Email address is required.';
    } elseif (strlen($fields['email']) > 254 || !filter_var($fields['email'], FILTER_VALIDATE_EMAIL)) {
        $errors['email'] = 'Enter a valid email address.';
    }

    if ($fields['contact_number'] === '') {
        $errors['contact_number'] = 'Mobile number is required.';
    } elseif (!preg_match('/^09\d{9}$/', $fields['contact_number'])) {
        $errors['contact_number'] = 'Use 11 digits starting with 09.';
    }

    if ($fields['password'] === '') {
        $errors['password'] = 'Password is required.';
    } elseif (preg_match_all('/./us', $fields['password']) > 64 || strlen($fields['password']) > 72) {
        $errors['password'] = 'Password must be 64 characters or fewer.';
    } else {
        $passwordLength = preg_match_all('/./us', $fields['password']);
        $passwordRules = [
            'length' => $passwordLength >= 8,
            'upper' => preg_match('/[A-Z]/', $fields['password']) === 1,
            'lower' => preg_match('/[a-z]/', $fields['password']) === 1,
            'digit' => preg_match('/\d/', $fields['password']) === 1,
            'special' => preg_match('/[^A-Za-z0-9\s]/', $fields['password']) === 1,
        ];
        if (in_array(false, $passwordRules, true)) {
            $errors['password'] = 'Password must be 8-64 characters and include uppercase, lowercase, a number, and a symbol.';
        }
    }

    if ($fields['confirm_password'] === '') {
        $errors['confirm_password'] = 'Please confirm your password.';
    } elseif ($fields['confirm_password'] !== $fields['password']) {
        $errors['confirm_password'] = 'Passwords do not match.';
    }

    if (!filter_var($input['agreedToTerms'] ?? false, FILTER_VALIDATE_BOOLEAN)) {
        $errors['agreedToTerms'] = 'Please accept the Terms of Service and Privacy Policy.';
    }

    return [$fields, $errors];
}

function verifyCaptcha(string $token): bool
{
    $secret = getenv('RECAPTCHA_SECRET_KEY');
    $expectedHostname = strtolower((string) getenv('APP_HOSTNAME'));
    if (!$secret || !$expectedHostname) {
        throw new RuntimeException('CAPTCHA configuration is incomplete.');
    }

    $request = curl_init('https://www.google.com/recaptcha/api/siteverify');
    curl_setopt_array($request, [
        CURLOPT_POST => true,
        CURLOPT_POSTFIELDS => http_build_query([
            'secret' => $secret,
            'response' => $token,
        ]),
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CONNECTTIMEOUT => 5,
        CURLOPT_TIMEOUT => 10,
        CURLOPT_SSL_VERIFYPEER => true,
    ]);
    $response = curl_exec($request);
    $status = (int) curl_getinfo($request, CURLINFO_RESPONSE_CODE);
    $error = curl_error($request);
    curl_close($request);

    if ($response === false || $status !== 200) {
        error_log('reCAPTCHA verification request failed: ' . $error);
        throw new RuntimeException('CAPTCHA verification is unavailable.');
    }

    $result = json_decode($response, true);
    if (!is_array($result)) {
        throw new RuntimeException('CAPTCHA verification returned an invalid response.');
    }

    return ($result['success'] ?? false) === true
        && strtolower((string) ($result['hostname'] ?? '')) === $expectedHostname;
}

function sendEmail(string $to, string $subject, string $body): bool
{
    $from = getenv('MAIL_FROM');
    if (!$from || !filter_var($from, FILTER_VALIDATE_EMAIL)) {
        throw new RuntimeException('Email sender configuration is incomplete.');
    }

    $headers = [
        'From' => $from,
        'Reply-To' => $from,
        'MIME-Version' => '1.0',
        'Content-Type' => 'text/plain; charset=UTF-8',
    ];
    $headerLines = [];
    foreach ($headers as $name => $value) {
        $headerLines[] = "$name: $value";
    }

    return mail($to, $subject, $body, implode("\r\n", $headerLines));
}

function sendOtpEmail(string $email, string $firstName, string $otp): bool
{
    return sendEmail(
        $email,
        "Your Kuya Jay's Kitchenette verification code",
        "Hello $firstName,\n\nYour email verification code is: $otp\n\n"
            . "This code expires in 5 minutes and can only be used once. "
            . "If you did not request this account, you can ignore this email.\n"
    );
}

function sendExistingAccountNotice(string $email, string $firstName): bool
{
    return sendEmail(
        $email,
        "Kuya Jay's Kitchenette account notice",
        "Hello $firstName,\n\nAn attempt was made to register this email address. "
            . "If you already have an account, you can sign in or reset your password. "
            . "If you did not make this request, no action is needed.\n"
    );
}

// 60-second cooldown and at most 5 registration codes per hour.
function checkResendLimit(PDO $pdo, int $userId): bool
{
    $query = $pdo->prepare(
        "SELECT COUNT(*) AS total,
                COALESCE(MAX(created_at) > UTC_TIMESTAMP() - INTERVAL 60 SECOND, 0) AS too_soon
         FROM otp_tokens
         WHERE user_id = :user_id AND purpose = 'Registration'
           AND created_at > UTC_TIMESTAMP() - INTERVAL 1 HOUR"
    );
    $query->execute(['user_id' => $userId]);
    $row = $query->fetch();

    return (int) $row['too_soon'] === 0 && (int) $row['total'] < 5;
}

// Make a code unusable. The row is kept so the hourly limit can count it.
function invalidateOtp(PDO $pdo, int $otpId): void
{
    $query = $pdo->prepare('UPDATE otp_tokens SET expires_at = UTC_TIMESTAMP() WHERE otp_id = :otp_id');
    $query->execute(['otp_id' => $otpId]);
}

function addOtpAttempt(PDO $pdo, int $otpId): int
{
    $query = $pdo->prepare('UPDATE otp_tokens SET attempts = attempts + 1 WHERE otp_id = :otp_id');
    $query->execute(['otp_id' => $otpId]);

    $query = $pdo->prepare('SELECT attempts FROM otp_tokens WHERE otp_id = :otp_id');
    $query->execute(['otp_id' => $otpId]);

    return (int) $query->fetchColumn();
}

// Replace any earlier code with a new one and email it.
function createAndSendOtp(PDO $pdo, int $userId, string $email, string $firstName): void
{
    if (!checkResendLimit($pdo, $userId)) {
        throw new DomainException('Please wait before requesting another code.');
    }

    $query = $pdo->prepare(
        "UPDATE otp_tokens SET expires_at = UTC_TIMESTAMP()
         WHERE user_id = :user_id AND purpose = 'Registration' AND used_at IS NULL"
    );
    $query->execute(['user_id' => $userId]);

    $otp = str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);
    $query = $pdo->prepare(
        "INSERT INTO otp_tokens (user_id, purpose, attempts, code_hash, expires_at, created_at)
         VALUES (:user_id, 'Registration', 0, :code_hash,
                 UTC_TIMESTAMP() + INTERVAL 5 MINUTE, UTC_TIMESTAMP())"
    );
    $query->execute(['user_id' => $userId, 'code_hash' => password_hash($otp, PASSWORD_BCRYPT)]);

    if (!sendOtpEmail($email, $firstName, $otp)) {
        throw new RuntimeException('OTP email could not be accepted for delivery.');
    }
}

function activateAccount(PDO $pdo, int $userId): void
{
    $query = $pdo->prepare(
        'UPDATE users SET is_verified = 1, updated_at = UTC_TIMESTAMP()
         WHERE user_id = :user_id AND is_verified = 0'
    );
    $query->execute(['user_id' => $userId]);
    if ($query->rowCount() !== 1) {
        throw new DomainException('Registration is no longer pending.');
    }
}

// The otp_tokens table has no flow token column, so the PHP session remembers
// which account the browser is verifying. user_id 0 means "nothing to verify".
function startRegistrationFlow(int $userId): string
{
    $flowToken = bin2hex(random_bytes(32));
    $_SESSION['registration'] = ['token' => hash('sha256', $flowToken), 'user_id' => $userId];

    return $flowToken;
}

// Returns the user_id of the flow, or null when the token does not match.
function registrationFlowUser(string $flowToken): ?int
{
    $flow = $_SESSION['registration'] ?? null;
    if (!$flow || !hash_equals($flow['token'], hash('sha256', $flowToken))) {
        return null;
    }

    return (int) $flow['user_id'];
}

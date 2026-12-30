//NEED POLISHING SINCE D PA ALIGN SA PAPER

<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

$siteKey = getenv('RECAPTCHA_SITE_KEY');
if (!$siteKey) {
    http_response_code(503);
    echo json_encode(['message' => 'Registration is temporarily unavailable.']);
    exit;
}

echo json_encode(['captchaSiteKey' => $siteKey], JSON_THROW_ON_ERROR);

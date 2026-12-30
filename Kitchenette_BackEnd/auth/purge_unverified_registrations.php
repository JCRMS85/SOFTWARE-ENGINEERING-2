//NEED POLISHING SINCE D PA ALIGN SA PAPER
<?php

declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

require_once __DIR__ . '/../config/database.php';

try {
    $pdo = databaseConnection();
    $query = $pdo->prepare(
        'DELETE FROM customers
         WHERE email_verified_at IS NULL
           AND created_at < UTC_TIMESTAMP() - INTERVAL 24 HOUR'
    );
    $query->execute();
    $purgedCustomers = $query->rowCount();
    $pdo->exec(
        'DELETE FROM registration_otp_events
         WHERE sent_at < UTC_TIMESTAMP() - INTERVAL 1 DAY'
    );
    fwrite(STDOUT, sprintf("Purged %d unverified registration(s).\n", $purgedCustomers));
} catch (Throwable $exception) {
    error_log('Unverified registration cleanup failed: ' . $exception->getMessage());
    fwrite(STDERR, "Unverified registration cleanup failed.\n");
    exit(1);
}

<?php

declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

require_once __DIR__ . '/../config/database.php';

try {
    $pdo = databaseConnection();
    // Unverified customer accounts older than 24 hours, with their codes.
    $old = "SELECT u.user_id FROM users u JOIN roles r ON r.role_id = u.role_id
            WHERE r.role_name = 'Customer' AND u.is_verified = 0 AND u.deleted_at IS NULL
              AND u.created_at < UTC_TIMESTAMP() - INTERVAL 24 HOUR";
    $ids = $pdo->query($old)->fetchAll(PDO::FETCH_COLUMN);
    $deleteCodes = $pdo->prepare('DELETE FROM otp_tokens WHERE user_id = :user_id');
    $deleteUser = $pdo->prepare('DELETE FROM users WHERE user_id = :user_id AND is_verified = 0');
    foreach ($ids as $id) {
        $deleteCodes->execute(['user_id' => $id]);
        $deleteUser->execute(['user_id' => $id]);
    }
    $purgedCustomers = count($ids);
    fwrite(STDOUT, sprintf("Purged %d unverified registration(s).\n", $purgedCustomers));
} catch (Throwable $exception) {
    error_log('Unverified registration cleanup failed: ' . $exception->getMessage());
    fwrite(STDERR, "Unverified registration cleanup failed.\n");
    exit(1);
}

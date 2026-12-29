<?php

declare(strict_types=1);

require_once __DIR__ . '/../auth/registration_service.php';

function assertSameValue(mixed $expected, mixed $actual, string $message): void
{
    if ($expected !== $actual) {
        fwrite(STDERR, "$message\n");
        exit(1);
    }
}

$validInput = [
    'first_name' => 'Jamie',
    'last_name' => 'Santos',
    'email' => 'jamie@example.com',
    'contact_number' => '09171234567',
    'password' => 'Kitchenette9!',
    'confirm_password' => 'Kitchenette9!',
    'agreedToTerms' => true,
];
[, $errors] = validateRegistrationInput($validInput);
assertSameValue([], $errors, 'A complete registration should be valid.');

$invalidInput = [
    'first_name' => '',
    'last_name' => '',
    'email' => 'not-an-email',
    'contact_number' => '123',
    'password' => 'weak',
    'confirm_password' => 'different',
    'agreedToTerms' => false,
];
[, $errors] = validateRegistrationInput($invalidInput);
assertSameValue(
    [
        'first_name' => 'First name is required.',
        'last_name' => 'Last name is required.',
        'email' => 'Enter a valid email address.',
        'contact_number' => 'Use 11 digits starting with 09.',
        'password' => 'Password must be 8-64 characters and include uppercase, lowercase, a number, and a symbol.',
        'confirm_password' => 'Passwords do not match.',
        'agreedToTerms' => 'Please accept the Terms of Service and Privacy Policy.',
    ],
    $errors,
    'All independent registration errors should be returned together.'
);

$validInput['password'] = str_repeat('A', 65);
$validInput['confirm_password'] = $validInput['password'];
[, $errors] = validateRegistrationInput($validInput);
assertSameValue(
    'Password must be 64 characters or fewer.',
    $errors['password'] ?? null,
    'Passwords longer than the bcrypt-safe limit must be rejected.'
);

fwrite(STDOUT, "Registration validation checks passed.\n");

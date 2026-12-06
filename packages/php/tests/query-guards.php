<?php

declare(strict_types=1);

require dirname(__DIR__) . '/../../vendor/autoload.php';

use Dryanfth\BedrockServerInfo\BedrockServerInfo;

$assert = static function (bool $condition, string $message): void {
    if (!$condition) {
        fwrite(STDERR, 'FAIL: ' . $message . PHP_EOL);
        exit(1);
    }
};

try {
    BedrockServerInfo::query('', 19132);
    $assert(false, 'empty host must be rejected');
} catch (Throwable $error) {
    $assert($error->errorCode === 'invalid_host', 'empty host error code');
}

try {
    BedrockServerInfo::query('example.com', 0);
    $assert(false, 'zero port must be rejected');
} catch (Throwable $error) {
    $assert($error->errorCode === 'invalid_port', 'zero port error code');
}

try {
    BedrockServerInfo::query('example.com', 19132, 0.0);
    $assert(false, 'zero timeout must be rejected');
} catch (Throwable $error) {
    $assert($error->errorCode === 'invalid_timeout', 'zero timeout error code');
}

try {
    BedrockServerInfo::query('example.com', 19132, 4.0, 'quic');
    $assert(false, 'unknown transport must be rejected');
} catch (Throwable $error) {
    $assert($error->errorCode === 'unsupported_transport', 'unknown transport error code');
}

try {
    BedrockServerInfo::query('https://user:pass@example.com', 443, 1.0, 'nethernet');
    $assert(false, 'credentialed URL must be rejected');
} catch (Throwable $error) {
    $assert($error->errorCode === 'nethernet_invalid_url', 'credentialed URL code');
}

echo 'ok' . PHP_EOL;

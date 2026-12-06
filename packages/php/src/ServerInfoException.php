<?php

declare(strict_types=1);

namespace Dryanfth\BedrockServerInfo;

use RuntimeException;

final class ServerInfoException extends RuntimeException
{
    public function __construct(string $message, public readonly string $errorCode)
    {
        parent::__construct($message);
    }
}

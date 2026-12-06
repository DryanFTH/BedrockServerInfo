<?php

declare(strict_types=1);

namespace Dryanfth\BedrockServerInfo\Internal;

use Dryanfth\BedrockServerInfo\ServerInfoException;

final class SocketWriter
{
    /**
     * @param resource $socket
     */
    public static function writeAll($socket, string $data, string $operation): void
    {
        $offset = 0;

        while ($offset < strlen($data)) {
            $result = fwrite($socket, substr($data, $offset));

            if ($result === false || $result === 0) {
                throw new ServerInfoException(
                    'Failed to write ' . $operation . ' to socket.',
                    'socket_write_failed'
                );
            }

            $offset += $result;
        }
    }
}

<?php

declare(strict_types=1);

namespace Dryanfth\BedrockServerInfo\Transport;

use Dryanfth\BedrockServerInfo\Internal\HostAddress;
use Dryanfth\BedrockServerInfo\Internal\SocketWriter;
use Dryanfth\BedrockServerInfo\ServerInfo;
use Dryanfth\BedrockServerInfo\ServerInfoException;

final class RakNetTransport
{
    private const MAGIC = "\x00\xFF\xFF\x00\xFE\xFE\xFE\xFE\xFD\xFD\xFD\xFD\x12\x34\x56\x78";

    private const UNCONNECTED_PONG_ID = "\x1C";

    private const MINIMUM_PONG_LENGTH = 35;

    public function query(string $host, int $port, float $timeout): ServerInfo
    {
        $host = HostAddress::stripBrackets($host);

        $errno = 0;
        $errstr = '';
        $socket = @stream_socket_client(
            'udp://' . HostAddress::format($host) . ':' . $port,
            $errno,
            $errstr,
            $timeout,
            STREAM_CLIENT_CONNECT
        );

        if ($socket === false) {
            throw new ServerInfoException(
                'Could not open RakNet UDP socket: ' . $errstr,
                'raknet_connect_failed'
            );
        }

        $seconds = (int) floor($timeout);
        $microseconds = (int) (($timeout - $seconds) * 1e6);
        stream_set_timeout($socket, $seconds > 0 ? $seconds : 0, $microseconds);

        $packet = "\x01" . pack('Q', time()) . self::MAGIC . pack('Q', 2);

        try {
            SocketWriter::writeAll($socket, $packet, 'RakNet ping');

            $data = $this->readPong($socket);
        } finally {
            fclose($socket);
        }

        return $this->parsePong($data, $host, $port);
    }

    /**
     * @param resource $socket
     */
    private function readPong($socket): string
    {
        $data = fread($socket, 4096);
        $metadata = stream_get_meta_data($socket);

        if ($data === false || $data === '' || !empty($metadata['timed_out'])) {
            throw new ServerInfoException(
                'RakNet server failed to respond before the timeout.',
                'raknet_timeout'
            );
        }

        return $data;
    }

    private function parsePong(string $data, string $host, int $port): ServerInfo
    {
        if (strlen($data) < self::MINIMUM_PONG_LENGTH) {
            throw new ServerInfoException(
                'Invalid RakNet unconnected-pong packet.',
                'raknet_invalid_pong'
            );
        }

        if ($data[0] !== self::UNCONNECTED_PONG_ID) {
            throw new ServerInfoException(
                'Invalid RakNet unconnected-pong packet.',
                'raknet_invalid_pong'
            );
        }

        if (substr($data, 17, 16) !== self::MAGIC) {
            throw new ServerInfoException(
                'RakNet magic bytes do not match.',
                'raknet_invalid_magic'
            );
        }

        $fields = explode(';', substr($data, self::MINIMUM_PONG_LENGTH));

        return new ServerInfo(
            host: $host,
            port: $port,
            gameName: $fields[0] ?? '',
            hostName: $fields[1] ?? '',
            protocol: $this->toInt($fields[2] ?? null),
            version: $fields[3] ?? '',
            players: $this->toInt($fields[4] ?? null),
            maxPlayers: $this->toInt($fields[5] ?? null),
            serverId: $this->toNullableString($fields[6] ?? null),
            map: $this->toNullableString($fields[7] ?? null),
            gameMode: $this->toNullableString($fields[8] ?? null),
            nintendoLimited: $this->toNullableBool($fields[9] ?? null),
            ipv4Port: $this->toInt($fields[10] ?? null),
            ipv6Port: $this->toInt($fields[11] ?? null),
            extra: $this->toNullableString($fields[12] ?? null),
        );
    }

    private function toInt(?string $value): int
    {
        if ($value === null || !is_numeric(trim($value))) {
            return 0;
        }

        return (int) $value;
    }

    private function toNullableString(?string $value): ?string
    {
        if ($value === null || $value === '') {
            return null;
        }

        return $value;
    }

    private function toNullableBool(?string $value): ?bool
    {
        if ($value === null || $value === '') {
            return null;
        }

        return $value === '1';
    }
}

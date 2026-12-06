<?php

declare(strict_types=1);

namespace Dryanfth\BedrockServerInfo\Transport;

use Dryanfth\BedrockServerInfo\Internal\HostAddress;
use Dryanfth\BedrockServerInfo\Internal\SocketWriter;
use Dryanfth\BedrockServerInfo\ServerInfo;
use Dryanfth\BedrockServerInfo\ServerInfoException;

final class NetherNetTransport
{
    private const JOIN_PATH = '/v1/join';

    private const MAX_HEADER_SIZE = 16384;

    private const MAX_BODY_SIZE = 65536;

    private const READ_SIZE = 2048;

    public function query(string $host, int $port, float $timeout): ServerInfo
    {
        [$scheme, $requestHost, $requestPort, $path] = $this->parseAddress($host, $port);

        $body = $this->request($scheme, $requestHost, $requestPort, $path, $timeout);
        $decoded = json_decode($body, true);

        if (!is_array($decoded)) {
            throw new ServerInfoException(
                'NetherNet status endpoint returned invalid JSON.',
                'nethernet_invalid_response'
            );
        }

        if (!isset($decoded['name'], $decoded['players'], $decoded['maxPlayers'])
            || !is_numeric($decoded['players'])
            || !is_numeric($decoded['maxPlayers'])
        ) {
            throw new ServerInfoException(
                'NetherNet status endpoint returned invalid server information.',
                'nethernet_invalid_response'
            );
        }

        [$ipv4Port, $ipv6Port] = HostAddress::resolvePorts($requestHost, $requestPort);

        return new ServerInfo(
            host: $requestHost,
            port: $requestPort,
            gameName: 'MCBE',
            hostName: (string) $decoded['name'],
            protocol: isset($decoded['protocol']) ? (int) $decoded['protocol'] : 0,
            version: isset($decoded['version']) ? (string) $decoded['version'] : '',
            players: (int) $decoded['players'],
            maxPlayers: (int) $decoded['maxPlayers'],
            serverId: null,
            map: $this->nullableString($decoded['level'] ?? null),
            gameMode: $this->gameMode($decoded['gameType'] ?? null),
            nintendoLimited: null,
            ipv4Port: $ipv4Port,
            ipv6Port: $ipv6Port,
            extra: null,
        );
    }

    /**
     * @return array{0: string, 1: string, 2: int, 3: string}
     */
    private function parseAddress(string $host, int $defaultPort): array
    {
        $host = trim($host);

        if (preg_match('~^https?://~i', $host) !== 1) {
            $target = HostAddress::stripBrackets($host);

            return ['http', $target, $defaultPort, self::JOIN_PATH];
        }

        $parts = parse_url($host);

        if ($parts === false || !isset($parts['host'], $parts['scheme'])
            || isset($parts['user'])
            || isset($parts['pass'])
        ) {
            throw new ServerInfoException(
                'Invalid NetherNet URL.',
                'nethernet_invalid_url'
            );
        }

        $port = isset($parts['port']) ? (int) $parts['port'] : $defaultPort;

        if ($port < 1 || $port > 65535) {
            throw new ServerInfoException(
                'Invalid NetherNet URL port.',
                'nethernet_invalid_url'
            );
        }

        $basePath = rtrim($parts['path'] ?? '', '/');
        $path = str_ends_with($basePath, self::JOIN_PATH)
            ? $basePath
            : $basePath . self::JOIN_PATH;

        if (isset($parts['query'])) {
            $path .= '?' . $parts['query'];
        }

        return [strtolower($parts['scheme']), $parts['host'], $port, $path];
    }

    private function request(
        string $scheme,
        string $requestHost,
        int $requestPort,
        string $path,
        float $timeout
    ): string {
        $useTls = $scheme === 'https';
        $request = $this->buildRequest($scheme, $requestHost, $requestPort, $path);

        if (!$useTls) {
            return $this->exchange(
                'tcp://',
                $requestHost,
                $requestPort,
                $request,
                $timeout
            );
        }

        return $this->exchange(
            'tls://',
            $requestHost,
            $requestPort,
            $request,
            $timeout
        );
    }

    private function buildRequest(
        string $scheme,
        string $requestHost,
        int $requestPort,
        string $path
    ): string {
        $hostHeader = HostAddress::format($requestHost);

        if (($scheme === 'https' && $requestPort !== 443)
            || ($scheme === 'http' && $requestPort !== 80)
        ) {
            $hostHeader .= ':' . $requestPort;
        }

        return 'GET ' . $path . ' HTTP/1.1' . "\r\n"
            . 'Host: ' . $hostHeader . "\r\n"
            . 'Accept: application/json' . "\r\n"
            . 'Connection: close' . "\r\n"
            . 'User-Agent: Dryanfth-BedrockServerInfo/1.0' . "\r\n"
            . "\r\n";
    }

    private function exchange(
        string $prefix,
        string $targetHost,
        int $port,
        string $request,
        float $timeout
    ): string {
        $errno = 0;
        $errstr = '';
        $socket = @stream_socket_client(
            $prefix . HostAddress::format($targetHost) . ':' . $port,
            $errno,
            $errstr,
            $timeout,
            STREAM_CLIENT_CONNECT,
            $this->createContext($prefix, $targetHost)
        );

        if ($socket === false) {
            throw new ServerInfoException(
                'Could not connect to NetherNet status endpoint: ' . $errstr,
                'nethernet_connect_failed'
            );
        }

        $deadline = microtime(true) + $timeout;
        $seconds = (int) floor($timeout);
        stream_set_timeout($socket, $seconds, (int) (($timeout - $seconds) * 1e6));

        try {
            SocketWriter::writeAll($socket, $request, 'NetherNet HTTP request');

            [$statusCode, $body] = $this->readResponse($socket, $deadline);
        } finally {
            fclose($socket);
        }

        if ($statusCode < 200 || $statusCode >= 300) {
            throw new ServerInfoException(
                'NetherNet status endpoint returned HTTP ' . $statusCode . '.',
                'nethernet_http_error'
            );
        }

        return $body;
    }

    /**
     * @return resource
     */
    private function createContext(string $prefix, string $targetHost)
    {
        if ($prefix !== 'tls://') {
            return stream_context_create();
        }

        return stream_context_create([
            'ssl' => [
                'verify_peer' => true,
                'verify_peer_name' => true,
                'peer_name' => $targetHost,
                'SNI_enabled' => true,
            ],
        ]);
    }

    /**
     * @param resource $socket
     *
     * @return array{0: int, 1: string}
     */
    private function readResponse($socket, float $deadline): array
    {
        $buffer = '';

        while (($separator = strpos($buffer, "\r\n\r\n")) === false) {
            if (strlen($buffer) > self::MAX_HEADER_SIZE) {
                throw new ServerInfoException(
                    'NetherNet HTTP headers are too large.',
                    'nethernet_response_too_large'
                );
            }

            $buffer .= $this->readChunk(
                $socket,
                $deadline,
                self::READ_SIZE,
                'HTTP response headers'
            );
        }

        $headerText = substr($buffer, 0, $separator);
        $body = substr($buffer, $separator + 4);

        [$statusCode, $headers] = $this->parseHeaders($headerText);

        $body = $this->readBody($socket, $deadline, $body, $headers);

        if (isset($headers['transfer-encoding'])
            && strtolower($headers['transfer-encoding']) === 'chunked'
        ) {
            return [$statusCode, $this->decodeChunkedBody($body)];
        }

        return [$statusCode, $body];
    }

    /**
     * @return array{0: int, 1: array<string, string>}
     */
    private function parseHeaders(string $headerText): array
    {
        $lines = explode("\r\n", $headerText);
        $statusLine = array_shift($lines);

        if (!is_string($statusLine)
            || preg_match('~^HTTP/\d(?:\.\d)?\s+(\d{3})~i', $statusLine, $matches) !== 1
        ) {
            throw new ServerInfoException(
                'Invalid NetherNet HTTP response status line.',
                'nethernet_invalid_response'
            );
        }

        $headers = [];

        foreach ($lines as $line) {
            $colon = strpos($line, ':');

            if ($colon === false) {
                continue;
            }

            $name = strtolower(trim(substr($line, 0, $colon)));
            $headers[$name] = trim(substr($line, $colon + 1));
        }

        return [(int) $matches[1], $headers];
    }

    /**
     * @param resource $socket
     *
     * @param array<string, string> $headers
     */
    private function readBody(
        $socket,
        float $deadline,
        string $body,
        array $headers
    ): string {
        $contentLength = isset($headers['content-length'])
            ? (int) $headers['content-length']
            : null;

        if ($contentLength !== null
            && ($contentLength < 0 || $contentLength > self::MAX_BODY_SIZE)
        ) {
            throw new ServerInfoException(
                'NetherNet HTTP response exceeds the size limit.',
                'nethernet_response_too_large'
            );
        }

        while (($contentLength === null || strlen($body) < $contentLength)
            && strlen($body) <= self::MAX_BODY_SIZE
        ) {
            try {
                $body .= $this->readChunk(
                    $socket,
                    $deadline,
                    self::READ_SIZE,
                    'HTTP response body'
                );
            } catch (ServerInfoException $error) {
                if ($error->errorCode !== 'nethernet_connection_closed') {
                    throw $error;
                }

                break;
            }
        }

        if (strlen($body) > self::MAX_BODY_SIZE) {
            throw new ServerInfoException(
                'NetherNet HTTP response exceeds the size limit.',
                'nethernet_response_too_large'
            );
        }

        if ($contentLength !== null && strlen($body) < $contentLength) {
            throw new ServerInfoException(
                'NetherNet HTTP response was truncated.',
                'nethernet_truncated_response'
            );
        }

        return $body;
    }

    /**
     * @param resource $socket
     */
    private function readChunk(
        $socket,
        float $deadline,
        int $size,
        string $operation
    ): string {
        $remaining = $deadline - microtime(true);

        if ($remaining <= 0) {
            throw new ServerInfoException(
                'Timed out while reading ' . $operation . '.',
                'nethernet_timeout'
            );
        }

        $seconds = (int) floor($remaining);
        stream_set_timeout($socket, $seconds, (int) (($remaining - $seconds) * 1e6));

        $chunk = fread($socket, $size);

        if ($chunk === false || $chunk === '') {
            $metadata = stream_get_meta_data($socket);

            if (!empty($metadata['timed_out']) || microtime(true) >= $deadline) {
                throw new ServerInfoException(
                    'Timed out while reading ' . $operation . '.',
                    'nethernet_timeout'
                );
            }

            if (feof($socket)) {
                throw new ServerInfoException(
                    'Connection closed while reading ' . $operation . '.',
                    'nethernet_connection_closed'
                );
            }

            return '';
        }

        return $chunk;
    }

    private function decodeChunkedBody(string $body): string
    {
        $decoded = '';
        $offset = 0;
        $length = strlen($body);

        while (true) {
            $lineEnd = strpos($body, "\r\n", $offset);

            if ($lineEnd === false) {
                throw new ServerInfoException(
                    'Malformed chunked NetherNet HTTP response.',
                    'nethernet_invalid_response'
                );
            }

            $sizeText = trim(substr($body, $offset, $lineEnd - $offset));
            $extension = strpos($sizeText, ';');

            if ($extension !== false) {
                $sizeText = substr($sizeText, 0, $extension);
            }

            if ($sizeText === '' || preg_match('/^[0-9a-f]+$/i', $sizeText) !== 1) {
                throw new ServerInfoException(
                    'Invalid chunk size in NetherNet HTTP response.',
                    'nethernet_invalid_response'
                );
            }

            $size = (int) hexdec($sizeText);
            $offset = $lineEnd + 2;

            if ($size === 0) {
                return $decoded;
            }

            if ($size > self::MAX_BODY_SIZE || $offset + $size + 2 > $length) {
                throw new ServerInfoException(
                    'Incomplete or oversized chunk in NetherNet HTTP response.',
                    'nethernet_invalid_response'
                );
            }

            $decoded .= substr($body, $offset, $size);

            if (strlen($decoded) > self::MAX_BODY_SIZE
                || substr($body, $offset + $size, 2) !== "\r\n"
            ) {
                throw new ServerInfoException(
                    'Malformed chunked NetherNet HTTP response.',
                    'nethernet_invalid_response'
                );
            }

            $offset += $size + 2;
        }
    }

    private function nullableString(mixed $value): ?string
    {
        if ($value === null || $value === '') {
            return null;
        }

        return (string) $value;
    }

    private function gameMode(mixed $gameType): ?string
    {
        if ($gameType === null || !is_numeric($gameType)) {
            return null;
        }

        $modes = ['0' => 'Survival', '1' => 'Creative', '2' => 'Adventure'];

        return $modes[(string) (int) $gameType] ?? null;
    }
}

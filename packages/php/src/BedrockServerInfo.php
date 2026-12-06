<?php

declare(strict_types=1);

namespace Dryanfth\BedrockServerInfo;

use Dryanfth\BedrockServerInfo\Transport\NetherNetTransport;
use Dryanfth\BedrockServerInfo\Transport\RakNetTransport;

final class BedrockServerInfo
{
    private const TRANSPORTS = ['raknet', 'nethernet', 'auto'];

    private readonly RakNetTransport $rakNetTransport;

    private readonly NetherNetTransport $netherNetTransport;

    public function __construct()
    {
        $this->rakNetTransport = new RakNetTransport();

        $this->netherNetTransport = new NetherNetTransport();
    }

    public static function query(
        string $host,
        int $port = 19132,
        float $timeout = 4.0,
        string $transport = 'auto'
    ): ServerInfo {
        return (new self())->queryServer($host, $port, $timeout, $transport);
    }

    private function queryServer(
        string $host,
        int $port,
        float $timeout,
        string $transport
    ): ServerInfo {
        if (trim($host) === '') {
            throw new ServerInfoException('Host cannot be empty.', 'invalid_host');
        }

        if ($port < 1 || $port > 65535) {
            throw new ServerInfoException(
                'Port must be between 1 and 65535.',
                'invalid_port'
            );
        }

        if (!is_finite($timeout) || $timeout <= 0.0) {
            throw new ServerInfoException(
                'Timeout must be greater than zero.',
                'invalid_timeout'
            );
        }

        $transport = strtolower(trim($transport));

        if (!in_array($transport, self::TRANSPORTS, true)) {
            throw new ServerInfoException(
                'Unsupported transport: ' . $transport,
                'unsupported_transport'
            );
        }

        return match ($transport) {
            'raknet' => $this->rakNetTransport->query($host, $port, $timeout),
            'nethernet' => $this->netherNetTransport->query($host, $port, $timeout),
            default => $this->queryAuto($host, $port, $timeout),
        };
    }

    private function queryAuto(string $host, int $port, float $timeout): ServerInfo
    {
        if (preg_match('~^https?://~i', trim($host)) === 1) {
            return $this->netherNetTransport->query($host, $port, $timeout);
        }

        try {
            return $this->netherNetTransport->query($host, $port, $timeout);
        } catch (ServerInfoException $netherNetError) {
            try {
                return $this->rakNetTransport->query($host, $port, $timeout);
            } catch (ServerInfoException $rakNetError) {
                throw new ServerInfoException(
                    'Unable to query server using NetherNet or RakNet. '
                    . 'NetherNet: ' . $netherNetError->getMessage() . '; '
                    . 'RakNet: ' . $rakNetError->getMessage(),
                    'query_failed'
                );
            }
        }
    }
}

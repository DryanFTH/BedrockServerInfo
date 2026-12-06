<?php

declare(strict_types=1);

namespace Dryanfth\BedrockServerInfo;

final class ServerInfo
{
    public function __construct(
        public readonly string $host,
        public readonly int $port,
        public readonly string $gameName,
        public readonly string $hostName,
        public readonly int $protocol,
        public readonly string $version,
        public readonly int $players,
        public readonly int $maxPlayers,
        public readonly ?string $serverId,
        public readonly ?string $map,
        public readonly ?string $gameMode,
        public readonly ?bool $nintendoLimited,
        public readonly int $ipv4Port,
        public readonly int $ipv6Port,
        public readonly ?string $extra,
    ) {
    }

    public function isFull(): bool
    {
        return $this->players >= $this->maxPlayers;
    }
}

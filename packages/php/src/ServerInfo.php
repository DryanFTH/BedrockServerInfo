<?php

declare(strict_types=1);

namespace Dryanfth\BedrockServerInfo;

final class ServerInfo
{
    /** @param string $host Hostname or IP address used to contact the server. */
    public function __construct(
        /** Server hostname or IP address used for the query. */
        public readonly string $host,
        /** Port used to contact the server. */
        public readonly int $port,
        /** Game identifier reported in the Bedrock server-list response. */
        public readonly string $gameName,
        /** Server name or message displayed in the server list. */
        public readonly string $hostName,
        /** Bedrock network protocol version reported by the server. */
        public readonly int $protocol,
        /** Game version reported by the server. */
        public readonly string $version,
        /** Current player count reported by the server. */
        public readonly int $players,
        /** Maximum player count reported by the server. */
        public readonly int $maxPlayers,
        /** RakNet Pong server ID; null for NetherNet, whose metadata has no server ID. */
        public readonly ?string $serverId,
        /** RakNet Pong world name or NetherNet level; null when unavailable. */
        public readonly ?string $map,
        /** RakNet Pong game mode or NetherNet gameType; null when unavailable. */
        public readonly ?string $gameMode,
        /**
         * RakNet Pong field 9 converted to bool (numeric game mode, not a
         * Nintendo-limited flag); null for NetherNet, which has no such field.
         */
        public readonly ?bool $nintendoLimited,
        /** IPv4 port from RakNet Pong, or resolved from the requested endpoint. */
        public readonly int $ipv4Port,
        /** IPv6 port from RakNet Pong, or resolved from the requested endpoint. */
        public readonly int $ipv6Port,
        /** Optional 13th trailing RakNet Pong field; null for NetherNet metadata. */
        public readonly ?string $extra,
    ) {
    }

    /** Determine whether reported player count has reached or exceeded capacity. */
    public function isFull(): bool
    {
        return $this->players >= $this->maxPlayers;
    }
}

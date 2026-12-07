export type ServerInfoFields = {
    /** Hostname or IP address used to contact the server. */
    readonly host: string;
    /** Port used for the query. */
    readonly port: number;
    /** Game identifier reported in the Bedrock server-list response. */
    readonly gameName: string;
    /** Server name or message displayed in the server list. */
    readonly hostName: string;
    /** Bedrock network protocol version reported by the server. */
    readonly protocol: number;
    /** Game version reported by the server. */
    readonly version: string;
    /** Current player count reported by the server. */
    readonly players: number;
    /** Maximum player count reported by the server. */
    readonly maxPlayers: number;
    /** RakNet Pong server ID; null for NetherNet, whose metadata has no server ID. */
    readonly serverId: string | null;
    /** RakNet Pong world name or NetherNet `level`; null when unavailable. */
    readonly map: string | null;
    /** RakNet Pong game mode or NetherNet `gameType`; null when unavailable. */
    readonly gameMode: string | null;
    /**
     * RakNet Pong field 9 converted to bool (numeric game mode, not a
     * Nintendo-limited flag); null for NetherNet, which has no such field.
     */
    readonly nintendoLimited: boolean | null;
    /** IPv4 port from RakNet Pong, or resolved from the requested endpoint. */
    readonly ipv4Port: number;
    /** IPv6 port from RakNet Pong, or resolved from the requested endpoint. */
    readonly ipv6Port: number;
    /** Optional 13th trailing RakNet Pong field; null for NetherNet metadata. */
    readonly extra: string | null;
};

export class ServerInfo implements ServerInfoFields {
    /** Hostname or IP address used to contact the server. */
    declare readonly host: string;
    /** Port used for the query. */
    declare readonly port: number;
    /** Game identifier reported in the Bedrock server-list response. */
    declare readonly gameName: string;
    /** Server name or message displayed in the server list. */
    declare readonly hostName: string;
    /** Bedrock network protocol version reported by the server. */
    declare readonly protocol: number;
    /** Game version reported by the server. */
    declare readonly version: string;
    /** Current player count reported by the server. */
    declare readonly players: number;
    /** Maximum player count reported by the server. */
    declare readonly maxPlayers: number;
    /** RakNet Pong server ID; null for NetherNet, whose metadata has no server ID. */
    declare readonly serverId: string | null;
    /** RakNet Pong world name or NetherNet `level`; null when unavailable. */
    declare readonly map: string | null;
    /** RakNet Pong game mode or NetherNet `gameType`; null when unavailable. */
    declare readonly gameMode: string | null;
    /**
     * RakNet Pong field 9 converted to bool (numeric game mode, not a
     * Nintendo-limited flag); null for NetherNet, which has no such field.
     */
    declare readonly nintendoLimited: boolean | null;
    /** IPv4 port from RakNet Pong, or resolved from the requested endpoint. */
    declare readonly ipv4Port: number;
    /** IPv6 port from RakNet Pong, or resolved from the requested endpoint. */
    declare readonly ipv6Port: number;
    /** Optional 13th trailing RakNet Pong field; null for NetherNet metadata. */
    declare readonly extra: string | null;

    /** Creates an immutable server-info value from parsed ping fields. */
    constructor(fields: ServerInfoFields) {
        Object.assign(this, fields);
        Object.freeze(this);
    }

    /** Determine whether reported player count has reached or exceeded capacity. */
    isFull(): boolean {
        return this.players >= this.maxPlayers;
    }
}

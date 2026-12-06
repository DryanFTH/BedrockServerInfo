export type ServerInfoFields = {
    readonly host: string;
    readonly port: number;
    readonly gameName: string;
    readonly hostName: string;
    readonly protocol: number;
    readonly version: string;
    readonly players: number;
    readonly maxPlayers: number;
    readonly serverId: string | null;
    readonly map: string | null;
    readonly gameMode: string | null;
    readonly nintendoLimited: boolean | null;
    readonly ipv4Port: number;
    readonly ipv6Port: number;
    readonly extra: string | null;
};

export class ServerInfo implements ServerInfoFields {
    declare readonly host: string;
    declare readonly port: number;
    declare readonly gameName: string;
    declare readonly hostName: string;
    declare readonly protocol: number;
    declare readonly version: string;
    declare readonly players: number;
    declare readonly maxPlayers: number;
    declare readonly serverId: string | null;
    declare readonly map: string | null;
    declare readonly gameMode: string | null;
    declare readonly nintendoLimited: boolean | null;
    declare readonly ipv4Port: number;
    declare readonly ipv6Port: number;
    declare readonly extra: string | null;

    constructor(fields: ServerInfoFields) {
        Object.assign(this, fields);
        Object.freeze(this);
    }

    isFull(): boolean {
        return this.players >= this.maxPlayers;
    }
}

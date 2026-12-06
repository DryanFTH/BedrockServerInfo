import { createSocket } from 'node:dgram';

import { resolveHost, stripBrackets } from '../internal/hostAddress.js';
import { ServerInfo } from '../serverInfo.js';
import { ServerInfoException } from '../serverInfoException.js';

const MAGIC = Buffer.from([
    0x00, 0xff, 0xff, 0x00, 0xfe, 0xfe, 0xfe, 0xfe, 0xfd, 0xfd, 0xfd, 0xfd, 0x12, 0x34,
    0x56, 0x78,
]);
const MINIMUM_PONG_LENGTH = 35;

export async function queryRakNet(
    host: string,
    port: number,
    timeout: number,
): Promise<ServerInfo> {
    const target = stripBrackets(host);
    const resolved = await resolveHost(target);
    const response = await exchange(
        resolved.address,
        resolved.family,
        port,
        timeout,
        createPingPacket(BigInt(Math.floor(Date.now() / 1000))),
    );
    return parsePong(response, target, port);
}

function exchange(
    host: string,
    family: 4 | 6,
    port: number,
    timeout: number,
    packet: Buffer,
): Promise<Buffer> {
    return new Promise((resolve, reject) => {
        const socket = createSocket(family === 4 ? 'udp4' : 'udp6');
        let settled = false;

        const finish = (error?: ServerInfoException, data?: Buffer) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            try {
                socket.close();
            } catch {}

            if (error) reject(error);
            else resolve(data ?? Buffer.alloc(0));
        };

        const timer = setTimeout(() => {
            finish(
                new ServerInfoException(
                    'RakNet server failed to respond before the timeout.',
                    'raknet_timeout',
                ),
            );
        }, timeout * 1000);

        socket.once('error', (error: NodeJS.ErrnoException) => {
            finish(
                new ServerInfoException(
                    `Could not open RakNet UDP socket: ${error.message}`,
                    'raknet_connect_failed',
                ),
            );
        });
        socket.once('message', data => finish(undefined, data));
        socket.once('connect', () => {
            socket.send(packet, sendError => {
                if (sendError) {
                    finish(
                        new ServerInfoException(
                            `Could not open RakNet UDP socket: ${sendError.message}`,
                            'raknet_connect_failed',
                        ),
                    );
                }
            });
        });
        socket.connect(port, host);
    });
}

export function parsePong(data: Buffer, host: string, port: number): ServerInfo {
    if (data.length < MINIMUM_PONG_LENGTH || data[0] !== 0x1c) {
        throw new ServerInfoException(
            'Invalid RakNet unconnected-pong packet.',
            'raknet_invalid_pong',
        );
    }

    if (!data.subarray(17, 33).equals(MAGIC)) {
        throw new ServerInfoException(
            'RakNet magic bytes do not match.',
            'raknet_invalid_magic',
        );
    }

    const fields = data.toString('utf8', MINIMUM_PONG_LENGTH).split(';');
    return new ServerInfo({
        host,
        port,
        gameName: fields[0] ?? '',
        hostName: fields[1] ?? '',
        protocol: toInt(fields[2]),
        version: fields[3] ?? '',
        players: toInt(fields[4]),
        maxPlayers: toInt(fields[5]),
        serverId: nullableString(fields[6]),
        map: nullableString(fields[7]),
        gameMode: nullableString(fields[8]),
        nintendoLimited: nullableBool(fields[9]),
        ipv4Port: toInt(fields[10]),
        ipv6Port: toInt(fields[11]),
        extra: nullableString(fields[12]),
    });
}

function toInt(value: string | undefined): number {
    if (value === undefined || value.trim() === '') return 0;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? Math.trunc(parsed) : 0;
}

function nullableString(value: string | undefined): string | null {
    return value === undefined || value === '' ? null : value;
}

function nullableBool(value: string | undefined): boolean | null {
    if (value === undefined || value === '') return null;
    return value === '1';
}

export function createPingPacket(
    timestamp = BigInt(Math.floor(Date.now() / 1000)),
): Buffer {
    const packet = Buffer.alloc(33);
    packet[0] = 0x01;
    packet.writeBigUInt64LE(timestamp, 1);
    MAGIC.copy(packet, 9);
    packet.writeBigUInt64LE(2n, 25);
    return packet;
}

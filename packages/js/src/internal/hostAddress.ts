import { lookup, resolve4, resolve6 } from 'node:dns/promises';
import { isIP } from 'node:net';

import { ServerInfoException } from '../serverInfoException.js';

export function stripBrackets(host: string): string {
    const value = host.trim();

    if (value.startsWith('[') && value.endsWith(']')) {
        return value.slice(1, -1);
    }

    return value;
}

export function formatHost(host: string): string {
    const value = host.trim();

    if (value.startsWith('[') && value.endsWith(']')) {
        return value;
    }

    return value.includes(':') ? `[${value}]` : value;
}

export async function resolvePorts(
    host: string,
    port: number,
): Promise<readonly [number, number]> {
    const address = stripBrackets(host);
    const family = isIP(address);

    if (family === 4) return [port, 0];
    if (family === 6) return [0, port];

    const [ipv4, ipv6] = await Promise.allSettled([resolve4(address), resolve6(address)]);
    return [
        ipv4.status === 'fulfilled' && ipv4.value.length > 0 ? port : 0,
        ipv6.status === 'fulfilled' && ipv6.value.length > 0 ? port : 0,
    ];
}

export async function resolveHost(host: string): Promise<{
    address: string;
    family: 4 | 6;
}> {
    const address = stripBrackets(host);
    const family = isIP(address);

    if (family === 4 || family === 6) {
        return { address, family };
    }

    try {
        const [result] = await lookup(address, { all: true });

        if (result) {
            return {
                address: result.address,
                family: result.family as 4 | 6,
            };
        }
    } catch {}

    throw new ServerInfoException(
        'Could not resolve server address.',
        'raknet_connect_failed',
    );
}

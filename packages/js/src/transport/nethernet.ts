import { request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { isIP } from 'node:net';

import { formatHost, resolvePorts, stripBrackets } from '../internal/hostAddress.js';
import { ServerInfo } from '../serverInfo.js';
import { ServerInfoException } from '../serverInfoException.js';

const JOIN_PATH = '/v1/join';
const MAX_BODY_SIZE = 65536;
type NetherNetStatus = Record<string, unknown> & {
    name: string;
    players: number;
    maxPlayers: number;
};

export type Address = {
    readonly scheme: 'http' | 'https';
    readonly host: string;
    readonly port: number;
    readonly path: string;
};

export async function queryNetherNet(
    host: string,
    port: number,
    timeout: number,
): Promise<ServerInfo> {
    const address = parseAddress(host, port);
    const body = await request(address, timeout);
    let decoded: unknown;

    try {
        decoded = JSON.parse(body);
    } catch {
        throw new ServerInfoException(
            'NetherNet status endpoint returned invalid JSON.',
            'nethernet_invalid_response',
        );
    }

    if (!isNetherNetStatus(decoded)) {
        throw new ServerInfoException(
            'NetherNet status endpoint returned invalid server information.',
            'nethernet_invalid_response',
        );
    }

    const [ipv4Port, ipv6Port] = await resolvePorts(address.host, address.port);
    return new ServerInfo({
        host: address.host,
        port: address.port,
        gameName: 'MCBE',
        hostName: decoded.name,
        protocol:
            typeof decoded.protocol === 'number' && Number.isFinite(decoded.protocol)
                ? Math.trunc(decoded.protocol)
                : 0,
        version: typeof decoded.version === 'string' ? decoded.version : '',
        players: Math.trunc(decoded.players),
        maxPlayers: Math.trunc(decoded.maxPlayers),
        serverId: null,
        map:
            typeof decoded.level === 'string' && decoded.level !== ''
                ? decoded.level
                : null,
        gameMode: gameMode(decoded.gameType),
        nintendoLimited: null,
        ipv4Port,
        ipv6Port,
        extra: null,
    });
}

export function parseAddress(input: string, defaultPort: number): Address {
    const host = input.trim();
    if (!/^https?:\/\//i.test(host)) {
        return {
            scheme: 'http',
            host: stripBrackets(host),
            port: defaultPort,
            path: JOIN_PATH,
        };
    }

    let url: URL;
    try {
        url = new URL(host);
    } catch {
        throw new ServerInfoException('Invalid NetherNet URL.', 'nethernet_invalid_url');
    }

    if (
        (url.protocol !== 'http:' && url.protocol !== 'https:') ||
        !url.hostname ||
        url.username !== '' ||
        url.password !== ''
    ) {
        throw new ServerInfoException('Invalid NetherNet URL.', 'nethernet_invalid_url');
    }

    const authority = host.slice(host.indexOf('://') + 3).split(/[/?#]/, 1)[0]!;
    let explicitPort: string | undefined;
    if (authority.startsWith('[')) {
        const closingBracket = authority.indexOf(']');
        const suffix = authority.slice(closingBracket + 1);
        if (suffix !== '') {
            if (!suffix.startsWith(':')) {
                throw new ServerInfoException(
                    'Invalid NetherNet URL.',
                    'nethernet_invalid_url',
                );
            }
            explicitPort = suffix.slice(1);
        }
    } else {
        const colon = authority.lastIndexOf(':');
        if (colon >= 0) explicitPort = authority.slice(colon + 1);
    }

    if (explicitPort !== undefined && !/^\d+$/.test(explicitPort)) {
        throw new ServerInfoException(
            'Invalid NetherNet URL port.',
            'nethernet_invalid_url',
        );
    }

    const port = explicitPort === undefined ? defaultPort : Number(explicitPort);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
        throw new ServerInfoException(
            'Invalid NetherNet URL port.',
            'nethernet_invalid_url',
        );
    }

    const basePath = url.pathname.replace(/\/+$/, '');
    const path = basePath.endsWith(JOIN_PATH) ? basePath : `${basePath}${JOIN_PATH}`;
    return {
        scheme: url.protocol.slice(0, -1) as 'http' | 'https',
        host: stripBrackets(url.hostname),
        port,
        path: `${path}${url.search}`,
    };
}

async function request(address: Address, timeout: number): Promise<string> {
    return exchange(address, timeout);
}

function exchange(address: Address, timeout: number): Promise<string> {
    return new Promise((resolve, reject) => {
        const secure = address.scheme === 'https';
        const requestFn = secure ? httpsRequest : httpRequest;
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeout * 1000);
        let settled = false;
        const finish = (error?: ServerInfoException, body?: string) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            if (error) reject(error);
            else resolve(body ?? '');
        };

        const req = requestFn(
            {
                hostname: address.host,
                port: address.port,
                path: address.path,
                method: 'GET',
                headers: {
                    Accept: 'application/json',
                    Connection: 'close',
                    'User-Agent': 'Dryanfth-BedrockServerInfo/1.0',
                    Host: buildHostHeader(address),
                },
                maxHeaderSize: 16384,
                signal: controller.signal,
                ...(secure && isIP(address.host) === 0
                    ? { servername: address.host }
                    : {}),
            },
            response => {
                const statusCode = response.statusCode ?? 0;
                const chunks: Buffer[] = [];
                let length = 0;

                response.on('data', (chunk: Buffer) => {
                    length += chunk.length;
                    if (length > MAX_BODY_SIZE) {
                        req.destroy();
                        finish(
                            new ServerInfoException(
                                'NetherNet HTTP response exceeds the size limit.',
                                'nethernet_response_too_large',
                            ),
                        );
                        return;
                    }
                    chunks.push(chunk);
                });
                response.once('aborted', () =>
                    finish(
                        new ServerInfoException(
                            'NetherNet HTTP response was truncated.',
                            'nethernet_truncated_response',
                        ),
                    ),
                );
                response.once('error', error => finish(socketError(error)));
                response.once('end', () => {
                    if (!response.complete) {
                        finish(
                            new ServerInfoException(
                                'NetherNet HTTP response was truncated.',
                                'nethernet_truncated_response',
                            ),
                        );
                    } else if (statusCode < 200 || statusCode >= 300) {
                        finish(
                            new ServerInfoException(
                                `NetherNet status endpoint returned HTTP ${statusCode}.`,
                                'nethernet_http_error',
                            ),
                        );
                    } else {
                        finish(undefined, Buffer.concat(chunks, length).toString());
                    }
                });
            },
        );

        req.once('error', error => {
            if (controller.signal.aborted) {
                finish(
                    new ServerInfoException(
                        'Timed out while reading HTTP response.',
                        'nethernet_timeout',
                    ),
                );
                return;
            }
            finish(socketError(error));
        });
        req.end();
    });
}

function buildHostHeader(address: Address): string {
    const host = formatHost(address.host);
    const standardPort = address.scheme === 'https' ? 443 : 80;
    return address.port === standardPort ? host : `${host}:${address.port}`;
}

function socketError(error: unknown): ServerInfoException {
    const message = error instanceof Error ? error.message : String(error);
    return new ServerInfoException(
        `Could not connect to NetherNet status endpoint: ${message}`,
        'nethernet_connect_failed',
    );
}

function isNetherNetStatus(value: unknown): value is NetherNetStatus {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
        return false;
    }
    const status = value as Record<string, unknown>;
    return (
        typeof status.name === 'string' &&
        typeof status.players === 'number' &&
        Number.isFinite(status.players) &&
        typeof status.maxPlayers === 'number' &&
        Number.isFinite(status.maxPlayers)
    );
}

function gameMode(gameType: unknown): string | null {
    if (typeof gameType !== 'number' || !Number.isInteger(gameType)) return null;
    return ['Survival', 'Creative', 'Adventure'][gameType] ?? null;
}

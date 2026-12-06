import { ServerInfo } from './serverInfo.js';
import { ServerInfoException } from './serverInfoException.js';
import { queryNetherNet } from './transport/nethernet.js';
import { queryRakNet } from './transport/raknet.js';

export type Transport = 'raknet' | 'nethernet' | 'auto';

export class BedrockServerInfo {
    static async query(
        host: string,
        port = 19132,
        timeout = 4,
        transport: Transport | string = 'auto',
    ): Promise<ServerInfo> {
        if (typeof host !== 'string' || host.trim() === '') {
            throw new ServerInfoException('Host cannot be empty.', 'invalid_host');
        }
        if (!Number.isInteger(port) || port < 1 || port > 65535) {
            throw new ServerInfoException(
                'Port must be between 1 and 65535.',
                'invalid_port',
            );
        }
        if (!Number.isFinite(timeout) || timeout <= 0) {
            throw new ServerInfoException(
                'Timeout must be greater than zero.',
                'invalid_timeout',
            );
        }

        if (typeof transport !== 'string') {
            throw new ServerInfoException(
                `Unsupported transport: ${String(transport)}`,
                'unsupported_transport',
            );
        }
        const selectedTransport = transport.trim().toLowerCase();
        if (!['raknet', 'nethernet', 'auto'].includes(selectedTransport)) {
            throw new ServerInfoException(
                `Unsupported transport: ${selectedTransport}`,
                'unsupported_transport',
            );
        }

        if (selectedTransport === 'raknet') {
            return queryRakNet(host, port, timeout);
        }
        if (selectedTransport === 'nethernet') {
            return queryNetherNet(host, port, timeout);
        }
        return queryAuto(host, port, timeout);
    }
}

async function queryAuto(
    host: string,
    port: number,
    timeout: number,
): Promise<ServerInfo> {
    if (/^https?:\/\//i.test(host.trim())) {
        return queryNetherNet(host, port, timeout);
    }

    try {
        return await queryNetherNet(host, port, timeout);
    } catch (netherNetError) {
        if (!(netherNetError instanceof ServerInfoException)) throw netherNetError;
        try {
            return await queryRakNet(host, port, timeout);
        } catch (rakNetError) {
            if (!(rakNetError instanceof ServerInfoException)) throw rakNetError;
            throw new ServerInfoException(
                'Unable to query server using NetherNet or RakNet. ' +
                    `NetherNet: ${netherNetError.message}; ` +
                    `RakNet: ${rakNetError.message}`,
                'query_failed',
            );
        }
    }
}

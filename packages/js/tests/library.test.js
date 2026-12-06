import assert from 'node:assert/strict';
import { createSocket } from 'node:dgram';
import { createServer } from 'node:net';
import { test } from 'node:test';

import { BedrockServerInfo, ServerInfo } from '../dist/index.js';
import { parseAddress, queryNetherNet } from '../dist/transport/nethernet.js';
import { parsePong, queryRakNet } from '../dist/transport/raknet.js';

function makeInfo(overrides = {}) {
    return {
        host: 'localhost',
        port: 19132,
        gameName: 'MCPE',
        hostName: 'World',
        protocol: 1,
        version: '1.0',
        players: 10,
        maxPlayers: 10,
        serverId: null,
        map: null,
        gameMode: null,
        nintendoLimited: null,
        ipv4Port: 19132,
        ipv6Port: 0,
        extra: null,
        ...overrides,
    };
}

test('rejects invalid query arguments with stable error codes', async () => {
    const cases = [
        ['', 19132, 4, 'auto', 'invalid_host'],
        ['example.com', 0, 4, 'auto', 'invalid_port'],
        ['example.com', 19132, 0, 'auto', 'invalid_timeout'],
        ['example.com', 19132, 4, 'quic', 'unsupported_transport'],
        ['https://user:pass@example.com', 443, 1, 'nethernet', 'nethernet_invalid_url'],
    ];

    for (const [host, port, timeout, transport, errorCode] of cases) {
        await assert.rejects(
            BedrockServerInfo.query(host, port, timeout, transport),
            error => error.errorCode === errorCode,
        );
    }
});

test('rejects NetherNet status fields with incorrect JSON types', async context => {
    const server = createServer(socket => {
        socket.once('data', () => {
            const body = JSON.stringify({ name: 'World', players: '2', maxPlayers: 10 });
            socket.end(
                `HTTP/1.1 200 OK\r\nContent-Length: ${Buffer.byteLength(body)}` +
                    '\r\nConnection: close\r\n\r\n' +
                    body,
            );
        });
    });

    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    context.after(
        () =>
            new Promise((resolve, reject) => {
                server.close(error => (error ? reject(error) : resolve()));
            }),
    );

    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    await assert.rejects(
        queryNetherNet('127.0.0.1', address.port, 2),
        error => error.errorCode === 'nethernet_invalid_response',
    );
});

test('ServerInfo is immutable data with full-player check', () => {
    const info = new ServerInfo(makeInfo());

    assert.equal(info.isFull(), true);
    assert.equal(Object.isFrozen(info), true);
});

test('parses NetherNet URL path, query, and explicit port', () => {
    assert.deepEqual(parseAddress('https://example.com:8443/api/?token=value', 19132), {
        scheme: 'https',
        host: 'example.com',
        port: 8443,
        path: '/api/v1/join?token=value',
    });
    assert.throws(
        () => parseAddress('https://example.com:65536', 19132),
        error => error.errorCode === 'nethernet_invalid_url',
    );
    assert.throws(
        () => parseAddress('https://user@example.com', 19132),
        error => error.errorCode === 'nethernet_invalid_url',
    );
});

test('rejects truncated local NetherNet responses', async context => {
    const server = createServer(socket => {
        socket.once('data', () => {
            socket.end('HTTP/1.1 200 OK\r\nContent-Length: 20\r\n\r\nshort');
        });
    });

    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    context.after(
        () =>
            new Promise((resolve, reject) => {
                server.close(error => (error ? reject(error) : resolve()));
            }),
    );

    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    await assert.rejects(
        queryNetherNet('127.0.0.1', address.port, 2),
        error => error.errorCode === 'nethernet_truncated_response',
    );
});

test('parses RakNet pong fields and rejects invalid magic', () => {
    const magic = Buffer.from([
        0x00, 0xff, 0xff, 0x00, 0xfe, 0xfe, 0xfe, 0xfe, 0xfd, 0xfd, 0xfd, 0xfd, 0x12,
        0x34, 0x56, 0x78,
    ]);
    const pong = Buffer.alloc(35);
    pong[0] = 0x1c;
    magic.copy(pong, 17);
    const info = parsePong(
        Buffer.concat([
            pong,
            Buffer.from('MCPE;World;589;1.20;3;20;id;map;Survival;1;19132;19133;extra'),
        ]),
        'localhost',
        19132,
    );

    assert.equal(info.hostName, 'World');
    assert.equal(info.players, 3);
    assert.equal(info.nintendoLimited, true);
    assert.equal(info.isFull(), false);

    pong[18] = 0;
    assert.throws(
        () => parsePong(pong, 'localhost', 19132),
        error => error.errorCode === 'raknet_invalid_magic',
    );
});

test('sends a valid RakNet ping and parses local UDP pong', async context => {
    const server = createSocket('udp4');
    server.on('message', (message, remote) => {
        assert.equal(message.length, 33);
        assert.equal(message[0], 0x01);
        assert.equal(
            message.subarray(9, 25).toString('hex'),
            '00ffff00fefefefefdfdfdfd12345678',
        );
        assert.equal(message.readBigUInt64LE(25), 2n);

        const header = Buffer.alloc(35);
        header[0] = 0x1c;
        Buffer.from('00ffff00fefefefefdfdfdfd12345678', 'hex').copy(header, 17);
        const body = Buffer.from(
            'MCPE;UDP World;800;1.21;4;20;id;map;Survival;0;19132;19133;extra',
        );
        server.send(Buffer.concat([header, body]), remote.port, remote.address);
    });

    await new Promise(resolve => server.bind(0, '127.0.0.1', resolve));
    context.after(
        () =>
            new Promise((resolve, reject) => {
                server.close(error => (error ? reject(error) : resolve()));
            }),
    );

    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    const info = await queryRakNet('127.0.0.1', address.port, 2);

    assert.equal(info.hostName, 'UDP World');
    assert.equal(info.players, 4);
});

test('queries a local NetherNet status endpoint', async context => {
    const server = createServer(socket => {
        socket.once('data', request => {
            assert.match(request.toString(), /^GET \/v1\/join HTTP\/1\.1/);
            const body = JSON.stringify({
                name: 'Local World',
                players: 2,
                maxPlayers: 10,
                protocol: 800,
                version: '1.21',
                gameType: 1,
            });
            socket.end(
                `HTTP/1.1 200 OK\r\nContent-Length: ${Buffer.byteLength(body)}` +
                    '\r\nConnection: close\r\n\r\n' +
                    body,
            );
        });
    });

    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    context.after(
        () =>
            new Promise((resolve, reject) => {
                server.close(error => (error ? reject(error) : resolve()));
            }),
    );

    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    const info = await BedrockServerInfo.query('127.0.0.1', address.port, 2, 'nethernet');

    assert.equal(info.hostName, 'Local World');
    assert.equal(info.players, 2);
    assert.equal(info.gameMode, 'Creative');
    assert.equal(info.ipv4Port, address.port);
    assert.equal(info.ipv6Port, 0);
});

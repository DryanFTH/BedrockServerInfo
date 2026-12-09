# Bedrock Server Info

Query Minecraft Bedrock server status over RakNet or NetherNet using
JavaScript or TypeScript.

## Features

- Query servers over RakNet (UDP) or NetherNet (HTTP/HTTPS).
- Select a transport explicitly or use automatic selection.
- Return server details in an immutable `ServerInfo` object.
- Validate query arguments and report failures with an error code.

## Requirements

- Node.js 18 or later.

Queries make outbound network connections to the requested server or endpoint.
If your application accepts hosts from untrusted users, validate and restrict
those hosts to prevent server-side request forgery (SSRF).

## Install

```sh
npm install bedrock-server-info
```

## Examples

### RakNet without HTTP/HTTPS

```ts
import { BedrockServerInfo } from 'bedrock-server-info';

const info = await BedrockServerInfo.query(
    'play.example.com',
    19132,
    4,
    'raknet',
);

console.log(`${info.hostName}: ${info.players}/${info.maxPlayers}`);
```

### NetherNet without HTTP/HTTPS

Use a hostname or IP address to query the NetherNet endpoint over HTTP.

```ts
import { BedrockServerInfo } from 'bedrock-server-info';

const info = await BedrockServerInfo.query(
    'status.example.com',
    19132,
    4,
    'nethernet',
);

console.log(`${info.hostName}: ${info.players}/${info.maxPlayers}`);
```

### NetherNet with HTTPS

```ts
import { BedrockServerInfo } from 'bedrock-server-info';

const info = await BedrockServerInfo.query(
    'https://status.example.com:443',
    19132,
    4,
    'nethernet',
);

console.log(`${info.hostName}: ${info.players}/${info.maxPlayers}`);
```

## Query options

```ts
BedrockServerInfo.query(
    host,
    port = 19132,
    timeout = 4,
    transport = 'auto',
): Promise<ServerInfo>
```

| Argument    | Type                    | Default     | Description                                                          |
| ----------- | ----------------------- | ----------- | -------------------------------------------------------------------- |
| `host`      | `string`                | Required    | Hostname, IP address, or NetherNet HTTP/HTTPS URL.                   |
| `port`      | `number`                | `19132`     | Server or endpoint port. An explicit port in a URL takes precedence. |
| `timeout`   | `number`                | `4` seconds | Positive timeout value for network operations.                       |
| `transport` | `Transport \| string`   | `'auto'`    | `'auto'`, `'raknet'`, or `'nethernet'`.                              |

The URL's explicit port (`443` here) is used for the connection. When the URL
does not include a port, the `port` argument is used. NetherNet requests use the
`/v1/join` endpoint; a path and query string in the URL are retained.

### Transport selection

| Transport   | Behavior                                                                                                  |
| ----------- | --------------------------------------------------------------------------------------------------------- |
| `raknet`    | Query using RakNet over UDP.                                                                              |
| `nethernet` | Query the NetherNet status endpoint over HTTP or HTTPS.                                                   |
| `auto`      | A URL host selects NetherNet only. Other hosts try NetherNet first, then RakNet if the first query fails. |

Plain hostnames and IP addresses use HTTP for NetherNet queries. Use an
`https://` URL to query an HTTPS endpoint. In `auto` mode, a URL host does not
fall back to RakNet.

## `ServerInfo`

`BedrockServerInfo.query()` resolves to an immutable `ServerInfo` object with
these fields:

| Field             | Type                | Description                                        |
| ----------------- | ------------------- | -------------------------------------------------- |
| `host`            | `string`            | Queried hostname or address.                       |
| `port`            | `number`            | Queried server or endpoint port.                   |
| `gameName`        | `string`            | Protocol-provided game identifier.                 |
| `hostName`        | `string`            | Server name.                                       |
| `protocol`        | `number`            | Protocol version, or `0` when unavailable.         |
| `version`         | `string`            | Game version, or an empty string when unavailable. |
| `players`         | `number`            | Current player count.                              |
| `maxPlayers`      | `number`            | Maximum player count.                              |
| `serverId`        | `string \| null`    | RakNet server ID; `null` for NetherNet.            |
| `map`             | `string \| null`    | Map or level name when available.                  |
| `gameMode`        | `string \| null`    | Game mode when available.                          |
| `nintendoLimited` | `boolean \| null`   | RakNet Pong field 9 converted to a boolean; `null` for NetherNet. |
| `ipv4Port`        | `number`            | IPv4 port when available; otherwise `0`.           |
| `ipv6Port`        | `number`            | IPv6 port when available; otherwise `0`.           |
| `extra`           | `string \| null`    | Additional RakNet status data; `null` for NetherNet. |

`isFull()` returns `true` when `players >= maxPlayers`.

## Errors

Queries throw `ServerInfoException`. Use its `errorCode` property for
programmatic handling and its message for diagnostics. Other errors from the
runtime or network layer may also propagate; catch those separately if needed.

Common error codes include:

- `invalid_host`, `invalid_port`, `invalid_timeout`, `unsupported_transport`
- `query_failed` when automatic transport selection fails over both transports
- `raknet_connect_failed`, `raknet_timeout`, `raknet_invalid_pong`,
  `raknet_invalid_magic`
- `nethernet_connect_failed`, `nethernet_timeout`, `nethernet_http_error`,
  `nethernet_invalid_response`, `nethernet_invalid_url`,
  `nethernet_truncated_response`, `nethernet_response_too_large`

Lower-level errors may use additional codes. Error codes can differ between
transports.

## Development and tests

Run commands from this package directory:

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm typecheck
pnpm test
pnpm format:check
```

`pnpm test` builds the package and runs its Node.js test suite. Tests use local
mock servers and do not require a public Bedrock server.

## Contributing

1. Fork the repository and create a focused branch.
2. Make changes to the JavaScript/TypeScript package.
3. Add or update tests for behavior changes, and update this README when public
   usage or supported options change.
4. Run the package checks above.
5. Open a pull request with a concise summary, behavior changes, and checks run.

Use Conventional Commits for commit messages, for example:

```text
feat(js): add query option
fix(js): handle invalid NetherNet response
docs: clarify transport selection
```

## License

The package metadata declares the MIT license.

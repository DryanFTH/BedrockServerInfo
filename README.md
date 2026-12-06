# Bedrock Server Info

Query Minecraft Bedrock server status over RakNet or NetherNet. This monorepo
provides JavaScript/TypeScript and PHP packages with matching query options and
server information fields.

This project started as a personal convenience tool: its class-based API makes
server values easy to access by name instead of reading positional or
associative arrays directly, especially in PHP. JavaScript/TypeScript and PHP
are the only languages currently included because they are the languages I use.
Contributions that add support for other languages are welcome.

## Features

- Query servers over RakNet (UDP) or NetherNet (HTTP/HTTPS).
- Select a transport explicitly or use automatic selection.
- Return server details in an immutable `ServerInfo` object.
- Validate query arguments and report failures with an error code.
- Use either language package independently.

## Requirements

| Package               | Runtime requirement |
| --------------------- | ------------------- |
| JavaScript/TypeScript | Node.js 18 or later |
| PHP                   | PHP 8.1 or later    |

Queries make outbound network connections to the requested server or endpoint.
If your application accepts hosts from untrusted users, validate and restrict
those hosts to prevent server-side request forgery (SSRF).

## Install

### JavaScript / TypeScript

```sh
npm install bedrock-server-info
```

### PHP

```sh
composer require dryanfth/bedrock-server-info
```

## Usage

### JavaScript / TypeScript

```js
import { BedrockServerInfo } from "bedrock-server-info";

try {
  const info = await BedrockServerInfo.query("play.example.com");

  console.log(`${info.hostName}: ${info.players}/${info.maxPlayers}`);
  console.log(`Full: ${info.isFull()}`);
} catch (error) {
  console.error(error);
}
```

### PHP

```php
<?php

use Dryanfth\BedrockServerInfo\BedrockServerInfo;
use Dryanfth\BedrockServerInfo\ServerInfoException;

try {
    $info = BedrockServerInfo::query('play.example.com');

    echo $info->hostName . ': ' . $info->players . '/' . $info->maxPlayers;
    echo PHP_EOL . 'Full: ' . ($info->isFull() ? 'yes' : 'no');
} catch (ServerInfoException $error) {
    fprintf(STDERR, "Query failed [%s]: %s\n", $error->errorCode, $error->getMessage());
}
```

## Query options

Both packages expose the same query arguments:

| Argument    | Default     | Description                                                          |
| ----------- | ----------- | -------------------------------------------------------------------- |
| `host`      | Required    | Hostname, IP address, or NetherNet HTTP/HTTPS URL.                   |
| `port`      | `19132`     | Server or endpoint port. An explicit port in a URL takes precedence. |
| `timeout`   | `4` seconds | Positive timeout value for network operations.                       |
| `transport` | `'auto'`    | `'auto'`, `'raknet'`, or `'nethernet'`.                              |

JavaScript/TypeScript signature:

```ts
BedrockServerInfo.query(
  host,
  (port = 19132),
  (timeout = 4),
  (transport = "auto"),
);
```

PHP signature:

```php
BedrockServerInfo::query(
    string $host,
    int $port = 19132,
    float $timeout = 4.0,
    string $transport = 'auto'
): ServerInfo
```

For example, specify the endpoint port when querying a NetherNet URL that does
not use port `19132`:

```js
const info = await BedrockServerInfo.query(
  "https://status.example.com:443",
  19132,
  4,
  "nethernet",
);
```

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

Both packages return an immutable `ServerInfo` object with these fields:

| Field             | Type                         | Description                                        |
| ----------------- | ---------------------------- | -------------------------------------------------- |
| `host`            | `string`                     | Queried hostname or address.                       |
| `port`            | `number` / `int`             | Queried server or endpoint port.                   |
| `gameName`        | `string`                     | Protocol-provided game identifier.                 |
| `hostName`        | `string`                     | Server name.                                       |
| `protocol`        | `number` / `int`             | Protocol version, or `0` when unavailable.         |
| `version`         | `string`                     | Game version, or an empty string when unavailable. |
| `players`         | `number` / `int`             | Current player count.                              |
| `maxPlayers`      | `number` / `int`             | Maximum player count.                              |
| `serverId`        | `string \| null` / `?string` | Server ID when provided by the transport.          |
| `map`             | `string \| null` / `?string` | Map or level name when available.                  |
| `gameMode`        | `string \| null` / `?string` | Game mode when available.                          |
| `nintendoLimited` | `boolean \| null` / `?bool`  | Nintendo limitation flag when provided.            |
| `ipv4Port`        | `number` / `int`             | IPv4 port when available; otherwise `0`.           |
| `ipv6Port`        | `number` / `int`             | IPv6 port when available; otherwise `0`.           |
| `extra`           | `string \| null` / `?string` | Additional status data when provided.              |

The JavaScript/TypeScript and PHP types are shown together for nullable fields.
`isFull()` returns `true` when `players >= maxPlayers`.

## Errors

Queries throw `ServerInfoException`. Use its `errorCode` property for
programmatic handling and its message for diagnostics.
Other errors from the runtime or network layer may also propagate; catch those
separately if needed.

Common error codes include:

- `invalid_host`, `invalid_port`, `invalid_timeout`, `unsupported_transport`
- `query_failed` when automatic transport selection fails over both transports
- `raknet_connect_failed`, `raknet_timeout`, `raknet_invalid_pong`,
  `raknet_invalid_magic`
- `nethernet_connect_failed`, `nethernet_timeout`, `nethernet_http_error`,
  `nethernet_invalid_response`, `nethernet_invalid_url`,
  `nethernet_truncated_response`, `nethernet_response_too_large`

Lower-level errors may use additional codes. Error codes can differ between
transports and language implementations.

## Repository layout

```text
.
├── composer.json
└── packages
    ├── js
    │   ├── package.json
    │   ├── pnpm-lock.yaml
    │   ├── src
    │   └── tests
    └── php
        ├── src
        └── tests
```

The JavaScript package builds TypeScript from `packages/js/src` into the
generated `packages/js/dist` directory. The PHP package autoloads its classes
with the `Dryanfth\BedrockServerInfo\` namespace.

## Development and tests

Run JavaScript commands from `packages/js`:

```sh
cd packages/js
pnpm install --frozen-lockfile
pnpm build
pnpm typecheck
pnpm test
pnpm format:check
```

`pnpm test` builds the package and runs its Node.js test suite. The tests use
local mock servers; they do not require a public Bedrock server.

Run PHP scripts from the repository root:

```sh
composer test
composer check
```

`composer check` runs the PHP test script and validates the root Composer
manifest. Current PHP test setup has two limitations to account for when
contributing:

- `packages/php/tests/query-guards.php` expects
  `packages/php/vendor/autoload.php`, a path ignored by Git. The root
  `composer.json` maps autoloading from the repository root, so ensure the test
  bootstrap and autoloader location agree on a clean checkout.

## Contributing

This project references these repositories for protocol and data handling:

- [rodssmp/libpmquery](https://github.com/rodssmp/libpmquery)
- [jasonw4331/libpmquery](https://github.com/jasonw4331/libpmquery)

1. Fork the repository and create a focused branch.
2. Make changes in the relevant package, or propose a package for another
   language. New language implementations are welcome; keep public fields and
   behavior consistent across implementations where applicable.
3. Add or update tests for behavior changes, and update this README when public
   usage or supported options change.
4. Run the checks for the package you changed. Note the PHP test limitations
   above when reporting test results.
5. Open a pull request with a concise summary, behavior changes, and checks run.

Use Conventional Commits for commit messages, for example:

```text
feat(js): add query option
fix(php): handle invalid NetherNet response
docs: clarify transport selection
```

## License

The package metadata declares the MIT license.

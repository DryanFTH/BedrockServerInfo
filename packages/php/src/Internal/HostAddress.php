<?php

declare(strict_types=1);

namespace Dryanfth\BedrockServerInfo\Internal;

use Dryanfth\BedrockServerInfo\ServerInfoException;

final class HostAddress
{
    public static function stripBrackets(string $host): string
    {
        $host = trim($host);

        if (strlen($host) > 1 && $host[0] === '[' && str_ends_with($host, ']')) {
            return substr($host, 1, -1);
        }

        return $host;
    }

    public static function format(string $host): string
    {
        $host = trim($host);

        if (strlen($host) > 1 && $host[0] === '[' && str_ends_with($host, ']')) {
            return $host;
        }

        if (str_contains($host, ':')) {
            return '[' . $host . ']';
        }

        return $host;
    }

    /**
     * @return array{0: int, 1: int} IPv4 port then IPv6 port, zero when absent
     */
    public static function resolvePorts(string $host, int $port): array
    {
        $host = self::stripBrackets($host);

        if (filter_var($host, FILTER_VALIDATE_IP, FILTER_FLAG_IPV4) !== false) {
            return [$port, 0];
        }

        if (filter_var($host, FILTER_VALIDATE_IP, FILTER_FLAG_IPV6) !== false) {
            return [0, $port];
        }

        [$hasIpv4, $hasIpv6] = self::resolveFamilies($host);

        return [$hasIpv4 ? $port : 0, $hasIpv6 ? $port : 0];
    }

    /**
     * @return array{0: bool, 1: bool} IPv4 present then IPv6 present
     */
    private static function resolveFamilies(string $host): array
    {
        $hasSocketLookup = function_exists('socket_addrinfo_lookup')
            && function_exists('socket_addrinfo_explain')
            && defined('AF_INET')
            && defined('AF_INET6');

        if ($hasSocketLookup) {
            return self::resolveFamiliesWithSockets($host);
        }

        return self::resolveFamiliesWithDns($host);
    }

    /**
     * @return array{0: bool, 1: bool}
     */
    private static function resolveFamiliesWithSockets(string $host): array
    {
        $family = defined('AF_UNSPEC') ? constant('AF_UNSPEC') : 0;

        $addresses = @socket_addrinfo_lookup($host, null, [
            'ai_family' => $family,
            'ai_socktype' => SOCK_STREAM,
        ]);

        if (!is_array($addresses)) {
            return [false, false];
        }

        $hasIpv4 = false;
        $hasIpv6 = false;

        foreach ($addresses as $addressInfo) {
            $details = @socket_addrinfo_explain($addressInfo);

            if (!is_array($details) || !isset($details['ai_family'])) {
                continue;
            }

            if ($details['ai_family'] === AF_INET) {
                $hasIpv4 = true;
            } elseif ($details['ai_family'] === AF_INET6) {
                $hasIpv6 = true;
            }
        }

        return [$hasIpv4, $hasIpv6];
    }

    /**
     * @return array{0: bool, 1: bool}
     */
    private static function resolveFamiliesWithDns(string $host): array
    {
        $addresses = @gethostbynamel($host);
        $hasIpv4 = is_array($addresses) && $addresses !== [];

        $hasIpv6 = false;
        if (function_exists('dns_get_record') && defined('DNS_AAAA')) {
            $records = @dns_get_record($host, DNS_AAAA);
            $hasIpv6 = is_array($records) && $records !== [];
        }

        return [$hasIpv4, $hasIpv6];
    }
}

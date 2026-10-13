#!/bin/sh
# Pin host.docker.internal to its IPv4 address in the nginx config, at every container start.
#
# compose maps host.docker.internal via `host-gateway`, which on an IPv6-enabled Docker writes
# both an IPv4 and an IPv6 entry to /etc/hosts. nginx resolves both, the IPv6 address is not
# routable from the container ("Network unreachable"), and each failed connect marks that
# backend down — so requests intermittently got 502 "no live upstreams". Proxying to the IPv4
# address removes the bad peer entirely.
#
# Renders from the pristine template on each start, so a changed host-gateway address is
# picked up on restart. Runs under the nginx image's `set -e` entrypoint: failing here stops
# the container instead of serving 502s.
set -eu

template=/etc/nginx/cofiswarm/default.conf.in
conf=/etc/nginx/conf.d/default.conf
host=host.docker.internal

ip="$(getent ahostsv4 "$host" | awk 'NR==1 {print $1}')"
if [ -z "$ip" ]; then
    echo "$0: ERROR: no IPv4 address for $host (is extra_hosts host-gateway set?)" >&2
    exit 1
fi

sed "s|http://${host}:|http://${ip}:|g" "$template" > "$conf"
echo "$0: proxying backends via $host -> $ip (IPv4)"

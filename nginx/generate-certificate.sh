#!/bin/sh

set -eu

tls_dir=/etc/nginx/tls
certificate="$tls_dir/teamroom.crt"
private_key="$tls_dir/teamroom.key"

mkdir -p "$tls_dir"

if [ ! -s "$certificate" ] || [ ! -s "$private_key" ]; then
  echo "Generating the local TeamRoom HTTPS certificate..."
  umask 077

  openssl req \
    -x509 \
    -nodes \
    -newkey rsa:2048 \
    -sha256 \
    -days 365 \
    -keyout "$private_key" \
    -out "$certificate" \
    -subj "/CN=localhost" \
    -addext "subjectAltName=DNS:localhost,IP:127.0.0.1"

  chmod 600 "$private_key"
  chmod 644 "$certificate"
fi

#!/bin/sh
# The build context contains only the OCR service, never any certificates or project data.
set -eu
umask 077
cd "$(dirname "$0")/.."
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
case "${1:-}" in
  image)
    cp scripts/ocr-service.py "$work/"
    docker build -t openhealth-local/ocr:1 -f - "$work" <<'DOCKER'
FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends python3 poppler-utils tesseract-ocr tesseract-ocr-deu && rm -rf /var/lib/apt/lists/*
COPY --chmod=0444 ocr-service.py /ocr.py
USER 65534:65534
CMD ["python3", "-I", "-B", "/ocr.py"]
DOCKER
    ;;
  credentials)
    output=${2:-openhealth-ops/ocr}
    mkdir -p "$(dirname "$output")"
    mkdir -m 700 "$output"
    # This CA signs only the pair of certificates below, then ceases to exist.
    openssl req -new -x509 -newkey rsa:3072 -nodes -days 366 -subj '/CN=OpenHealth OCR' \
      -addext 'basicConstraints=critical,CA:TRUE' -addext 'keyUsage=critical,keyCertSign,cRLSign' \
      -keyout "$work/ca.key" -out "$output/ca.crt" 2>"$work/openssl"
    for role in service app; do
      if [ "$role" = service ]; then purpose=serverAuth; name=ocr; else purpose=clientAuth; name=app; fi
      printf '%s\n' 'basicConstraints=critical,CA:FALSE' 'keyUsage=critical,digitalSignature,keyEncipherment' \
        "extendedKeyUsage=$purpose" "subjectAltName=DNS:$name" >"$work/usage"
      openssl req -new -newkey rsa:3072 -nodes -subj "/CN=$name" -out "$work/request" \
        -keyout "$output/$role.key" 2>"$work/openssl"
      openssl x509 -req -days 365 -in "$work/request" -CA "$output/ca.crt" -CAkey "$work/ca.key" \
        -set_serial "0x$(openssl rand -hex 16)" -extfile "$work/usage" -out "$output/$role.crt"
    done
    # Compose bind mounts each individual secret to a different unprivileged user.
    # Host access stays limited by the private parent directory.
    chmod 444 "$output"/*.key "$output"/*.crt
    ;;
  *) echo 'Usage: sh scripts/ocr-container.sh image | credentials [new-directory]' >&2; exit 1 ;;
esac

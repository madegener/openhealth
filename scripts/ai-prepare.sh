#!/bin/sh
# Explicit online preparation, independent of .env, Compose, practice data
# and application networks. Only public model files persist in these volumes.
set -eu
model=${1:-qwen2.5:1.5b}
case "$model" in
  *cloud*|*[!a-z0-9._:-]*|-*|*:*:*) echo "Bitte einen lokalen Ollama-Modellnamen angeben." >&2; exit 2 ;;
esac
case "$(docker version --format '{{.Server.Arch}}')" in
  arm64) digest=63e81983c9f8c020c7d89cd8c28627b9d8c94a1f1499df7eaf30ab402feb592f ;;
  amd64) digest=ba20e7f051144ad33f17c203fef171026da4e647a520bb82f8370866162eed3e ;;
  *) echo "Für diese Docker-Architektur ist kein Whisper-Image hinterlegt." >&2; exit 2 ;;
esac
whisper="ghcr.io/ggml-org/whisper.cpp@sha256:$digest"
ollama="ollama/ollama@sha256:d7edb5650ebf7affccf385e66c64dd65c73bb4d49b8d56f9d1250f5873ffcc06"

docker pull "$whisper"
docker volume create openhealth-ai-whisper-v1 >/dev/null
docker run --rm --entrypoint /bin/sh -v openhealth-ai-whisper-v1:/models "$whisper" -ec '
  cd /models
  digest=be07e048e1e599ad46341c8d2a135645097a538221678b7acdd1b1919c6e1b21
  check() { printf "%s  %s\n" "$digest" "$1" | sha256sum -c -; }
  if [ -f ggml-tiny.bin ] && check ggml-tiny.bin; then exit 0; fi
  tmp=$(mktemp /models/.download.XXXXXX)
  trap "rm -f -- $tmp" EXIT
  curl -fsSL --retry 3 --proto "=https" --proto-redir "=https" \
    https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-tiny.bin -o "$tmp"
  check "$tmp"
  chmod 644 "$tmp"
  mv "$tmp" ggml-tiny.bin
'
docker tag "$whisper" openhealth-local/whisper-cpp:cpu-20261215

docker pull "$ollama"
docker volume create openhealth-ai-ollama-v1 >/dev/null
docker run --rm --entrypoint /bin/sh -v openhealth-ai-ollama-v1:/models \
  -e OLLAMA_MODELS=/models -e OLLAMA_NO_CLOUD=1 -e OLLAMA_HOST=127.0.0.1:11434 \
  -e OLLAMA_NOPRUNE=1 -e "MODEL=$model" "$ollama" -ec '
  ollama serve >/dev/null 2>&1 &
  pid=$!
  trap "kill $pid 2>/dev/null || true" EXIT
  n=0
  until ollama list >/dev/null 2>&1; do
    n=$((n+1))
    if [ "$n" -gt 40 ]; then echo "Ollama startet nicht." >&2; exit 1; fi
    sleep 1
  done
  ollama pull "$MODEL"
  ollama show "$MODEL" >/dev/null
  chmod -R a+rX /models
'
docker tag "$ollama" openhealth-local/ollama:0.40.22
echo "Modelle vorbereitet. Ollama-Modell $model, Whisper multilingual tiny."

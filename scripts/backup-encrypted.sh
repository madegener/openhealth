#!/usr/bin/env bash
set -euo pipefail
[[ $# == 0 ]] || { echo "Aufruf: $0" >&2; exit 2; }
source "$(dirname "$0")/encrypted-common.sh"
prepare_target
dump_pair

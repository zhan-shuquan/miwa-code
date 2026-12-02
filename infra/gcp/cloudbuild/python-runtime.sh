#!/usr/bin/env bash
# Cloud SDK images ship bundled Python without a system python3 on PATH.
# Resolve the interpreter from gcloud instead of depending on its install path.
AIONE_DEPLOY_PYTHON="$(gcloud info --format='value(basic.python_location)')"
if [[ -z "$AIONE_DEPLOY_PYTHON" || ! -x "$AIONE_DEPLOY_PYTHON" ]]; then
  echo '[AIONE][STOP] Cloud SDK Python interpreter is unavailable.' >&2
  exit 21
fi
"$AIONE_DEPLOY_PYTHON" -c 'import json, sys; assert sys.version_info.major == 3'

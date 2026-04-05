#!/bin/bash
cd "$(dirname "$0")"
PY=/usr/local/Caskroom/miniconda/base/bin/python3
$PY -m pip install -q -r requirements.txt
$PY -m uvicorn main:app --host 0.0.0.0 --port 8000 --reload

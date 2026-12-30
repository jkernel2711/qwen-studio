#!/bin/bash
# Starts Qwen Studio and opens it in your browser.
cd "$(dirname "$0")" || exit 1
export PATH="$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
command -v python3 >/dev/null || { read -r -p "Python 3.9 or newer is needed: https://www.python.org/downloads/  Press Return to close."; exit 1; }
if command -v ollama >/dev/null; then
  curl -s -m 2 -o /dev/null http://127.0.0.1:11434/api/version || { echo "Starting Ollama..."; nohup ollama serve >/dev/null 2>&1 & sleep 3; }
else echo "Ollama is not installed yet. Get it from https://ollama.com"; fi
(sleep 1.5; open "http://127.0.0.1:7700") &
python3 server.py || read -r -p "Press Return to close."

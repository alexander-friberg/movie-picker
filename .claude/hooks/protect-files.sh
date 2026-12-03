#!/usr/bin/env bash
# Blocks Read/Edit/Write on secrets: .env files, Terraform state, SSH keys.
INPUT=$(cat)
FILE_PATH=$(echo "$INPUT" | jq -r '.tool_input.file_path // empty')
[ -z "$FILE_PATH" ] && exit 0

BASENAME=$(basename "$FILE_PATH")
case "$BASENAME" in
  .env.example) exit 0 ;;
  .env|.env.*|*.tfstate|*.tfstate.*|id_rsa*|id_ed25519*|*.pem)
    echo "Blocked: $FILE_PATH is a protected secret file. Ask Alex for the value instead." >&2
    exit 2
    ;;
esac
exit 0

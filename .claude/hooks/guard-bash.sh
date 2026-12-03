#!/usr/bin/env bash
# Blocks shell commands that touch secrets or change Git history / AWS resources.
INPUT=$(cat)
CMD=$(echo "$INPUT" | jq -r '.tool_input.command // empty')
[ -z "$CMD" ] && exit 0

block() {
  echo "Blocked: $1" >&2
  exit 2
}

# Secrets: .env files (but .env.example is fine), Terraform state, SSH keys
CMD_WITHOUT_EXAMPLE=$(echo "$CMD" | sed 's/\.env\.example//g')
if echo "$CMD_WITHOUT_EXAMPLE" | grep -Eq '\.env([^a-zA-Z0-9_-]|$)'; then
  block "commands may not touch .env files. Ask Alex for the value."
fi
echo "$CMD" | grep -Eq '\.tfstate|id_rsa|id_ed25519|\.pem' && block "commands may not touch Terraform state or keys."

# Git history: Alex commits, pushes and merges himself
echo "$CMD" | grep -Eq '\bgit\s+(commit|push|merge|rebase|reset\s+--hard)\b' && block "only Alex commits, pushes, merges or resets. Stage with git add and suggest a commit message."

# AWS resources
echo "$CMD" | grep -Eq '\bterraform\s+(apply|destroy)\b' && block "terraform apply/destroy is run by Alex only."

exit 0

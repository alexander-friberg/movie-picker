#!/usr/bin/env bash
# After an edit: Prettier on the file, then ESLint --fix on TS/JS files.
# Remaining ESLint errors are fed back to Claude (exit 2) so it fixes them.
INPUT=$(cat)
FILE_PATH=$(echo "$INPUT" | jq -r '.tool_input.file_path // empty')
[ -z "$FILE_PATH" ] || [ ! -f "$FILE_PATH" ] && exit 0
cd "$CLAUDE_PROJECT_DIR" || exit 0

# Skip until the project has its dependencies installed
[ -d node_modules ] || exit 0

bunx prettier --write --ignore-unknown "$FILE_PATH" >/dev/null 2>&1

case "$FILE_PATH" in
  *.ts|*.tsx|*.js|*.jsx|*.mjs)
    if ! OUT=$(bunx eslint --fix "$FILE_PATH" 2>&1); then
      echo "ESLint still reports problems in $FILE_PATH:" >&2
      echo "$OUT" >&2
      exit 2
    fi
    ;;
esac
exit 0

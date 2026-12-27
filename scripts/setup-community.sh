#!/usr/bin/env bash
#
# setup-community.sh — prepare a Community Edition checkout for build/dev.
#
# The private modules (packages/ai, packages/internal, packages/payments, cloud)
# live in separate private submodules that community contributors cannot clone.
# This script materializes minimal stubs so `bun install`, `bun run dev`, and the
# production build all resolve those imports. It is the single source of truth for
# the stubs — Dockerfile.community and the community CI workflow call it too.
#
# Safe to re-run: it only writes stubs when the real submodule content is absent.
#
# Usage:
#   git clone https://github.com/Cosmic-LMS/cosmic-lms.git   # WITHOUT --recurse-submodules
#   cd cosmic-lms
#   ./scripts/setup-community.sh
#   bun install

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

# --- packages/ai ------------------------------------------------------------
# Stub only when the real module is not checked out (no source api.ts present).
if [ ! -f packages/ai/web/api.ts ] || [ ! -d packages/ai/src ]; then
  echo "→ stubbing packages/ai"
  mkdir -p packages/ai/web/components packages/ai/messages/en packages/ai/messages/ru
  echo '{"name":"@cosmic/ai","version":"0.0.1","private":true}' > packages/ai/package.json
  cat > packages/ai/web/api.ts <<'EOF'
const asyncNoop = async (..._args: any[]) => {}
export type InaccessibleLink = { url: string; reason?: string }
export const createAiApi = (..._args: any[]) => ({
  checkAiEnabled: async (..._args: any[]): Promise<boolean> => false,
  streamPrecheck: asyncNoop,
  getTutorConversations: async (..._args: any[]): Promise<any[]> => [],
  getTutorConversation: async (..._args: any[]): Promise<any> => null,
  streamTutorChat: asyncNoop,
  indexCourse: asyncNoop,
  getSubtitleUrl: async (..._args: any[]): Promise<string | null> => null,
  submitTutorFeedback: async (..._args: any[]): Promise<{ success: boolean; feedback: string | null }> => ({ success: false, feedback: null }),
  getTutorStats: async (..._args: any[]): Promise<{ weekly: any[]; reasons: any[] }> => ({ weekly: [], reasons: [] }),
})
EOF
  echo 'export const TutorInboxTable = (..._args: any[]) => null' > packages/ai/web/components/TutorInboxTable.tsx
  echo 'export const AiTab = null' > packages/ai/web/components/AiTab.tsx
  for f in ai assignments tutor projects; do
    echo '{}' > "packages/ai/messages/en/$f.json"
    echo '{}' > "packages/ai/messages/ru/$f.json"
  done
else
  echo "→ packages/ai present, skipping stub"
fi

# --- packages/internal ------------------------------------------------------
# Workspace needs a package.json so resolution succeeds; missing web/ and
# messages/ folders are auto-aliased to empty stubs by next.config.js. TypeScript
# still needs the message JSONs to exist for static import resolution.
if [ ! -f packages/internal/src/manifest.ts ]; then
  echo "→ stubbing packages/internal"
  mkdir -p packages/internal/web packages/internal/messages/en packages/internal/messages/ru
  echo '{"name":"@cosmic/internal","version":"0.0.1","private":true}' > packages/internal/package.json
  printf 'export async function initInternalPlugin(_?: any): Promise<void> {}\nexport async function getInternalMessages(_?: any): Promise<Record<string, unknown>> { return {} }\n' > packages/internal/web/init.ts
  echo '{}' > packages/internal/messages/en/index.json
  echo '{}' > packages/internal/messages/ru/index.json
else
  echo "→ packages/internal present, skipping stub"
fi

echo "✅ Community stubs ready."

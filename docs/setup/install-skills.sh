#!/usr/bin/env bash
# Installs the Claude Code skills and the Playwright MCP server for this project.
# Run from the project root:  bash docs/setup/install-skills.sh
# Anything already installed is skipped, so it is safe to run again.

FAILED=()
SKIPPED=()
INSTALLED=()

is_installed () {
  [ -f ".claude/skills/$1/SKILL.md" ] || [ -f ".agents/skills/$1/SKILL.md" ]
}

install () {
  echo ""
  if is_installed "$2"; then
    echo ">>> SKIP (already installed): $2"
    SKIPPED+=("$2")
    return
  fi
  echo ">>> Installing: $2  (from $1)"
  if npx -y skills add "$1" --skill "$2" --agent claude-code -y; then
    INSTALLED+=("$2")
  else
    FAILED+=("$1 --skill $2")
  fi
}

# UI/UX and frontend design
install anthropics/skills frontend-design
install pbakaus/impeccable impeccable
install leonxlnx/taste-skill design-taste-frontend
install vercel-labs/agent-skills web-design-guidelines
install nextlevelbuilder/ui-ux-pro-max-skill ui-ux-pro-max
install davila7/claude-code-templates ui-design-system

# React / Next.js
install vercel-labs/agent-skills vercel-react-best-practices
install vercel-labs/agent-skills vercel-composition-patterns
install davila7/claude-code-templates senior-frontend

# Backend and architecture
install davila7/claude-code-templates senior-backend
install davila7/claude-code-templates senior-architect

# Database (Supabase)
install supabase/agent-skills supabase
install supabase/agent-skills supabase-postgres-best-practices

# Quality and security
install mattpocock/skills code-review
install obra/superpowers systematic-debugging
install davila7/claude-code-templates vulnerability-scanner

# Playwright MCP (real-browser checks)
echo ""
if claude mcp get playwright > /dev/null 2>&1; then
  echo ">>> SKIP (already added): playwright mcp"
  SKIPPED+=("playwright mcp")
else
  echo ">>> Adding Playwright MCP"
  if claude mcp add playwright npx @playwright/mcp@latest; then
    INSTALLED+=("playwright mcp")
  else
    FAILED+=("playwright mcp")
  fi
fi

echo ""
echo "=== INSTALLED (${#INSTALLED[@]}) ==="; printf '  %s\n' "${INSTALLED[@]}"
echo "=== SKIPPED (${#SKIPPED[@]}) ===";     printf '  %s\n' "${SKIPPED[@]}"
echo "=== FAILED (${#FAILED[@]}) ===";       printf '  %s\n' "${FAILED[@]}"

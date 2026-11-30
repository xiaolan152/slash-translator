# Slash Command Translator (`slash-translator`)

[简体中文](./README.md) · **English**

When typing `/` in Google Antigravity, command descriptions come from installed plugin skills, global skills, workspace skills, legacy workflows, and built-in skills—often resulting in a mix of languages. `slash-translator` automatically unifies those descriptions into your preferred language with a pinned top-bar language switcher, lossless YAML frontmatter backup/restore, and multi-engine translation.

---

## Key Features

- **Pinned Top-of-Panel Language Switcher**: One-click pills at the very top of the visual panel (`简体中文`, `繁體中文`, `English`, `日本語`, `한국어`) plus dropdown support for `Español`, `Français`, `Deutsch`, `Русский`, `Português`, and custom BCP-47 tags. Panel UI automatically follows your selected target language.
- **Source-Based Translation & Instant Multi-Language Cache**: Always translates from the backed-up original description (never double-translating across languages). Switching back to a command's native language restores the exact original bytes; switching between previously translated languages hits local cache in milliseconds.
- **Surgical YAML Frontmatter Patcher**: Modifies only the `description` span in `SKILL.md` / `workflows/*.md`, preserving all other keys, comments, UTF-8 BOM, CRLF/LF endings, and Markdown body byte-for-byte with mandatory `yaml.parse` round-trip verification.
- **Optional Compact Menu & Summarize Modes + Custom Prompt**:
  - **Compact Menu Mode** (off by default): Prefixes each description with a 4–8 char core label so truncated `/` skill rows without hover tooltips are readable at a glance.
  - **Summarize Mode** (off by default): Distills verbose skill descriptions into 1–3 crisp, easy-to-understand sentences.
  - **Editable Prompt**: Customize the LLM/AI prompt with `{{language}}` and `{{code}}` placeholders and restore defaults anytime.
- **Hybrid Translation Engine**:
  - **Keyless Auto**: Batched Google → Bing → MyMemory fallback chain with proxy support.
  - **Optional LLM APIs**: Gemini API or any OpenAI-compatible endpoint (DeepSeek, SiliconFlow, local Ollama).
  - **Antigravity Chat AI Refine (Zero API Key)**: Send pending commands directly to your current Antigravity chat for high-quality translation and safe write-back.
- **Background Auto-Sync**: Lightweight Sidecar watcher (2s debounce + periodic reconcile) auto-translates newly installed/updated plugins, paired with a fast `SessionStart` hook for workspace discovery and offline cache restoration.

---

## Installation

### Option 1: Install via Antigravity Chat

No manual downloads or terminal commands needed—simply paste this message into any Antigravity chat:

> Please install the Antigravity plugin `slash-translator` for me: download the latest prebuilt archive from `https://github.com/xiaolan152/slash-translator/releases/latest/download/slash-translator.tar.gz`, verify its SHA-256 against `slash-translator.tar.gz.sha256`, and extract it into `~/.gemini/config/plugins/slash-translator/` (with `plugin.json` at the root; do not edit `config.json`). When done, give me the `[Slash Command Translator](customization://slash-translator)` management link.

### Option 2: AGY Market (Recommended)
Search for **`slash-translator`** in AGY Market, or click **Add URL** and paste this repository's GitHub URL.

### Option 3: Prebuilt GitHub Release Tarball
1. Download `slash-translator.tar.gz` from the **Releases** page.
2. Extract it into `~/.gemini/config/plugins/slash-translator/` (with `plugin.json` at the root).
3. Antigravity loads the plugin automatically—no `npm install` or restart required.

### Option 4: Build from Source (Developers)
Requires Node.js `>= 22.0.0`.

```bash
git clone https://github.com/xiaolan152/slash-translator.git
cd slash-translator
npm install
npm run typecheck
npm test
npm run deploy
```

---

## Data & Safety

Backups, multi-language cache, settings, and activity logs are stored atomically in `~/.gemini/data/slash-translator`, completely separate from target plugin directories. Click **Restore All** anytime to revert modified `SKILL.md` files byte-for-byte.

---

## License

[MIT](./LICENSE)

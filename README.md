# 命令提示翻译 · Slash Command Translator (`slash-translator`)

**简体中文** · [English](./README.en.md)

在 Google Antigravity 中输入 `/` 呼出斜杠命令时，各插件技能、全局技能、工作区技能与内置技能的提示文案往往混杂中英等多种语言。`slash-translator` 自动将它们统一翻译为目标语言，并提供置顶多语言快捷切换、菜单精简短标签、清晰总结模式、无损备份与字节级一键还原。

---

## 核心特性

- **面板最顶部多语言一键瞬切**：可视化管理面板（左侧全局导航 + 右侧辅助面板）最开头置顶 `简体中文` / `繁體中文` / `English` / `日本語` / `한국어` 快捷胶囊，并支持 `Español`、`Français`、`Deutsch`、`Русский`、`Português` 及自定义 BCP-47 代码；面板 UI 默认跟随目标语言自动切换。
- **始终基于原文翻译 & 多语缓存零消耗切换**：每次切换目标语言都以备份的原始文案为源（绝不二次转译劣化）；目标语言与原文一致时自动还原原文；按 `(originalHash, targetLanguage, style, mode)` 独立缓存，来回切语言毫秒生效。
- **无损 YAML Frontmatter 外科改写**：仅修改 `SKILL.md` / `workflows/*.md` 的 `description` 行区间，原样保留其余字段、注释、BOM、CRLF/LF 与 Markdown 正文，写入前执行 `yaml.parse` 往返校验，支持 100% 字节级一键还原。
- **精细化提示词与两种增强开关（默认关闭）**：
  - **菜单精简（短标签前置）**：在开头生成 4–8 字核心标签（如 `【无障碍审计】`），解决 Antigravity 客户端 `skill` 类 `/` 菜单单行截断且无悬停气泡时看不清用途的问题；
  - **总结命令提示**：将冗长英文说明提炼为 1–3 句清晰易懂的大白话；
  - **自定义翻译提示词**：支持在设置中自由修改提示词（支持 `{{language}}` / `{{code}}` 占位符）并随时一键还原默认提示词。
- **混合翻译引擎**：
  - **免 Key 自动模式**：内置 Google 批量通道 → Bing → MyMemory 多级自动回退，自动识别代理；
  - **自定义 LLM API**：可选 Gemini API 或任意 OpenAI 兼容接口（DeepSeek / SiliconFlow / 本地 Ollama）；
  - **Antigravity 对话 AI 精翻（零外部 Key）**：点击面板「AI 精翻」或输入 `/slash-translator`，直接调用当前对话模型高质量精翻并安全写回。
- **后台实时自动同步**：Sidecar 后台监听器（2 秒防抖 + 定时巡检）自动翻译新安装或更新的插件；`SessionStart` Hook 自动登记工作区技能并离线秒恢复被客户端更新重置的内置技能。

---

## 安装方式

### 方式一：Antigravity 对话安装

无需手动下载或敲命令，直接在 Antigravity 对话框中把下面这句话发给 AI 即可自动完成安装与校验：

> 请帮我安装 Antigravity 插件 `slash-translator`：从 `https://github.com/xiaolan152/slash-translator/releases/latest/download/slash-translator.tar.gz` 下载最新预构建包（并对照同目录下的 `slash-translator.tar.gz.sha256` 校验 SHA-256），解压到 `~/.gemini/config/plugins/slash-translator/`（确保 `plugin.json` 直接位于该目录根下，不要修改 `config.json`）。安装完成后给我一个 `[命令提示翻译](customization://slash-translator)` 管理链接。

### 方式二：通过 AGY Market 一键安装（推荐）
1. 在 AGY Market 市场搜索 **「命令提示翻译」** 或 **`slash-translator`** 直接安装；
2. 或点击 AGY Market 顶栏 **「链接添加」**，粘贴本仓库的 GitHub 链接即可预检并安装。

### 方式三：手动下载 GitHub Release 压缩包安装
1. 前往本仓库 **Releases** 页面下载 `slash-translator.tar.gz`；
2. 解压至全局插件目录 `~/.gemini/config/plugins/slash-translator/`（确保 `plugin.json` 直接位于该目录根下）；
3. Antigravity 会自动发现并加载插件，无需重启或 `npm install`。

### 方式四：从源码构建部署（开发者）
> 环境要求：Node.js `>= 22.0.0`

```bash
git clone https://github.com/xiaolan152/slash-translator.git
cd slash-translator
npm install
npm run typecheck
npm test
npm run deploy
```

---

## 使用说明

1. 在 Antigravity **左侧导航栏**或**右侧辅助面板 `+` 菜单**打开 **「命令翻译」**；
2. 在面板最顶部点击目标语言即可一键切换，或点击 **「一键翻译待处理」** / **「AI 精翻」**；
3. 点击右上角 **「设置」** 可配置翻译引擎、API Key、菜单精简开关、总结模式开关、自定义提示词及扫描范围；
4. 所有原文备份、设置与缓存持久化保存在 `~/.gemini/data/slash-translator`，卸载或重装插件均不会丢失原文备份，随时可点击 **「全部还原」** 恢复。

> **说明**：如 `/plan`、`/goal`、`/compact` 等写死在 Antigravity 客户端程序内的内置斜杠命令不属于 Markdown 技能文件，本插件不会触碰客户端程序文件。

---

## License

[MIT](./LICENSE)

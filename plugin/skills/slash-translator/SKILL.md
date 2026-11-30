---
name: slash-translator
description: 打开命令提示翻译面板，自动或由 AI 精翻 Antigravity 中所有 / 斜杠命令（插件技能、全局技能、工作区技能与内置技能）的用途提示，支持多语言一键切换与无损还原原文。
---

# 命令提示翻译 (`slash-translator`)

使用本插件的 MCP 工具（服务器名 `slash-translator_st`）管理并翻译 Antigravity 中 `/` 菜单显示的命令用途提示。

## 常见操作指引

### 1. 打开可视化管理面板
当用户想浏览所有命令、使用面板顶部的多语言快捷切换栏、手工润色或管理设置时，调用 `open_slash_translator`（可传入当前工作区路径 `workspacePaths`）。

### 2. 使用当前对话 AI 进行高质量精翻（零外部 API Key）
1. 先调用 `get_settings` 读取当前的 `targetLanguage`、`compactMenuMode`（菜单精简开关）、`summarizeMode`（总结命令提示开关）与 `effectivePrompt`（用户自定义或默认提示词），再调用 `scan_commands`（可设 `onlyNeedsAttention: true` 查看待翻译项，或设为 `false` 精翻全部命令）。
2. 严格遵循 `effectivePrompt` 要求处理每条命令的 `originalDescription`：开启 `summarizeMode` 时将冗长说明提炼为 1–3 句清晰易懂的大白话；开启 `compactMenuMode` 时每条开头加上 4–8 字核心短标签（如 `【无障碍审计】`）；同时保留关键术语与触发意图。
3. 调用 `apply_translations`，传入 `{ items: [{ id, description }, ...] }` 安全写回各 `SKILL.md`（自动备份原始 YAML 块并写入多语言缓存）。

### 3. 一键切换多语言
当用户要求将所有命令切换为简体中文、繁體中文、English、日本語、한국어 等语言时，调用 `switch_language`（传入 `targetLanguage` 与 `autoTranslate: true`），插件会始终基于备份的原文进行无损切换并复用本地缓存。

### 4. 一键还原原文
当用户需要恢复某条或全部命令的原始描述时，调用 `restore_commands`（传入 `commandIds` 或 `all: true`），即可字节级还原原始 frontmatter。

# MyAPI

轻量级、本地优先的开源接口调试工具（macOS / Tauri 2 + Rust + React）。

## 功能特性

- **接口增删改查**：分组管理、新建 / 编辑 / 复制 / 删除 / 搜索
- **环境变量**：支持多套环境切换，在 URL、Params、Headers、Auth、Body 中使用 `{{baseUrl}}` 占位符
- **cURL 导入 / 导出**：一键粘贴 cURL 解析成接口，或复制当前请求为 cURL
- **请求配置**：GET/POST/PUT/PATCH/DELETE/HEAD/OPTIONS、Params、Headers、Auth（Bearer / Basic）、Body（none / JSON / x-www-form-urlencoded / text）、超时、忽略 SSL 校验、重定向开关
- **响应查看**：状态码、耗时、体积、JSON 美化与关键词高亮搜索、Headers 列表、一键复制
- **最近历史**：自动记录最近 50 次发送
- **导入 / 导出 JSON**：数据保存在本地 `data.json`，支持合并导入与导出备份

## 本地运行

```bash
npm install
npm run tauri dev
```

## 远程打包（GitHub Actions）

仓库已包含 `.github/workflows/release.yml`：
- 推送形如 `v0.1.0` 的 Tag，或在 Actions 页面手动点击 `Run workflow`，即可在云端自动构建 macOS Apple Silicon / Intel 安装包并生成草稿 Release。
- 若未签名应用首次打开被 macOS 拦截，执行：
  ```bash
  xattr -cr /Applications/MyAPI.app
  ```

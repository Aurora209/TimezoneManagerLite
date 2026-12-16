# Timezone Manager Lite Windows 安装管理器 0.1.0

## 固定目录
- Chrome：`%LOCALAPPDATA%\TimezoneManagerLite\Extension`（保持原路径）。
- Firefox：`%LOCALAPPDATA%\TimezoneManagerLite\Firefox`，含解压文件及固定名称 `TimezoneManagerLite.xpi`。
- 两个浏览器分别保留 Previous 和 FirefoxPrevious 备份。

点击“安装 / 更新 / 修复扩展”会选择同一个 GitHub 稳定 Release，分别下载 Chrome ZIP 和 Firefox XPI，校验 SHA-256、路径、清单及版本后替换各自目录。两个操作独立执行，某一个失败时会显示各自结果。不会从 Downloads 加载文件。

## 首次使用
先导出旧扩展设置。Chrome 在 chrome://extensions/ 开启开发者模式并加载 Extension 目录；已使用该固定目录的用户只需重新加载。Firefox 在 about:debugging#/runtime/this-firefox 点击临时载入附加组件，选择 Firefox/TimezoneManagerLite.xpi。导入旧设置，停用旧副本。

Firefox XPI 未经 Mozilla 签名，重启 Firefox 后仍需再次临时加载固定路径的 XPI。固定目录解决误删下载文件的问题，但不改变签名或临时加载限制。

## 更新及回滚
更新后分别在浏览器中重新加载。管理器检查两个浏览器的关键文件，非完整哈希审计。恢复上一版本分别处理两个备份，不恢复浏览器设置。管理器需要联网访问 GitHub，扩展运行时离线。不修改浏览器策略、注册表或安全设置；无需管理员权限。EXE 未签名，Windows 可能提示。扩展版本保持不变。

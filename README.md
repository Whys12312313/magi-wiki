# MAGI-2 Preview 昇腾部署与 Profile 分析 Wiki

本仓库是 MAGI-2 Preview 蓝区昇腾环境的一次真实部署、测试与性能采样工作的公开 Wiki，内容覆盖：

- 服务器、权重、镜像与 Ascend 950DT 容器环境
- 官方基线：100 步英文狐狸推理的端到端结果
- 步数、提示词、seed 等探索实验及效果边界
- 模型侧 Profile：算子热点、四卡负载均衡、通信与耗时口径
- 交付物、可复现边界与未验证事项

## 在线阅读

启用 GitHub Pages 后，访问仓库的 Pages 地址即可阅读。入口页面为 `index.html`，支持目录跳转、全文搜索、指标卡片与移动端适配。

## 文件说明

- `index.html`：构建好的单文件静态 Wiki，可直接部署。
- `content.md`：Wiki 原文与顶部总结，按逻辑分成多个部分，便于后续更新。
- `build.mjs`：Node.js 构建脚本，读取 `content.md` 生成 `index.html`。
- `.nojekyll`：让 GitHub Pages 直接以静态文件发布，不经过 Jekyll 处理。

## 本地重建

需要 Node.js。修改 `content.md` 后，在本目录运行：

```bash
node build.mjs
```

即可重新生成 `index.html`。

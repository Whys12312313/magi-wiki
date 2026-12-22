# why的wiki · MAGI-2 Preview 实践笔记

> Why 的推理工程实验笔记。把一次真实跑下来的部署、实测和 Profile 留在这里。

本仓库记录了 MAGI-2 Preview 在蓝区昇腾环境中的一次真实部署、功能验证与性能采样，内容覆盖：

- 服务器、权重、镜像与 Ascend 950DT 容器环境
- 官方基线：100 步英文狐狸推理的端到端结果
- 步数、提示词、seed 等探索实验及效果边界
- 模型侧 Profile：算子热点、四卡负载均衡、通信与耗时口径
- 交付物、可复现边界与未验证事项

## 在线阅读

**在线阅读：<https://whys12312313.github.io/magi-wiki/>**

入口页面为 `index.html`，支持目录跳转、全文搜索、阅读进度、移动端适配，以及根据实测数据绘制的耗时、算子热点、四卡负载与 Profile 流程图。

## 文件说明

- `index.html`：构建好的单文件静态 Wiki，可直接部署。
- `content.md`：Wiki 原文与顶部总结，按逻辑分成多个部分，便于后续更新。
- `build.mjs`：Node.js 构建脚本，读取 `content.md` 生成 `index.html`；页面样式、脚本与数据图表均为内联、无外部依赖。
- `.nojekyll`：让 GitHub Pages 直接以静态文件发布，不经过 Jekyll 处理。

## 本地重建

需要 Node.js。修改 `content.md` 后，在本目录运行：

```bash
node build.mjs
```

即可重新生成 `index.html`。

## 实测口径

页面中的 `227.68 s` 是未采集 profiler 的首次 100 步狐狸基线耗时，`212.70 s` 是带 profiler 的单次 `TIME_TOTAL`，仅作性能诊断，二者不能直接比较得出加速结论。

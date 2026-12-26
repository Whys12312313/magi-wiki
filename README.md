# why的wiki · 从 Attention 到 MAGI-2

> 一份写给自己的多模态学习 Wiki：先看懂信息怎样流动，再看模型怎样变快。

**在线阅读：<https://whys12312313.github.io/magi-wiki/>**

## 这里有什么

新版主页是一条从基础到 MAGI-2 的学习路线，共 8 个章节：

- **Attention**：Q / K / V、缩放点积、mask、多头与复杂度
- **Transformer Block**：Pre-Norm、残差、FFN / SwiGLU
- **LLM 与 DiT**：自回归生成和扩散去噪的共同点与差异
- **文生视频链路**：文本编码、latent、迭代去噪、CFG、VAE 解码
- **MAGI-2 的性能优化**：算子融合、MoE、mHC、序列 / 专家 / CFG 并行，以及 PD 分离和投机解码的边界
- **FlashAttention**：分块、在线 softmax、重计算、attention sink
- **稀疏注意力**：窗口、块稀疏、动态 top-k；分清主 DiT、1080p refiner 与 MagiAttention 库
- **自测与速查**：10 道问答、数字卡、术语表和参考资料

页面支持目录跳转、章节全文搜索（`/` 或 `Ctrl+K`）、阅读进度、代码复制、移动端布局与离线阅读。样式、脚本与数据全部内联，不依赖外部运行时资源；参考资料只在点击时打开外链。

> 旧版《MAGI-2 Preview 实践笔记》保留在 [`deploy/`](deploy/)，记录 2026-12-21～22 的部署、实测与 Profile 数据。新版页面的“部署实测”入口也指向那里。

## 文件说明

| 路径 | 作用 |
| --- | --- |
| `index.html` | 构建好的新版单文件 Wiki，可直接部署 |
| `src/` | 新版页面源片段，按阅读顺序组装 |
| `build.mjs` | Node.js 构建脚本：拼接 `src/` → `index.html` |
| `deploy/` | 旧版页面及其原 `content.md`、`build.mjs` 存档 |
| `.nojekyll` | 让 GitHub Pages 直接发布静态文件 |

## 本地重建

需要 Node.js。修改 `src/` 里的片段后，在本目录运行：

```bash
node build.mjs
```

即可重新生成 `index.html`。

旧版仍可按原方式重建：

```bash
node deploy/build.mjs
```

## 内容口径

- Preview 的架构数字主要来自 vLLM-Omni 的公开技术分析（114B 总参数 / 约 6B 激活、40 层主干、24 个注意力头、MoE 与 1080p refiner 等）；文内用“Preview”标注，避免与后续版本混用。
- 第 05–07 章的基础概念（PD 分离、投机解码、稀疏模式分类等）是补充知识，不表示 Preview 默认启用了这些机制。
- 学习材料会随模型版本和公开资料更新；修改时请先核对一手来源，再同步 `src/` 与 `README.md`。

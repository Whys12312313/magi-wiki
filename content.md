# MAGI-2 Preview 昇腾部署、功能验证与 Profile 分析

> 2026-12-21 ～ 2026-12-22 · 蓝区昇腾服务器 · 8×Ascend 950DT · 272p 预览配置

## 一段话总结

2026年12月21日至22日，围绕 Sand.ai 开源的约114B参数音视频生成模型 MAGI-2 Preview，在蓝区昇腾服务器（aarch64 鲲鹏平台，8张 Ascend 950DT NPU，每卡可见 HBM 约96 GiB，主机内存约1.5 TiB）上完成了从部署到性能剖析的链路打通：该模型采用 MagiMoE 超细粒度混合专家结构，每 token 激活约6B参数，本次实际验证的是其272p预览阶段，并非包含独立1080p refiner的完整成片流程；因服务器无 NFS/CIFS 共享盘，已将官方权重下载到本地 `/data/magi2-weights`，官方仓库为 `sand-ai/MAGI-2-preview`、固定 revision `2dea51b64db47ee5b4402d36fd90829a0c58913b`，经 hf-mirror.com 获取 preview、refiner、text_encoder、vae、turbo_vae、stable-audio-open-1.0 六个功能目录，共89个正式文件、约286 GiB（约306.7 GB），已核对文件数与目录大小；Docker 服务启动后，因原 PR 配方的夜间镜像标签已被 Quay 清理，改用源码已含 MAGI-2 NPU 配方的稳定镜像 `quay.io/ascend/vllm-omni:v0.34.0-a5`（约30.1 GB），并在映射0～3号 davinci、davinci_manager、hisi_hdc 之外补充 `/dev/ummu`、`/dev/uburma`（主设备号506的 cgroup 规则）、完整驱动目录和 `/usr/local/sbin`，解决了初版容器中 npu-smi 的 URMA 报错，同时在容器内补齐 ffmpeg/ffprobe，真实 PyTorch/torch_npu 张量计算验证通过；功能验证按官方 NPU 基线配置进行——英文提示词“A red fox walks through fresh snow while wind moves the pine branches.”，272p、448×256、125帧、12.5 fps、10秒、100步去噪、seed 42、BF16、TP=1、SP=4、`--enforce-eager`，服务位于 `127.0.0.1:8091`——首次请求即返回 HTTP 200，客户端总耗时约227.68秒（服务日志约227.33秒），生成 `magi2_272p_100steps_seed42.mp4`（1,924,916字节），经 ffprobe/ffmpeg 确认是 H.264 448×256、125帧、12.5 fps、10秒并带 AAC 44.1 kHz 双声道，全片可完整解码；探索性参数实验显示同一简单英文提示下10、25、50步分别约耗时41.30、64.68、107.06秒且均返回 HTTP 200，同样50步下详细英文提示约108.05秒、文件由约1.96 MB增至2.23 MB，详细中文提示约108.45秒且成功返回，seed改为123约109.42秒，这些低步数、中文及详细提示均超出官方 NPU 验证范围，且改变步数会改变采样轨迹进而影响构图、视角与动作，另外纯文本“奶龙拍手后伸手握手”测试虽返回 HTTP 200且视频可完整解码，却构图偏近且未做出握手动作，说明技术链路成功不等于语义和动作指令遵循成功，相关奶龙视频、6个调优实验视频及压缩包随后已从服务器删除，仅保留首个狐狸基线视频；应老师要求进行的正式性能 profile 通过 `--profiler-config` 启用 `torch_npu.profiler`，在 `/start_profile` 与 `/stop_profile` 间对一次相同100步推理采集 CPU/NPU 时间线，请求同样返回 HTTP 200，带 profiler 的 TIME_TOTAL=212.703224秒、下载大小仍为1,924,916字节（该数值仅作诊断，不能与未采集单次耗时直接比较得出加速结论），原始采样约12 GB，经 `torch_npu.profiler.profiler.analyse()` 对 `diffusion_rank0`～`diffusion_rank3` 四个并行进程离线解析得到约30 GB可读结果，每 rank 含 `ASCEND_PROFILER_OUTPUT/trace_view.json`（约6.8～6.9 GB）、`kernel_details.csv`、`op_statistic.csv`、`step_trace_time.csv`、`communication.json`，解析结果压缩为 `magi2_profile_parsed.tar.gz`（8,469,238,398字节，约7.89 GiB，SHA-256 `747761ba17c8dbdf017700283cb386ab3d3f556bef338e01a23ab4efca5cbce7`，已通过 `pigz -t` 及 Windows 端 `Get-FileHash` 核对一致）；对四 rank 的 `op_statistic.csv` 汇总，设备侧算子累计时间609.967秒（四卡并行与重叠的累计值，不等于212.703秒墙钟时间），合并累计占比最高的是 Mul 17.30%、Cast 11.68%、FusedInferAttentionScore 11.64%、MatMulV3 11.57%、GroupedMatmul 8.92%、ClipByValueV2 8.31%（前六类合计约69.42%），其后为 Add 6.08%、Sigmoid 4.27%、BatchMatMulV3 3.33%、MoeFinalizeRoutingV2 2.95%、MoeInitRoutingV3 2.25%、RmsNorm 1.86%、TopKV2 1.79%、RealDiv 1.39%，其中 Mul、Cast、ClipByValueV2、Add、Sigmoid 等向量/逐元素/类型转换类算子合计约47.64%，矩阵乘、注意力、批量矩阵乘和分组专家矩阵乘等核心计算合计约35.46%，表明除核心矩阵算力外，CAST 类型转换、MUL 逐元素乘法、Clip 裁剪及 MoE 路由存在明显优化空间；四个 rank 的累计算子时间分别为153.258、154.381、153.982、148.346秒，均值约152.492秒，相对均值最大偏差约-2.72%、极差约3.96%，工作量总体均衡，`step_trace_time.csv` 显示 Computing 约147.163～153.083秒、非重叠通信约12.936～19.233秒（rank0、rank3较高），且 rank0 的 Stage/Free/Preparing 与其他 rank 存在差异，需结合完整时间线进一步判断主 rank 编排、编码、等待或重叠因素；最终产出8页中文报告《MAGI-2_Preview_测试与Profile分析报告.docx》、四Rank汇总表《MAGI-2_Profile_四Rank汇总.csv》和轻量摘要包《MAGI-2_测试结果摘要包.zip》，并与完整压缩包、狐狸基线视频一起保存在桌面，可先交摘要包供老师快速阅读、再按需通过共享盘或移动介质提供完整 profile，完整时间线可用 MindStudio Insight（msInsight）或兼容 Perfetto/Profiler 的工具进一步查看；总体而言，本次 profile 仅覆盖单请求、单 seed 和272p预览配置，未启用输入形状、调用栈、内存快照采集，也未验证540p、I2V、1080p refiner 或多请求并发，因此定位为功能验证与性能热点初探，而非正式精度或性能基准。

## 01 目标与模型

2026年12月21日至22日，围绕 MAGI-2 Preview 在蓝区昇腾服务器上的部署、功能验证与性能剖析完成了以下工作：目标是在蓝区服务器（aarch64 鲲鹏平台，8 张 Ascend 950DT NPU，每张可见 HBM 约 96 GiB，主机内存约 1.5 TiB）上跑通 Sand.ai 开源的约114B参数音视频生成模型 MAGI-2 Preview。该模型采用 MagiMoE 超细粒度混合专家结构，每个 token 激活约6B参数，当前实际使用的是其272p预览阶段，而非包含独立1080p refiner的完整成片流程。

## 02 权重准备

首先确认服务器未挂载 NFS、CIFS 等共享盘，因此将官方权重下载到本地 /data/magi2-weights；官方仓库为 sand-ai/MAGI-2-preview，固定 revision 为 2dea51b64db47ee5b4402d36fd90829a0c58913b，通过 hf-mirror.com 下载，包含 preview、refiner、text_encoder、vae、turbo_vae、stable-audio-open-1.0 六个功能目录，共89个正式文件，约286 GiB（约306.7 GB），并已核对文件数和目录大小。

## 03 容器环境

随后启动 Docker 服务；原 PR 配方指定的夜间镜像标签已被 Quay 清理，改用手头有效且源码已包含 MAGI-2 NPU 配方的稳定镜像 quay.io/ascend/vllm-omni:v0.34.0-a5（约30.1 GB）。针对 Ascend 950DT 新驱动，容器除映射 0～3 号 davinci、davinci_manager、hisi_hdc 外，还补充了 /dev/ummu、/dev/uburma（主设备号506的 cgroup 规则）、完整驱动目录和 /usr/local/sbin，解决了初版容器中 npu-smi 的 URMA 报错；镜像内缺少的 ffmpeg、ffprobe 也已在容器内安装，真实 PyTorch/torch_npu 张量计算验证通过。

## 04 功能验证（狐狸基线）

功能验证采用官方 NPU 基线配置：英文提示词“A red fox walks through fresh snow while wind moves the pine branches.”，272p、448×256、125帧、12.5 fps、10秒、100步去噪、seed 42、BF16、TP=1、SP=4、--enforce-eager，服务位于 127.0.0.1:8091；第一次请求返回 HTTP 200，客户端总耗时约227.68秒（服务日志约227.33秒），生成 magi2_272p_100steps_seed42.mp4，大小1,924,916字节，经 ffprobe/`ffmpeg` 验证为 H.264 448×256、125帧、12.5 fps、10秒，AAC 44.1 kHz双声道，文件从头到尾完整解码通过。

## 05 探索性实验

之后进行了探索性参数实验：同一简单英文提示下，10、25、50步分别约耗时41.30、64.68、107.06秒，均返回 HTTP 200；同样50步下，详细英文提示约108.05秒、较基础英文的1.96 MB增大到2.23 MB，详细中文提示约108.45秒并成功返回，seed改为123约109.42秒，说明中文和多提示形式可被服务接受，但低步数、中文及详细提示均超出官方 NPU 验证范围。实验中还观察到改变步数不仅影响细节，还会改变采样轨迹，导致构图、视角和动作变化；另做过一次“奶龙拍手后伸手握手”的纯文本探索，虽然 HTTP 200且视频可完整解码，但角色构图偏近、未做出握手动作，说明技术链路成功不等于语义和动作指令遵循成功；奶龙视频、6个调优实验视频及相应压缩包随后已从服务器删除，仅保留第一个狐狸基线视频。

## 06 正式 Profile 采集

应老师要求又完成了一次正式的性能 profile 采集：通过 --profiler-config 启用 torch_npu.profiler，在 /start_profile 与 /stop_profile 之间对一次相同的100步狐狸推理采集 CPU/NPU时间线，采集请求同样返回 HTTP 200，带 profiler 的 TIME_TOTAL=212.703224 秒、下载大小仍为1,924,916字节；该数值仅作诊断，不能与未采集单次耗时直接比较得出加速结论。原始采样数据约12 GB，使用 torch_npu.profiler.profiler.analyse() 对 diffusion_rank0～`diffusion_rank3` 四个并行进程离线解析，得到约30 GB可读结果，每个 rank 包含 ASCEND_PROFILER_OUTPUT/trace_view.json（约6.8～6.9 GB）、kernel_details.csv、op_statistic.csv、step_trace_time.csv、communication.json。解析结果压缩为 magi2_profile_parsed.tar.gz，大小8,469,238,398字节（约7.89 GiB），SHA-256 为 747761ba17c8dbdf017700283cb386ab3d3f556bef338e01a23ab4efca5cbce7，已通过 pigz -t 并由 Windows 端 Get-FileHash 核对一致。

## 07 算子热点与四卡负载

对四个 rank 的 op_statistic.csv 汇总后，设备侧算子累计时间为609.967秒（四卡并行及重叠累计，不等于212.703秒墙钟时间）；四卡合并累计耗时占比最高的是 Mul 17.30%、Cast 11.68%、FusedInferAttentionScore 11.64%、MatMulV3 11.57%、GroupedMatmul 8.92%、ClipByValueV2 8.31%，前六类合计约69.42%，其后为 Add 6.08%、Sigmoid 4.27%、BatchMatMulV3 3.33%、MoeFinalizeRoutingV2 2.95%、MoeInitRoutingV3 2.25%、RmsNorm 1.86%、TopKV2 1.79%、RealDiv 1.39%；其中 Mul、Cast、ClipByValueV2、Add、Sigmoid 等向量/逐元素/类型转换类算子合计约47.64%，矩阵乘、注意力、批量矩阵乘和分组专家矩阵乘等核心计算合计约35.46%，说明除核心矩阵算力外，CAST类型转换、MUL逐元素乘法、Clip裁剪及MoE路由存在明显优化空间。四个 rank 的累计算子时间分别为153.258、154.381、153.982、148.346秒，均值约152.492秒，相对均值最大偏差约-2.72%，极差约3.96%，总体工作量较均衡；step_trace_time.csv 显示 Computing 约147.163～153.083秒，非重叠通信约12.936～19.233秒（rank0、rank3较高），rank0的 Stage/Free/Preparing与其余 rank存在差异，需结合完整时间线进一步判断主 rank 编排、编码、等待或重叠因素。

## 08 结论、交付物与边界

本次 profile 仅覆盖单个请求、单个 seed 和预览272p配置，未启用输入形状、调用栈、内存快照采集，也未验证540p、I2V、1080p refiner或多请求并发，因此定位为功能验证与性能热点初探，而非正式精度或性能基准。最终已生成8页中文报告《MAGI-2_Preview_测试与Profile分析报告.docx》、四Rank汇总表《MAGI-2_Profile_四Rank汇总.csv》和轻量摘要包《MAGI-2_测试结果摘要包.zip》，与完整压缩包、狐狸基线视频一起保存在桌面，可先交摘要包供老师快速阅读，再按需通过共享盘或移动介质提供完整 profile；完整时间线可用 MindStudio Insight（msInsight）或兼容 Perfetto/Profiler 工具进一步查看。

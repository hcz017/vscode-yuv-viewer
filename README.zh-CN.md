# YUV Viewer for VS Code（中文说明）

在 VS Code / Cursor 中直接查看 raw YUV 帧数据。基于 `vscode.workspace.fs` 读取文件，因此本地文件与 Remote-SSH 远程文件用法一致。

[English README](README.md)

## 功能

- 支持格式：**NV12**、**NV21**、**YV12**、**I420**、**P010**
- 支持 stride（行跨距）查看，可处理对齐填充的 dump 文件
- 从文件名解析宽高（以及 stride / 格式提示）
- 文件名没有宽高信息时，按文件大小推断分辨率
- 手动设置宽、高、stride、格式、色彩矩阵，修改后即时重新解码
- 色彩矩阵：**BT.601**（默认）/ **BT.709**，full range
- 双图并排对比，平移 / 缩放默认联动（可单侧解锁缩放）
- 像素探针：显示 YUV 与 BGR 值，对比模式下额外显示两图 BGR 差值（ΔBGR）

## 截图

![单图查看](docs/images/01-viewer.jpg)

单图查看：格式、宽高、stride、色彩矩阵与像素探针。

![并排对比](docs/images/02-compare.jpg)

并排对比：平移/缩放联动、Hold A/B，以及探针中的 ΔBGR。两侧可使用不同的格式与 stride。

![Hold A/B](docs/images/03-hold-ab.gif)

按住 **Hold A/B** 时左侧窗格临时显示右图，松开恢复原图。

![从资源管理器发起对比](docs/images/04-explorer-menu.png)

在资源管理器中选中两个 YUV 文件，右键选择 **YUV: 对比选中的文件**。

![尺寸建议](docs/images/06-size-hint.jpg)

参数与文件大小不匹配时给出候选布局，校验提示浮在画布上方不占布局。

## 安装

需要 VS Code 1.85 或更新版本（Cursor 等基于 VS Code 的编辑器同样可用）。

从源码构建并安装：

```bash
npm ci
npm run package
code --install-extension yuv-viewer-0.1.0.vsix
```

## 打开文件

直接打开 `.yuv` / `.nv12` / `.nv21` / `.yv12` / `.i420` / `.p010` 文件，或执行命令 **YUV: Open File**。

文件名示例：

- `frame_1920x1080.nv12`
- `w1280_h720_stride1536.yuv`
- `dump_1920x1080_nv21.yuv`

## 文件名识别规则

- 扩展名决定默认格式：`.nv12` / `.nv21` / `.yv12` / `.i420` / `.p010`；`.yuv` 默认按 NV12 处理
- 文件名中出现格式关键字（如 `nv21`）时，以关键字为准
- `w1920_h1080` 或 `1920x1080` 形式的宽高对会被识别
- 出现两组尺寸（如 `1440x1080_1536x1088` 或 `1440_1080_1536_1088`）时，第一组是可见宽高，第二组是 stride 宽高
- `stride2048` / `s2048` 指定像素 stride（实际字节 stride 由格式决定）
- 无法从文件名得到宽高且文件大小无法匹配已知布局时，会提示手动输入宽高，并按文件大小给出候选布局

## 工具栏

每个视图（左 / 右）都有独立工具栏：

- **Fmt**：YUV 采样格式
- **W / H**：可见宽高
- **stride / strideH**：Y 平面字节 stride 与总行数（含填充）
- **Matrix**：BT.601 / BT.709
- **Sync zoom**：仅在对比模式下显示，取消勾选后该侧单独缩放
- **Fit**：适配窗口；**100%**：原始像素比例
- 鼠标滚轮以光标为中心缩放，拖拽平移，双击适配窗口

## 图片对比（已实现）

1. 在资源管理器中**同时选中两个 YUV 文件**，右键选择 **YUV: 对比选中的文件**：右键点击的文件作为左图，另一个作为右图，直接进入对比模式。若只选中一个文件，会再弹出文件选择框让你挑第二个。
2. 已打开 YUV 图像时，可在命令面板执行 **YUV: 与…对比** 选择第二个文件，它会在右侧窗格打开。

对比状态下：

- 两侧各自解析参数并解码，可以对比不同格式 / 不同分辨率的文件
- 平移与缩放默认联动；取消某一侧的 **Sync zoom** 后，该侧缩放独立，平移仍联动
- **Hold A/B**：按住时在左侧窗格临时显示右侧图像，松开恢复左侧图像（保留原来的缩放与平移）
- 底部探针同时给出左右两侧同一坐标的 YUV、BGR 与 ΔBGR

注意：当前**没有**像素级差分图 / 差异热力图、PSNR、SSIM 等数值指标，对比是「并排 + 联动视图 + 探针差值」的形式。

## 远程 SSH

在 Remote-SSH 工作区中打开 YUV 文件与本地用法相同，对比功能同样可用。文件通过 `vscode.workspace.fs` 读取，不需要把文件下载到本地。

## 配置项

| 配置项 | 默认值 | 说明 |
| --- | --- | --- |
| `yuvViewer.maxFileSizeMB` | `256` | 单文件加载上限（MB），超过会拒绝加载并提示 |

## 位深说明

- 8-bit：NV12 / NV21 / YV12 / I420
- 10-bit：P010（取高 10 位参与计算，显示时归一化到 8-bit RGB）

## 已知限制

- 只读取单帧数据（文件起始位置的帧），不支持多帧序列播放
- 不支持带压缩的图片格式（如 PNG、JPEG），这类文件请用 VS Code 自带预览
- 颜色换算按 full range 处理，不区分 limited range（TV range）

## 开发

```bash
npm ci
npm run build
npm test
```

然后在 VS Code 中按 F5（Run Extension）启动扩展开发宿主，或使用 `.vscode/launch.json`。

- 打包：`npm run package`（生成 `.vsix`）
- 类型检查：`npm run lint`
- 示例数据：`samples/` 下有 64x48 的小样本，可用 `node scripts/gen-sample.mjs` 重新生成
- 项目结构与贡献流程：[CONTRIBUTING.md](CONTRIBUTING.md)
- 手动验证清单：[docs/manual-verification.md](docs/manual-verification.md)

## 更新日志

见 [CHANGELOG.md](CHANGELOG.md)。

## 许可与安全

[MIT](LICENSE)。安全问题请按 [SECURITY.md](SECURITY.md) 私下报告。

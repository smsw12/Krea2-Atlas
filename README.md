# K-图鉴

K-图鉴（Krea2 Atlas）是一款 Windows 桌面应用，用来收藏生成图片的封面、展示图与对应提示词，并支持画廊管理、AI 提示词优化与基于 Krea2 工作流的文生图。

当前版本：**v1.2.0**

## 两个版本

两版共用同一套源码，区别只在 `app/edition.json`：

- **完整版**（`{"edition":"full"}`）：支持内置 Krea2 工作流，也可以在生图页打开“外部设置”连接外部或局域网 ComfyUI，并读取外部 ComfyUI 的用户工作流。
- **内置版**（`{"edition":"builtin"}`）：纯内置版，只使用软件内置的 Krea2 工作流与内置 ComfyUI 运行环境；没有外部 ComfyUI 设置入口，也不能使用外部或自定义工作流。窗口标题与托盘名称显示为“K-图鉴内置版”。

仓库中的 `app/edition.json` 默认为完整版；需要构建内置版时，把 `editions/builtin/edition.json` 复制为 `app/edition.json` 即可。

> 设置页顶部的“公告”会按版本显示置顶说明：完整版介绍如何连接外部 ComfyUI 及节点适配限制；内置版说明当前为纯内置版、如需外接请下载完整版。

## 主要功能

- **案例库**：主页封面横列、搜索、新建案例、编辑与删除；案例包含封面、展示图与提示词。
- **图片管理**：封面方形裁剪；展示图支持添加、拖拽导入、移除与排序；点击图片放大预览，支持滚轮缩放、鼠标拖动平移与上一张/下一张切换。支持 PNG、JPG、WebP、GIF、BMP、AVIF，单张不超过 80MB，每个案例最多 24 张展示图。
- **提示词**：正面与负面提示词（可开关负面提示词）；撤销/重做、历史版本查看与恢复；有未保存修改时关闭/退出会先询问；`Ctrl+S` 保存。
- **画廊**：展示输出目录中的图片，支持刷新、选择删除、打开画廊文件夹；案例封面与展示图可从画廊或本机其他文件夹选择。
- **AI 提示词优化**：在“生图”页点击“一键优化”，使用设置中添加的 AI 供应商（名称、接口 URL、API Key，兼容 OpenAI 风格接口）整理并扩写提示词；可选择模型与深度思考强度；保留原作 LoRA 激活词，不额外新增激活词。
- **生图**：内置 Krea2 工作流；支持正面/负面提示词（缺失对应提示词节点时给出提示但不篡改工作流）、8 种常用比例（16:9、9:16、4:3、3:4、3:2、2:3、1:1、21:9）与 720P / 1080P / 2K / 4K 四档分辨率；可在设置页指定默认比例与默认分辨率；支持生成、连续生成、取消、预览缩略图、保存到画廊、添加为新案例或已有案例。
- **LoRA 设置**：生图页提供“设置lora”面板。可逐条查看/添加/切换 LoRA，并用 ±0.01 按钮或直接输入调整模型强度与 Clip 强度；右侧将 `loras` 文件夹中的 LoRA 以胶囊列表分为“已选择 / 未选择”，同一个 LoRA 不会重复占用条目，选择已在其他条目使用的 LoRA 时，会清空原条目并把其强度设置移到当前条目。保存后空的 LoRA 加载器自动移除；内置工作流永久保存到 `data/lora-config.json`，外部工作流会直接替换用户工作流的 LoRA 串（仅支持单条 LoRA 串，多条时提示“当前工作流有多个lora串，无法替换”并关闭面板），并自动保留初始备份，可点击“恢复默认”还原。
- **版本公告**：设置页公告卡片会按完整版/内置版显示不同的置顶说明。
- **本地优先**：所有案例、图片、设置与 AI 配置均只保存在本机。

## 下载与运行

在 Release 页面下载对应版本的 Windows x64 压缩包，解压后双击 `K-图鉴.exe` 即可运行（免安装）。

> **关于运行环境与模型**：GitHub 单个 Release 附件上限为 2GB，而本项目的完整内置运行环境约 5.5GB、模型与 LoRA 约 21GB，因此 Release 压缩包只包含程序本体（Electron 运行时 + `resources/app`），不包含 ComfyUI 运行时、模型、LoRA、用户数据与画廊图片。使用内置 Krea2 工作流生图时，请把 `comfyui` 运行环境以及 `diffusion_models`、`text_encoders`、`vae`、`loras` 模型目录放到程序目录中；或者直接使用包含这些内容的本地完整发行目录。
>
> - **完整版压缩包**：即使没有内置 ComfyUI 运行环境，也可以在生图页“外部设置”中填写本机或局域网 ComfyUI 地址来使用外部工作流；同时支持外部 ComfyUI。
> - **内置版压缩包**：需要把 `comfyui` 运行环境与模型/LoRA 放入内置版程序目录后才能使用内置生图；如果内置版与完整版位于同一级目录，生图时会自动复用完整版目录（`K-图鉴`）中的模型与 LoRA。内置版没有外部 ComfyUI 入口。

### 程序目录结构

```text
K-图鉴/
  K-图鉴.exe                 主程序
  resources/app/             应用源码（main.cjs、comfy.cjs、renderer 等）
  assets/ locales/ 等        Electron 资源
  comfyui/                   内置 ComfyUI 源码与独立 Python 环境（需自行放入或使用完整发行目录）
  diffusion_models/          主模型（Krea2 Turbo）
  text_encoders/             文本编码器（Qwen3-VL）
  vae/                       VAE 模型
  loras/                     LoRA 模型（工作流只加载用到的）
  图库/                      画廊图片（使用后生成）
  data/                      用户数据（首次启动生成）
    library.json             案例列表
    media/                   封面与展示图
    settings.json            应用设置
    ai-config.json           AI 供应商配置
    lora-config.json         LoRA 自定义设置（内置工作流）
    lora-workflow-backups/   外部工作流 LoRA 修改前的自动备份
    .runtime/                内置 ComfyUI 运行日志、临时输出与缓存
```

## 外部 ComfyUI（仅完整版）

在生图页点击“外部设置”，填写 ComfyUI 地址（默认 `http://127.0.0.1:8188`），保存并连接后即可在“工作流”下拉框中选择外部 ComfyUI 的用户工作流。外部工作流文件放在 ComfyUI 的 `user/default/workflows` 目录，点击“刷新列表”重新读取。

外部工作流仅适配常见基础节点：

`UNETLoader`、`CLIPLoader`、`VAELoader`、`CLIPTextEncode`、`LoraLoader`、`EmptyLatentImage`（及其他 `Empty*Latent` 图像节点）、`ResolutionSelector`、`KSampler` / `KSamplerAdvanced`、`VAEDecode`、`SaveImage` 等。

- 提示词会沿采样器的 `positive` / `negative` 输入向上游查找 `CLIPTextEncode` 并写入；缺少某一方向的文本节点时会提示，但不强行注入。
- 分辨率会写入 `Empty*Latent*` 的 `width` / `height` 或 `ResolutionSelector` 的 `aspect_ratio` / `megapixels` / `multiple`；采样器的 `cfg` 等参数保持工作流原值。
- 外部工作流也支持“设置lora”：保存时直接修改外部 ComfyUI 的 `user/default/workflows` 中对应工作流文件，要求工作流中只有一条 LoRA 串；若存在多条 LoRA 串会提示无法替换。首次修改前会在本地 `data/lora-workflow-backups/` 保存备份，“恢复默认”会把该备份写回外部工作流。
- 包含自定义节点、特殊节点、多个采样器或非上述节点的复杂/特殊工作流可能无法生成，请使用内置 Krea2 工作流或改造工作流后再试。

## 数据与备份

两个版本的用户数据都在各自程序目录内；完整版的数据目录与程序目录相同。备份时复制 `data` 和 `图库` 即可，如需连同模型一起迁移则复制整个程序目录。

AI 供应商 API Key 保存在本机 `data/ai-config.json`，不会上传到任何第三方；一键优化时仅向所选供应商的接口发送提示词请求。

## 源码与开发

- `app/`：应用完整源码（Electron 主进程、预加载脚本、渲染进程与内置工作流/脚本）。
- `docs/使用说明书.md`：详细使用说明书。
- `editions/`：完整版与内置版的 `edition.json` 版本配置。
- `LICENSE`：开源许可协议。

运行源码需要本机安装 Electron 与 Node.js 环境。发布前可使用 `docs/使用说明书.md` 对照界面检查功能。

## 致谢与许可

Krea2 工作流及其模型/节点依赖由各自的模型作者与 ComfyUI 社区提供。本仓库代码以 `LICENSE` 文件中的许可协议为准。

# K-图鉴

K-图鉴（Krea2 Atlas）是一款 Windows 桌面应用，用来收藏生成图片的封面、展示图与对应提示词，并管理画廊、参考图、AI 提示词与 ComfyUI 工作流。

当前版本：**v1.3.0**

## 两个版本

两版共用同一套源码，区别只在 `app/edition.json`：

- **完整版**（`{"edition":"full"}`）：支持内置 ComfyUI 与内置/本地工作流，也可以在生图页打开“外部设置”连接本机或局域网 ComfyUI，并读取外部 ComfyUI 的用户工作流。
- **内置版**（`{"edition":"builtin"}`）：使用内置 ComfyUI 运行环境与本地 `workflows` 工作流文件夹，可以在本地新建/导入工作流；不提供外部 ComfyUI 连接入口。窗口标题与托盘名称显示为“K-图鉴内置版”。

仓库中的 `app/edition.json` 默认为完整版；需要构建内置版时，把 `editions/builtin/edition.json` 复制为 `app/edition.json` 即可。

## 主要功能

- **案例库**：主页封面横列、搜索、新建案例、编辑与删除；案例包含封面、展示图与提示词。
- **图片管理**：封面只能从本案例的展示图中选择并裁剪为 512×512 JPG；展示图支持添加、拖拽导入、移除与排序；点击图片放大预览，支持滚轮缩放、拖动平移与上一张/下一张切换。支持 PNG、JPG、WebP、GIF、BMP、AVIF，单张不超过 80MB，每个案例最多 24 张展示图。
- **提示词**：正面与负面提示词（可开关负面提示词）；撤销/重做、历史版本查看与恢复；有未保存修改时关闭/退出会先询问；`Ctrl+S` 保存。
- **画廊与选图**：展示 `图库` 文件夹中的图片，支持刷新、选择删除、打开文件夹；案例图片与参考图可从画廊/参考图文件夹选择，也可以从本机其他文件夹导入。
- **参考图文件夹**：程序目录中的 `ReferenceImages` 会在首次使用时自动创建；把找到的参考图放进去，软件会自动按 `参考1`、`参考2`……连续编号，并实时检测新图片。
- **AI 提示词工具**：
  - **一键优化**：整理并扩写提示词为英文摄影写真五段模板，保留已有的 LoRA 激活词；
  - **一键生成**：根据用户输入的关键词自由补全完整提示词；关键词为空时由 AI 自行选择主题创作；支持参考图拆解（导入参考图后由 AI 观察第 1 张图生成提示词）；
  - **建议**：输入修改意见，让 AI 只修改建议涉及的部分；
  - **撤回**：撤回上一步 AI 对提示词框的改动；
  - 可选择模型与深度思考强度，并查看余额与本次 Token 消耗；模板只限定格式与段落结构，不复刻套路元素；保持清晰自然的性别特征，不中性化。
- **工作流文件夹**：`workflows/<工作流名>/` 下包含 `diffusion_models`、`text_encoders`、`vae`、`loras`、`workflow`；`workflow` 下只保留一个 `.json` 工作流。生图页“工作流”下拉框底部提供“新建工作流”，也可以拖入 `.json` 或完整工作流文件夹导入；导入时会校验 JSON 格式、工作流结构与节点支持情况。内置示例包括 Krea2、Qwen 文生图、Qwen 图像编辑；支持 UI 工作流及其子图转换。
- **生图**：支持正面/负面提示词（兼容 `CLIPTextEncode` 与 `TextEncodeQwenImage21`；缺失对应提示词节点时给出提示但不篡改工作流）；8 种常用比例与 720P / 1080P / 2K / 4K 四档分辨率；可在设置页指定默认比例与默认分辨率；支持生成、连续生成、取消、预览缩略图、添加到画廊、添加为新案例或已有案例。
- **参考图输入**：生图页提供“关 / 开 / 编辑”三档开关。`关`使用 0 张参考图；`开`显示 1 个图片框，第 1 张图既可传给工作流的第 1 个图片输入节点，也可供“一键生成”分析；`编辑`显示 2 个图片框，仅在工作流含图片输入节点时可用，按工作流 `LoadImage` 节点顺序传入，只导入 1 张时自动跳过第 2 张；工作流没有图片输入节点时忽略生成时的图片。
- **LoRA 设置**：生图页提供“设置lora”面板，可逐条查看/添加/切换 LoRA，并用 ±0.01 按钮或直接输入调整模型强度与 Clip 强度；右侧将 `loras` 文件夹中的 LoRA 以胶囊列表分为“已选择 / 未选择”，同一个 LoRA 不会重复占用条目，选择已在其他条目使用的 LoRA 时，会清空原条目并把其强度设置移到当前条目。保存后空的 LoRA 加载器自动移除并收起面板；取消/收起未保存的修改会恢复打开前的已保存配置。内置工作流永久保存到 `data/lora-config.json`，外部工作流会直接替换用户工作流的 LoRA 串（仅支持单条 LoRA 串，多条时提示“当前工作流有多个lora串，无法替换”并关闭面板），并自动保留初始备份，可点击“恢复默认”还原。
- **运行状态与资源**：生图页顶部中间显示显存 / 内存 / CPU 占用百分比；连接按钮在启动后变为“关闭工作流”，可关闭由本软件启动的内置 ComfyUI（完整版也支持关闭本机可识别的外部 ComfyUI，局域网地址需手动关闭）。
- **版本公告**：设置页公告卡片会按完整版/内置版显示不同的置顶说明。
- **本地优先**：所有案例、图片、设置与 AI 配置均只保存在本机。

## 下载与运行

在 Release 页面下载对应版本的 Windows x64 压缩包，解压后双击 `K-图鉴.exe` 即可运行（免安装）。

> **关于运行环境与模型**：GitHub 单个 Release 附件上限为 2GB，而完整内置运行环境约 5.5GB、模型与 LoRA 超过 20GB，因此 Release 压缩包只包含程序本体（Electron 运行时 + `resources/app` + 文档），不包含 ComfyUI 运行时、模型、工作流、LoRA、用户数据与画廊图片。使用内置工作流生图时，请把 `comfyui` 运行环境以及 `workflows` 下各工作流目录（含模型与 `workflow/<name>.json`）放到程序目录中；或者直接使用包含这些内容的本地完整发行目录。
>
> - **完整版压缩包**：即使没有内置 ComfyUI 运行环境，也可以在生图页“外部设置”中填写本机或局域网 ComfyUI 地址来使用外部工作流。
> - **内置版压缩包**：需要把 `comfyui` 运行环境与 `workflows` 工作流目录（含模型）放入内置版程序目录后才能使用内置生图；如果内置版与完整版位于同一级目录，且内置版没有自己的 `workflows`，会自动复用完整版目录（`K-图鉴`）中的 `workflows`。内置版没有外部 ComfyUI 入口。

### 程序目录结构

```text
K-图鉴/
  K-图鉴.exe                 主程序
  resources/app/             应用源码（main.cjs、comfy.cjs、renderer 等）
  assets/ locales/ 等        Electron 资源
  comfyui/                   内置 ComfyUI 源码与独立 Python 环境（需自行放入或使用完整发行目录）
  workflows/                 本地工作流文件夹
    Krea2/                   Krea2 动漫生图工作流
      diffusion_models/      主模型
      text_encoders/         文本编码器
      vae/                   VAE
      loras/                 LoRA 模型
      workflow/              只放一个 .json 工作流文件
    Qwen文生图/               Qwen 文生图工作流（目录结构同上）
    Qwen图像编辑/             Qwen 图像编辑工作流（目录结构同上）
  图库/                      画廊图片（使用后生成）
  ReferenceImages/           参考图文件夹；放入图片后自动命名 参考N（首次使用自动创建）
  data/                      用户数据（首次启动生成）
    library.json             案例列表
    media/                   封面与展示图
    settings.json            应用设置
    ai-config.json           AI 供应商配置
    lora-config.json         LoRA 自定义设置（内置工作流）
    lora-workflow-backups/   外部工作流 LoRA 修改前的自动备份
    comfy-config.json        外部 ComfyUI 地址（仅完整版）
    .runtime/                内置 ComfyUI 运行日志、临时输出、输入与缓存
```

内置的 Qwen 工作流以 UI 工作流（含子图）形式保存，生成时会通过 ComfyUI `/object_info` 转换为 API 格式；软件打包了节点白名单 `resources/app/comfy/comfy-node-types.json`（基于 ComfyUI 0.37.0 并补充 Qwen 相关节点），用于导入/选择工作流时检查节点支持情况。

## 外部 ComfyUI（仅完整版）

在生图页点击“外部设置”，填写 ComfyUI 地址（默认 `http://127.0.0.1:8188`），保存并连接后即可在“工作流”下拉框中选择外部 ComfyUI 的用户工作流。外部工作流文件放在 ComfyUI 的 `user/default/workflows` 目录，点击“刷新列表”重新读取。点击“改回内置”可切回本地 `workflows`。

外部工作流适配常见基础节点：

`UNETLoader`、`CLIPLoader`、`VAELoader`、`LoadImage`、`CLIPTextEncode`、`TextEncodeQwenImage21`、`LoraLoader`、`EmptyLatentImage`（及其他 `Empty*Latent` 图像节点）、`ResolutionSelector`、`KSampler` / `KSamplerAdvanced`、`VAEDecode`、`SaveImage`、`SaveImageAdvanced` 等。

- 提示词会沿采样器的 `positive` / `negative` 输入向上游查找文本编码节点并写入；缺少某一方向的文本节点时会提示，但不强行注入。
- 分辨率会写入 `Empty*Latent*` 的 `width` / `height` 或 `ResolutionSelector` 的 `aspect_ratio` / `megapixels` / `multiple`（保留工作流原有的 `multiple` 值）；采样器的 `cfg` 等参数保持工作流原值。
- 工作流含 `LoadImage` 节点时，参考图会按节点 ID 顺序上传到 ComfyUI 并写入对应 `image` 输入；没有图片节点时忽略参考图。
- 外部工作流也支持“设置lora”：保存时直接修改外部 ComfyUI 的 `user/default/workflows` 中对应工作流文件，要求工作流中只有一条 LoRA 串；若存在多条 LoRA 串会提示无法替换。首次修改前会在本地 `data/lora-workflow-backups/` 保存备份，“恢复默认”会把该备份写回外部工作流。
- 包含自定义节点、特殊节点、多个采样器、子图或非上述节点的复杂/特殊工作流可能无法生成，请使用内置 Krea2 / Qwen 工作流或改造工作流后再试。

## 数据与备份

两个版本的用户数据都在各自程序目录内；完整版的数据目录与程序目录相同。备份时复制 `data`、`图库` 与 `ReferenceImages` 即可，如需连同模型与工作流一起迁移则复制整个程序目录（或 `workflows` 目录）。

AI 供应商 API Key 保存在本机 `data/ai-config.json`，不会上传到任何第三方；一键优化/一键生成/建议时仅向所选供应商的接口发送请求。当使用参考图进行 AI 拆解时，第 1 张参考图会发送给当前 AI 供应商用于分析，请确认图片中不含不希望对外发送的隐私信息。

## 源码与开发

- `app/`：应用完整源码（Electron 主进程、预加载脚本、渲染进程与内置脚本）。
- `docs/使用说明书.md`：详细使用说明书。
- `editions/`：完整版与内置版的 `edition.json` 版本配置。
- `LICENSE`：开源许可协议。

运行源码需要本机安装 Electron 与 Node.js 环境。发布前可使用 `docs/使用说明书.md` 对照界面检查功能。

## 致谢与许可

Krea2 与 Qwen 工作流及其模型/节点依赖由各自的模型作者与 ComfyUI 社区提供。本仓库代码以 `LICENSE` 文件中的许可协议为准。

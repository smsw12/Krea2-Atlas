# Krea2图鉴

**Krea2 Atlas** —— 一款为 Krea2 图片与提示词打造的本地收藏、整理与生图桌面应用。

灰白磨砂玻璃风格，单文件便携运行。把生成的好图、封面、提示词与历史版本收进自己的图鉴里；连接本机 ComfyUI 的 Krea2 实例，还能直接在软件内生图、连续生成、挑图、存进画廊或案例。

![Krea2图鉴首页](docs/images/home.png)

## 功能亮点

### 案例收藏
- 横向滚动的案例卡片，案例再多也不会挤在一起；支持按名字实时子串搜索
- 封面方形裁剪框：拖动、滚轮、滑块缩放，保存为 512×512 JPG
- 封面与展示图**优先从画廊挑选**，需要时再点“其他文件夹”选择本地图片；也可直接拖入
- 正面 / 负面提示词双栏编辑，可上下移动开关；支持撤销、重做与历史版本回退
- 保存后自动收起详情页，点击案例再打开

### 画廊
- 显示应用 `图库` 文件夹里的图片（界面中称为“画廊”，文件夹沿用“图库”以兼容下载流程）
- 新图片不会自动出现，点击右上角圆形刷新按钮后才加载
- 点击查看大图、勾选删除、打开文件夹
- 删除后剩余图片自动重命名连续编号（精品1、精品2……）

![画廊](docs/images/gallery.png)

### 生图（ComfyUI · Krea2）
- 自动检测本机 Comfy Desktop 的 Krea2 实例，检测到已安装但未运行时会自动拉起
- 也可手动填写 ComfyUI 地址或安装目录
- 自动收集可用工作流：近期画布草稿、已保存工作流、最近一次生成历史工作流、内置 Krea2 工作流
- 比例与分辨率档位沿用 Krea2 插件设置，默认 16:9 横图 / 1280×720
- 单次生成、连续生成、取消生成；关闭生图页不影响后台生成
- 结果先进入右侧预览区，不自动入库；可保存到画廊或存为案例（新建案例自动带入提示词，或添加到已有案例）
- 多张预览缩略图横向滚动：点击切换、悬停看提示词、右键“填入这组提示词”、放大查看、删除当前 / 全部删除
- “导入提示词”可从已有案例中选择，仅注入该案例已有的正/负面提示词

![生图](docs/images/gen-result.png)

### 桌面体验
- 关闭窗口不退出，驻留右下角系统托盘；托盘菜单可重新打开或彻底退出
- 系统托盘、窗口、exe 与桌面快捷方式统一使用黑 K 图标
- 数据全部保存在本地，无需登录、无需联网即可管理案例

## 快速开始

1. 打开 [Releases](../../releases/latest)，下载 `Krea2-Atlas-v1.0.0-win-x64.zip`
2. 解压到一个固定文件夹（例如 `D:\Krea2图鉴`）
3. 运行 `Krea2图鉴.exe`
4. 首次启动会自动创建空的 `data` 与 `图库` 文件夹

> 生图功能需要本机安装 Comfy Desktop 以及名为 `Krea2` 的实例（或手动填写 ComfyUI 地址）。不安装也可正常使用全部案例管理与画廊功能。

详细操作见 [使用说明书](docs/使用说明书.md)。

![案例详情](docs/images/detail.png)

## 系统要求

- Windows 10 / 11 x64
- 已打包为 Electron 45 便携应用，无需安装 Node.js 或 Python
- 生图：本机可用的 ComfyUI（Krea2 实例，默认 `http://127.0.0.1:8188`）

## 数据与备份

- 案例数据：`data/`（`library.json` + `media/` 图片）
- 画廊图片：`图库/`（可通过环境变量 `KREA2_GALLERY_DIR` 修改）
- 数据目录可通过环境变量 `KREA2_DATA_DIR` 修改
- 备份时直接复制 `data` 和 `图库` 两个文件夹即可

## 项目结构

```
app/                    Electron 应用源码（直接运行，无需构建）
  main.cjs              主进程：窗口、托盘、协议、IPC、ComfyUI 服务
  preload.cjs           安全桥接 API
  library.cjs           案例数据读写、媒体导入、历史清理
  comfy.cjs             ComfyUI 实例发现、启动、工作流解析与生成
  comfy-draft.cjs       ComfyUI 画布草稿（LevelDB）读取与 UI→API 工作流转换
  gallery-renumber.cjs  画廊删除后的连续重命名
  comfy/                Krea2 内置工作流与进程辅助脚本
  renderer/             界面（HTML / CSS / JS）
docs/
  使用说明书.md          完整图文操作说明
  images/               文档截图
```

## 开发与运行

界面与主进程均为原生 JavaScript，不需要编译：

```powershell
# 在本目录内放置 Electron 运行时后（或解压 Release 便携包后替换 app 目录）
Krea2图鉴.exe
```

应用基于 Electron 45.7.0。你可以将 Release 包中的 `resources/app` 替换为仓库里的 `app/` 目录来调试。

## 下载与反馈

- 下载最新版：[Releases](../../releases/latest)
- 问题反馈：[Issues](../../issues)

## 许可

本项目源码基于 MIT License 发布；Electron / Chromium 等第三方组件遵循其各自的开源许可（见发布包中的 `LICENSE` 与 `LICENSES.chromium.html`）。

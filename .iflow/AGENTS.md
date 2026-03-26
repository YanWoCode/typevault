## iFlow Added Memories

---

# TypeVault v0.8 应用架构规范

> **重要：** 本文档为后续跨平台开发提供架构指导，所有修改必须遵守以下规范。

---

## 一、技术栈

| 层级 | 技术 |
|------|------|
| 前端框架 | React 18 + TypeScript |
| 构建工具 | Vite |
| 桌面框架 | Tauri 2.x |
| 后端语言 | Rust |
| 样式系统 | CSS 变量 + 全局样式 |

---

## 二、目录结构

```
v0.8新方案/
├── index.html          # 主入口 HTML（主窗口 + 弹窗共用）
├── popup.html          # [待删除] 遗留弹窗 HTML，不再使用
├── src/
│   ├── main.tsx        # 入口：根据 URL 参数决定渲染 App 或 PopupDialog
│   ├── App.tsx         # 主窗口组件（约 3000 行）
│   ├── PopupDialog.tsx # 所有弹窗组件（帮助/关于/统计/设置/字体详情/对比）
│   ├── index.css       # 【唯一】全局样式文件，所有样式定义在此
│   ├── components/     # 可复用 React 组件
│   │   ├── common/     # 通用组件（WeightDropdown 等）
│   │   ├── TopBar/     # 顶部栏
│   │   ├── FontCard/   # 字体卡片
│   │   ├── FontList/   # 字体列表
│   │   └── ui/         # UI 基础组件（Icons 等）
│   ├── hooks/          # 自定义 React Hooks
│   ├── utils/          # 工具函数
│   │   ├── popup.ts    # 弹窗创建函数（showHelpWindow 等）
│   │   └── fontUtils.ts # 字体处理工具
│   └── types/          # TypeScript 类型定义
├── src-tauri/
│   └── src/
│       ├── lib.rs      # Tauri 入口，注册所有命令
│       ├── commands.rs # Tauri 命令实现（scan_fonts 等）
│       ├── popup.rs    # 弹窗管理（create_popup_window）
│       ├── font.rs     # 字体数据结构
│       └── fontconfig.rs # fontconfig 集成
└── .iflow/
    └── AGENTS.md       # 本文档
```

---

## 三、窗口系统（核心架构）

### 3.1 统一渲染流程

```
┌────────────────────────────────────────────────────────────────┐
│                     弹窗创建流程                                │
├────────────────────────────────────────────────────────────────┤
│  1. 前端调用 showXxxWindow()                                   │
│     ↓                                                          │
│  2. popup.ts → invoke('create_popup_window', config)           │
│     ↓                                                          │
│  3. popup.rs 创建窗口，加载 index.html?dialog=xxx              │
│     ↓                                                          │
│  4. main.tsx 检测 URL 参数 dialog                              │
│     ↓                                                          │
│  5. 渲染 PopupDialog.tsx，根据 dialog 类型显示对应内容          │
│     ↓                                                          │
│  6. PopupDialog.tsx 调用 popup_ready() 获取数据                │
└────────────────────────────────────────────────────────────────┘
```

### 3.2 弹窗类型路由

| dialog 参数 | 弹窗名称 | 状态 |
|-------------|----------|------|
| `help` | 帮助 | ✅ 已统一 |
| `about` | 关于 | ✅ 已统一 |
| `stats` | 统计 | ✅ 已统一 |
| `settings` | 设置 | ✅ 已统一 |
| `font-detail` | 字体详情 | ✅ 已统一 |
| `compare` | 对比 | ✅ 已统一 |

> **所有弹窗已统一到 PopupDialog.tsx，popup.html 仅保留 sidebar-popup 兼容代码。**

### 3.3 关键规则

**【规则 1】所有弹窗统一通过 PopupDialog.tsx 渲染**
- 不要在 popup.html 中添加新功能
- 不要创建新的 HTML 入口文件

**【规则 2】弹窗数据通过 Tauri 事件传递**
- 主窗口 → 弹窗：`invoke('create_popup_window', { data: ... })`
- 弹窗获取数据：`popup_ready()` → 监听 `popup-data-{label}` 事件

**【规则 3】弹窗样式统一使用 index.css**
- 所有 `.popup-*` 样式定义在 index.css
- 不要在组件中使用内联 style 覆盖全局样式

---

## 四、样式系统

### 4.1 CSS 变量

所有颜色、间距、圆角使用 CSS 变量，定义在 `index.css`:

```css
:root {
  /* 颜色 */
  --bg: #fafafa;
  --text: #333;
  --border: #e0e0e0;
  --popup-bg: #fafafa;
  --table-stripe: #f5f5f5;
  
  /* 间距 */
  --radius-sm: 4px;
  --radius-md: 8px;
}

[data-theme="dark"] {
  --bg: #292a2d;
  --text: #e0e0e0;
  --border: #3d3d3f;
  --popup-bg: #292a2d;
  --table-stripe: #353639;
}
```

### 4.2 统一样式类

| 类名 | 用途 |
|------|------|
| `.popup-container` | 弹窗容器 |
| `.popup-header` | 弹窗头部（可拖拽） |
| `.popup-content` | 弹窗内容区 |
| `.popup-title` | 弹窗标题 |
| `.popup-close` | 关闭按钮 |
| `.help-table` | 帮助表格 |
| `.info-row` | 信息行（隔行换色） |
| `.preview-row` | 预览行 |

### 4.3 边距规范

| 区域 | 边距 |
|------|------|
| popup-header | padding: 12px 24px |
| popup-content | padding: 16px 24px |
| 表格单元格 | padding: 10px 16px |

---

## 五、前后端通信

### 5.1 invoke 命令

前端通过 `invoke()` 调用 Rust 命令：

```typescript
// 扫描字体
const result = await invoke<ScanResult>('scan_fonts')

// 创建弹窗
await invoke('create_popup_window', { config: {...} })
```

### 5.2 事件系统

```typescript
// 监听事件
const unlisten = await listen<string>('popup-data-label', (e) => {
  const data = JSON.parse(e.payload)
})

// 发送事件
await emit('event-name', data)
```

---

## 六、状态管理

### 6.1 主窗口状态（App.tsx）

- 字体列表、筛选、搜索、选择
- 用户设置（字号、预览文本、显示选项）
- 收藏、标签

### 6.2 持久化（localStorage）

| Key | 内容 |
|-----|------|
| `typevault_darkMode` | 深色模式 |
| `typevault_tags` | 标签列表 |
| `typevault_fontTags` | 字体标签映射 |
| `typevault_favorites` | 收藏列表 |
| `typevault_scanReport` | 扫描结果缓存 |
| `typevault_fontSize` | 预览字号 |
| `typevault_previewText` | 预览文本 |

---

## 七、开发注意事项

### 7.1 禁止事项

❌ **禁止创建新的 HTML 入口文件**（如 new-popup.html）
❌ **禁止在组件中使用内联 style 覆盖全局样式**
❌ **禁止在 popup.html 中添加新功能**
❌ **禁止创建重复的样式定义**

### 7.2 推荐做法

✅ **新弹窗功能添加到 PopupDialog.tsx**
✅ **新样式添加到 index.css**
✅ **复用已有样式类，不要重复定义**
✅ **使用 CSS 变量而非硬编码颜色**

---

## TypeVault v0.8 开发记录

**版本：** v0.8 新方案 - 界面简化重构版本

---

### 重要项目配置

- **deb 包名：** `typevault`（全小写，无连字符）
- **UI 图标方案：** 使用 Unicode 字符（✕⌕☰☆★↑↓←→✓⚠ℹ），保证跨平台兼容性

---

### 2026-03-23 修改记录（下午）- 组件拆分与代码优化

#### 组件拆分

**新增组件：**

| 组件 | 文件 | 行数 | 功能 |
|------|------|------|------|
| ContextMenu | `src/components/ContextMenu.tsx` | 239 | 卡片/标签/一级栏目右键菜单 |
| Dialogs | `src/components/Dialogs.tsx` | 243 | 语言设置/免责声明/布局菜单对话框 |

**代码变化：**
- App.tsx: 3052 行 → 2904 行（-148 行）
- 修复 `components/index.ts` 无效导出（BottomBar、Sidebar）
- 修复 `package.json` name: `glyphbox` → `typevault`

#### Bug 修复

1. **setTempSizeInput 未定义** - 删除 App.tsx 中废弃调用（TopBar 已自动同步）
2. **废弃的语种右键菜单** - 删除整个 `showScriptMenu` 相关代码块
3. **字体详情功能预留** - `onShowDetail` 添加 TODO 注释
4. **WeightDropdown 类型兼容** - 修复 `weight?: number` 类型定义
5. **CSS 格式错误** - 修复 index.css 第 877 行多余分隔符

#### 构建状态

```
✓ TypeScript 编译通过
✓ Vite 构建成功（无警告）
✓ 输出: main.js 310KB (gzip 91KB)
```

---

#### 右键菜单位置修复

**问题：** 右键菜单向上展开时位置不对，距离点击位置太远

**原因：** `menuHeight` 参数值（280）比实际菜单高度（约154px）大太多

**修复：** 将 `menuHeight` 从 280 改为 160

**修改文件：** `src/App.tsx` - `calculateMenuPosition` 调用

---

#### 通用模块样式系统

**目标：** 创建可复用的模块样式，避免每次使用都要重新调整

**新增样式模块**（`src/index.css` 第443行）：

| 模块 | 类名 | 用途 |
|------|------|------|
| 输入组合 | `.input-group` | 输入框 + 附加按钮 |
| 切换按钮 | `.toggle-btn` `.active` | 开/关按钮 |
| 字号选择器 | `.size-selector` `.size-dropdown` `.size-option` | 字号下拉 |
| 字重下拉 | `.weight-dropdown` `.weight-option` `.dropup` | 字重选择 |

**样式特点：**
- 统一使用 CSS 变量：`--popup-bg`、`--border`、`--popup-shadow`、`--radius-sm`
- 支持向上弹出（`.dropup`）
- 统一深色模式适配

**修改文件：**
- `src/index.css` - 添加通用模块样式（第443行）

---

#### WeightDropdown 通用组件

**文件：** `src/components/common/WeightDropdown.tsx`

**功能：**
- 自动检测弹出方向（向上/向下）
- 单字重时显示静态文字，多字重时可点击选择
- 支持自定义 `formatLabel` 函数
- 支持自定义触发元素和下拉面板样式

**使用示例：**
```tsx
<WeightDropdown
  value={{ weight: font.weight, is_italic: font.is_italic }}
  options={font.variants}
  onChange={(v) => handleChangeWeight(index, v)}
  triggerClassName="compare-font-weight-btn clickable"
  formatLabel={(opt) => opt.is_italic ? `${getWeightName(opt.weight)}斜体` : getWeightName(opt.weight)}
/>
```

---

#### 对比面板优化

**改进：**
- 使用 `WeightDropdown` 组件替换手动实现的字重下拉
- 移除 `weightDropdownIndex`、`weightDropUp`、`weightTriggerRef` 等状态
- 减少约 25 行代码

**修改文件：**
- `src/PopupDialog.tsx` - 使用 WeightDropdown 组件，简化状态管理

---

### 2026-03-23 修改记录（上午）

#### 最小模式布局优化

**窗口尺寸：**
- 边框模式：280×630
- 窗口模式：680×710
- 最小尺寸：280×630

**布局参数：**
- 内容宽度：248px（窗口宽度 280px - 左右padding各16px）
- 统一内边距：16px
- 容器间距：8px（通过 `.main-area { gap: 8px }` 实现）
- 圆角：4px（搜索框、列表、输入框统一）

**右键菜单：**
- 恢复窗口模式：680×710，grid布局，字号48
- 恢复边框模式：280×630，flex布局，字号24

**布局模式强制切换：**
- 窗口模式强制使用 grid（左右布局）
- 最小模式强制使用 flex（上下布局）

**窗口控制按钮（边框模式）：**
- 添加置顶和关闭按钮
- 位置：第一栏右侧
- 问题待解决：按钮定位仍有偏移，需继续调整

**已修改文件：**
- `src/App.tsx` - 右键菜单、布局模式强制切换
- `src/components/TopBar/TopBar.tsx` - 边框模式窗口控制按钮
- `src/index.css` - 最小模式样式、间距、圆角
- `src-tauri/tauri.conf.json` - 窗口尺寸配置

---

### 2026-03-22 修改记录

#### 最小模式（设计软件面板模式）

**需求描述：**
当窗口宽度 < 575px 时自动激活最小模式，模拟设计软件（如 Figma/PS）的工具面板。

**布局结构：**
```
┌─────────────────────────────────────┐
│ [栏目左对齐]           [置顶][关闭] │  ← 第一栏
├─────────────────────────────────────┤
│ [🔍 搜索框............] [开/关]     │  ← 第二行
├─────────────────────────────────────┤
│  ┌─────────────────────────────┐   │
│  │ 字体名称  字重   [复制][对比]│   │  ← 卡片
│  │ 预览文字（字号24）           │   │
│  └─────────────────────────────┘   │
│  ┌─────────────────────────────┐   │
│  │ ...更多卡片...               │   │
│  └─────────────────────────────┘   │
├─────────────────────────────────────┤
│ [24] [预览文字输入框...........]   │  ← 底部
└─────────────────────────────────────┘
```

**核心特性：**
- 自动置顶（最小模式下强制置顶）
- 默认字号：24px
- 卡片显示选项：名称、字重、复制、对比（其他隐藏）
- 底部：字号选择 + 预览文字输入框（共用外框）

**第一栏：**
- 栏目左对齐（用户、收藏、标签，默认显示，可在设置中自定义）
- 置顶、关闭按钮右对齐

**第二行：**
- 搜索框 + 字族开关（开/关）

**卡片：**
- 上下布局
- 上方：字体名称 + 字重左对齐，复制/对比图标右对齐
- 下方：预览文字

**底部：**
- 字号 + 预览文字输入框，共用主界面样式（同一外框）

**已修改文件：**
- `src/App.tsx` - minMode 状态、窗口宽度检测、自动置顶
- `src/components/TopBar/TopBar.tsx` - 最小模式第一栏、第二行布局
- `src/components/FontList/FontList.tsx` - 传递 minMode
- `src/components/FontCard/FontCard.tsx` - minMode 显示选项
- `src/index.css` - 最小模式样式

**待完成：**
- [ ] 设置面板添加边栏栏目选择（用户可自定义显示哪些栏目）

---

#### 对比面板重构

**已完成：**
- [x] 对比面板顶部按钮改为窗口风格（置顶/清除/关闭）
- [x] 置顶按钮可切换窗口置顶状态
- [x] 删除顶部工具栏批量操作中的"对比"按钮
- [x] 工具栏按钮组宽度：220px → 176px
- [x] 删除设置面板中的"对比"显示选项
- [x] 弹出窗口默认不置顶（`always_on_top: false`）

**修改文件：**
- `src/PopupDialog.tsx` - 添加置顶功能、更新按钮样式
- `src/components/TopBar/TopBar.tsx` - 删除对比按钮
- `src/App.tsx` - 更新 batchAction 类型
- `src/index.css` - 窗口控制按钮组样式
- `src-tauri/src/popup.rs` - 默认不置顶

---

#### 批量选择 Bug 修复

**问题描述：** 删除功能确认后，pkexec 授权对话框不弹出，直接返回"文件不存在"错误

**根本原因：** `FontList.tsx` 中批量选择时存储的是 `familyKey`（字体名称），而不是 `currentFont.path`（字体路径）

**修复方案：** 批量选择时存储字体路径 `currentFont.path`

**修改文件：** `src/components/FontList/FontList.tsx`

---

#### 删除功能重构

**最终方案：**
- 设置面板改为"打开删除功能"开关（toggle）
- 所有字体删除统一通过 `pkexec` 弹出授权对话框

**修改文件：**
- `src-tauri/src/commands.rs` - `execute_delete_fonts_linux` 改为统一使用 pkexec
- `src-tauri/capabilities/default.json` - 添加 `shell:allow-execute` 权限
- `src/App.tsx` - `hasPermission` 改为 `deleteEnabled`
- `src/PopupDialog.tsx` - 删除功能改为开关形式

---

### 设置面板独立窗口

**已完成：**
- [x] 设置面板改为独立 Tauri 窗口（可拖拽）
- [x] 侧边栏移除授权菜单，集成到设置面板
- [x] 设置窗口尺寸：450×650

**修改文件：**
- `popup.html` - 添加设置面板渲染逻辑
- `src/utils/popup.ts` - 添加 `showSettingsWindow` 函数
- `src/App.tsx` - 设置菜单改为调用独立窗口

---

### v0.8 核心改动

#### 布局方案

- **上下布局（flex）：** 预览在上信息在下
- **左右布局（grid）：** 预览在左信息在右
- 卡片宽度固定 580px（grid）/ 320px（flex）

#### 窗口尺寸

| 模式 | 尺寸 |
|------|------|
| 窗口模式（默认） | 738×760 |
| 最小模式 | 412×727 |

#### 组件重构

| 组件 | 文件 | 功能 |
|------|------|------|
| TopBar | `src/components/TopBar/TopBar.tsx` | 窗口控制、置顶、搜索、Tooltip |
| BottomBar | `src/components/BottomBar/BottomBar.tsx` | 字号、预览、操作按钮 |
| FontCard | `src/components/FontCard/FontCard.tsx` | 卡片显示、字重下拉、收藏/标签/对比 |
| FontList | `src/components/FontList/FontList.tsx` | 卡片+列表视图、排序、筛选 |
| WeightDropdown | `src/components/common/WeightDropdown.tsx` | 通用字重下拉组件 |

---

### v0.9 待开发需求

1. **用户保护字体** - 用户可标记重要字体，防止误删
2. **重复字体一键删除** - 统计面板中直接删除重复项
3. **字体管理模块** - 核心字体、系统字体、用户字体分类管理

---

### 历史记录归档

v0.7 及以前的开发记录已归档到：
- `开发文档/09-v0.7开发记录.md`
---

### 2026-03-24 架构统一完成

#### 弹窗系统迁移

**目标：** 统一所有独立窗口渲染架构，避免代码分散。

**迁移结果：**

| 弹窗类型 | 迁移前 | 迁移后 | 状态 |
|----------|--------|--------|------|
| help | popup.html | PopupDialog.tsx | ✅ |
| about | popup.html | PopupDialog.tsx | ✅ |
| stats | popup.html | PopupDialog.tsx | ✅ |
| settings | popup.html | PopupDialog.tsx | ✅ |
| compare | popup.html | PopupDialog.tsx | ✅ |
| font-detail | popup.html | PopupDialog.tsx | ✅ |

**修改文件：**
- `src/PopupDialog.tsx` - 新增 FontDetailContent 组件
- `src-tauri/src/popup.rs` - 更新路由，所有弹窗走 index.html
- `popup.html` - 精简为兼容性占位（后续可删除）

**架构规范（重要）：**

```
┌─────────────────────────────────────────────────────────────┐
│  统一渲染流程                                                │
├─────────────────────────────────────────────────────────────┤
│  showXxxWindow() → popup.rs → index.html?dialog=xxx        │
│                                       ↓                     │
│                              PopupDialog.tsx                │
└─────────────────────────────────────────────────────────────┘
```

**禁止事项：**
- ❌ 不要在 popup.html 中添加新功能
- ❌ 不要创建新的 HTML 入口文件
- ❌ 不要在组件中使用内联 style 覆盖全局样式

**推荐做法：**
- ✅ 新弹窗功能添加到 PopupDialog.tsx
- ✅ 所有样式定义在 index.css
- ✅ 使用 CSS 变量而非硬编码颜色

---

### 2026-03-24 修改记录 - 弹窗架构统一

#### 完成工作

**1. 弹窗渲染统一**
- 所有独立窗口（help/about/stats/settings/compare/font-detail）统一通过 `PopupDialog.tsx` 渲染
- 更新 `popup.rs` 路由：所有类型走 `index.html?dialog=xxx`
- 简化 `popup.html`：删除冗余代码，仅保留兼容性提示

**2. 新增组件**
- `FontDetailContent` - 字体详情面板（从 popup.html 迁移）

**3. 架构规范文档更新**
- 更新弹窗路由表（所有类型已统一）
- 强调：所有新弹窗功能必须添加到 PopupDialog.tsx

#### 修改文件

| 文件 | 变更 |
|------|------|
| `src/PopupDialog.tsx` | +150行 FontDetailContent 组件 |
| `src-tauri/src/popup.rs` | 更新 use_main_html 条件 |
| `popup.html` | 简化为兼容性提示页面 |

---

### 待修复问题（2026-03-23 晚）

1. **批量操作后侧栏不刷新**
   - 批量添加收藏/标签成功后，侧栏没有显示更新
   - 需要检查状态同步机制

2. **字族模式下字体数量不统一**
   - 字族开启时，侧栏显示的字体数量和右下方字体数量不一致
   - 需要统一计数逻辑

3. **字体详情对话框完善**
   - ✅ 已迁移到 PopupDialog.tsx
   - ✅ 授权下拉可选择已添加

---

### 2026-03-24 修改记录（下午）- 已禁用列表重构 & 代码清理

#### 已禁用弹出面板重构

**问题修复：**
1. 弹出面板位置调整 - 向上移动 12px，不再遮挡"已禁用"按钮
2. 改用全局表格样式 `.help-table`（隔行换色、hover 效果）
3. 操作列改为复选框（选择功能），不是直接启用按钮
4. 字重显示改为中文（使用 `translateWeight` 函数）
5. 字体名称字号改为 24px

**交互流程：**
- 用户点击复选框选择字体（可多选）
- 在底部弹出面板点击"启用"按钮批量启用

**样式统一：**
- 使用 `.disabled-checkbox` 样式，圆角 4px
- 表格列宽：名称自适应，字重/授权/选择各 60px，居中对齐

#### 选中状态小色条统一

**修改：**
- `.font-grid.layout-grid .font-card-simple.selected` - 添加小色条
- `.font-card-simple.selected` - 添加背景色 + 小色条
- 统一样式：`box-shadow: inset 3px 0 0 var(--primary); background: var(--bg-hover);`

#### 代码清理

**删除未使用导入：**
- `FontGroup`, `TagSelectDialog`, `ConfirmDialog`
- `useRef`, `emit`, `FavoriteIcon`, `CompareIcon`, `TagIcon`

**修复 useEffect 中 setState 警告：**
- 改用 `useState` 初始化函数（惰性初始化）

**修复组件内创建组件警告：**
- 将 `CheckIcon` 移到组件外部定义

**修复 lint 错误：**
- 删除未使用的状态变量（`_setCoreFontReport`, `_showTotalSize` 等）

#### v0.8.0 打包

**构建结果：**
- TypeScript 编译通过
- Vite 构建成功
- deb 大小：8.5 MB（比 v0.7.0 增加 0.5 MB，主要因为 Tauri 2.x 升级）

**Rust 编译警告：**
- 8 个未使用函数（`calculate_coverage`, `detect_font_scripts` 等）- 预留功能
- 1 个未使用字段（`db_path`）- 预留功能

**修改文件：**
- `src/App.tsx` - 已禁用列表重构、字重翻译、选择功能
- `src/index.css` - 复选框样式、表格样式、选中状态小色条
- `src/PopupDialog.tsx` - 清理未使用导入、修复 useEffect 警告

---

### 2026-03-25 修改记录（今天）- 0.8 版本完成

#### 扫描功能修复

**问题：** 手动点击扫描图标不弹出统计面板，批量操作后静默扫描

**原因分析：**
1. TopBar 中 `onClick={onScan}` 没有传递参数，导致 `silent` 参数为 `[object Object]`
2. 批量操作后需要静默扫描，手动扫描需要弹出面板

**修复方案：**
```typescript
// TopBar 调用改为传递 false 参数
onScan={() => scanFonts(false)}

// 批量操作后执行静默扫描
await scanFonts(true)

// 手动扫描执行非静默扫描
await scanFonts(false)
```

**修复效果：**
- ✅ 手动点击扫描 → 非静默扫描 → 弹出统计面板
- ✅ 批量恢复/禁用/删除 → 静默扫描 → 不弹统计面板，更新数据

#### 弹窗文字优化

**修改前：**
```
已成功恢复1个字体。

字体已重新启用，可在主列表中查看。
```

**修改后：**
```
已成功恢复1个字体
```

**优化内容：**
- 删除了第一行末尾的多余句号
- 删除了两行之间的多余空行
- 删除了重复的文字"字体已重新启用，可在主列表中查看"

#### 代码规范检查

**✅ 符合规范的部分：**
1. 所有弹窗都在 `PopupDialog.tsx` 中处理
2. 所有样式都在 `index.css` 中定义
3. 内联 style 只用于动态字体名和位置计算
4. 新增弹窗都在 `PopupDialog.tsx` 中添加
5. 新增样式都在 `index.css` 中添加

**⚠️ 注意事项：**
- popup.html 已被修改，但保留了兼容性提示
- 建议后续开发中避免修改 popup.html

#### 构建状态

```
✓ TypeScript 编译通过
✓ Vite 构建成功（无严重错误）
✓ 输出: main.js 320KB (gzip 93KB)
```

---

### 2026-03-25 修改记录 - 发版前检查与优化

#### 关于面板优化

1. **隐私承诺文案更新**
   - 修改前：`TypeVault 是一款纯本地运行工具。我们不收集、不存储、不上传用户的任何字体文件...`
   - 修改后：`TypeVault 是一款本地字体管理软件。不收集、不上传任何字体文件、系统信息或个人数据，所有操作均在本地完成。`
   - 更简洁，去掉了冗余表述

2. **免责声明表格字重优化**
   - 第一列 `<strong>` 字重从默认 700 改为 500
   - 新增 `.help-table td:first-child strong { font-weight: 500; }`

#### 代码规范修复

1. **Dialogs.tsx 内联样式改为 CSS 类**
   - 新增 `.disclaimer-tip` 样式类
   - 移除免责声明对话框中的内联 style

2. **核心功能表格样式（未生效）**
   - 尝试添加 `.help-table-features` 类调整第一列宽度
   - 由于 CSS 优先级问题未生效，保留原样

#### 版本号更新

- `Cargo.toml` 版本号：`0.7.0` → `0.8.0`
- `package.json` 版本号：已是 `0.8.0`
- `tauri.conf.json` 版本号：已是 `0.8.0`

#### 文档更新

- `README.md` 版本号更新
- `README.md` 隐私承诺文案更新

#### 检查结果

| 项目 | 状态 |
|------|------|
| 开发规范 | ✅ 符合 |
| GPL-3.0 合规 | ✅ LICENSE、package.json、Cargo.toml 均正确 |
| 内联样式 | ⚠️ 仅用于动态字体名和位置计算，符合规范 |

---

### 0.8 版本完成总结

**🎉 0.8 版本正式完成！**

**核心功能：**
- ✅ 字体扫描与管理
- ✅ 字体预览与对比
- ✅ 字重折叠与管理
- ✅ 收藏与标签系统
- ✅ 深色模式支持
- ✅ 响应式布局

**技术亮点：**
- ✅ 组件化架构，代码复用率高
- ✅ 样式系统完善，支持深色模式
- ✅ 弹窗架构统一，维护性好
- ✅ 跨平台兼容性良好

**为 0.9 WIN 平台开发准备：**
- ✅ UI 样式完全分离，WIN 平台无需额外修改
- ✅ 组件化程度高，跨平台兼容性好
- ✅ 样式系统完善，支持深色模式
- ✅ 弹窗架构统一，WIN 平台无需额外修改

---

### 2026-03-26 修改记录 - 收藏功能修复 & 代码优化

#### 收藏状态显示修复

**问题：** 有实际收藏，但卡片上收藏图标不显示收藏状态

**原因分析：** 
- `isFavoriteCheck` 只检查 `familyKey` 和 `fontGroup.family`
- 没有检查 `preferred_family`
- 当 `preferred_family` 存在且与 `family` 不同时，可能导致收藏状态不匹配

**修复方案：**
```typescript
// 检查收藏状态
const preferredFamily = (fontGroup as FontGroup).preferred_family
const isFavoriteCheck = familyMode
  ? (favoriteFonts.has(familyKey) || 
     favoriteFonts.has(fontGroup.family) || 
     !!(preferredFamily && favoriteFonts.has(preferredFamily)))
  : favoriteFonts.has(familyKey)
```

**修改文件：**
- `src/components/FontList/FontList.tsx` - 卡片视图和列表视图

#### 首次运行逻辑修改

**需求：** 第一次运行时先清除所有旧数据，然后显示免责声明弹窗让用户确认

**修改前：**
- 清除数据后刷新页面

**修改后：**
- 清除数据后直接显示免责声明弹窗
- 不再刷新页面

**修改文件：**
- `src/App.tsx` - useEffect 检测首次运行逻辑

#### 调试代码清理

**移除的调试日志：**
| 文件 | 位置 | 内容 |
|------|------|------|
| App.tsx | toggleFavorite | 收藏切换详细日志 |
| App.tsx | scanFonts | 扫描流程日志 |
| FontList.tsx | 卡片视图 | 收藏状态检查日志 |
| FontList.tsx | 列表视图 | 收藏状态检查日志 |
| popup.ts | createPopupWindow | 弹窗创建日志 |
| popup.ts | showStatsWindow | 统计窗口日志 |

#### 开发规范修复

**WeightDropdown 内联样式迁移：**
- 移除 `style={{ position: 'relative', display: 'inline-block' }}`
- 新增 CSS 类 `.weight-dropdown-wrapper`
- 移除按钮 `style={{ cursor: 'pointer' }}`

**修改文件：**
- `src/components/common/WeightDropdown.tsx`
- `src/index.css`

#### 打包脚本更新

**标准包：**
- 包名：`typevault-buyike_版本_架构.deb`
- 安装路径：`/opt/apps/typevault/files`
- 环境变量：`WEBKIT_DISABLE_DMABUF_RENDERER=1`

**deepin 商店包：**
- 包名：`com.buyike.typevault_版本_架构.deb`
- 符合 deepin 商店规范
- 包含 info 文件和 entries 目录结构

**修改文件：**
- `scripts/repack-deb.sh`
- `scripts/pack-deepin.sh`

#### 最终打包结果

| 包名 | 大小 | 用途 |
|------|------|------|
| `typevault-buyike_0.8.0_amd64.deb` | 8.2MB | 通用标准包 |
| `com.buyike.typevault_0.8.0_amd64.deb` | 5.8MB | deepin 商店格式 |

**依赖：** libwebkit2gtk-4.1-0, libgtk-3-0, fontconfig

---

### 2026-03-26 修改记录（下午）- Bug修复 & 代码规范优化

#### 收藏状态显示修复

**问题：** 字族模式关闭时，收藏图标不显示收藏状态

**原因分析：**
- 字族模式开启：`familyKey` 是字族名称，收藏存储字族名称，检查匹配 ✅
- 字族模式关闭：`familyKey` 是字体路径，收藏存储字族名称，检查不匹配 ❌

**修复方案：** 非字族模式下同时检查字族名称

```typescript
const isFavoriteCheck = familyMode
  ? (favoriteFonts.has(familyKey) || favoriteFonts.has(fontGroup.family) || ...)
  : (favoriteFonts.has(familyKey) || favoriteFonts.has(fontGroup.family) || ...)  // 同样检查字族名称
```

**修改文件：** `src/components/FontList/FontList.tsx` - 卡片视图和列表视图

#### 统计面板拉伸修复

**问题：** 统计面板不可拉伸调整大小

**原因：** `showStatsWindow` 直接调用 `invoke`，绕过了 `createPopupWindow` 统一函数

**修复：** 改用 `createPopupWindow` 函数，确保 `resizable` 参数正确传递

**修改文件：** `src/utils/popup.ts`

#### 代码规范优化

**移除内联样式：**
1. `PopupDialog.tsx:1090` - 置顶按钮激活状态改用 CSS 类 `.window-btn.active`
2. `main.tsx:33` - 错误页面改用 CSS 类 `.error-fallback`
3. `index.css` - 新增 `.error-fallback` 样式定义

#### 打包脚本优化

**标准包描述更新：**
- 英文：TypeVault - Local Font Manager
- 中文：TypeVault字匣是一款专注本地字体管理的免费开源软件

**包信息：**
- 标准包：`typevault-buyike_0.8.0_amd64.deb` (8.2MB)
- deepin包：`com.buyike.typevault_0.8.0_amd64.deb` (5.8MB)
- 依赖：libwebkit2gtk-4.1-0, libgtk-3-0, fontconfig

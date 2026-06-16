# TypeVault 字匣

[![License: GPL v3](https://img.shields.io/badge/License-GPLv3-blue.svg)](https://www.gnu.org/licenses/gpl-3.0)
[![Version](https://img.shields.io/badge/version-0.9.0-blue.svg)](https://gitee.com/buyike/typevault)

> TypeVault 字匣是一款专注本地字体管理的免费开源软件。具有智能管理、应用适配、纯净安全等特点。

## Fork 说明

本仓库是基于 buyike 的开源项目 TypeVault 修改而来的个人 fork / 修改版。

- 原项目地址：https://gitee.com/buyike/typevault
- 原作者：buyike
- 原项目协议：GPL-3.0

本 fork 保留原项目的版权声明和 GPL-3.0 开源协议，并公开修改后的源代码。当前修改主要面向个人跨境电商字体筛选工作流，包括多行电商文案预览、点击字体行复制字体名、浏览器开发预览兼容等改动。

## 功能特点

| 功能 | 说明 |
|------|------|
| 智能管理 | 自动归类、字族聚合、批量操作 |
| 应用适配 | 深色模式、边栏模式、信息导出 |
| 纯净安全 | 本地运行、自动备份、隐私保护 |

## 界面预览

![01窗口模式](public/01窗口模式.png)

![02边框模式](public/02边框模式.png)

![03关于](public/03关于.png)

![04统计](public/04统计.png)

![05对比面板](public/05对比面板.png)

![06字体详情](public/06字体详情.png)

## 系统要求

- **Linux**: Deepin 23+ / Ubuntu 22.04+ / Debian 12+
- **Windows**: Windows 10/11
- **依赖**: libwebkit2gtk-4.1-0, libgtk-3-0, fontconfig

### deepin 20 用户注意

deepin 20 默认的 webkit2gtk 版本是 4.0，本软件需要 4.1 版本。

**安装依赖方法：**

```bash
# 方法一：使用安装脚本（推荐）
wget https://gitee.com/buyike/typevault/raw/main/scripts/install-deps-deepin20.sh
chmod +x install-deps-deepin20.sh
./install-deps-deepin20.sh

# 方法二：手动安装
# 1. 添加 deepin 23 源
echo "deb https://community-packages.deepin.com/deepin/ apricot main contrib non-free" | sudo tee /etc/apt/sources.list.d/deepin23.list

# 2. 更新并安装
sudo apt-get update
sudo apt-get install libwebkit2gtk-4.1-0

# 3. 移除临时源
sudo rm /etc/apt/sources.list.d/deepin23.list
sudo apt-get update
```

## 安装

下载 `.deb` 包后安装：

```bash
sudo dpkg -i typevault-buyike_0.9.0_amd64.deb
```

或使用 deepin 商店包：

```bash
sudo dpkg -i com.buyike.typevault_0.9.0_amd64.deb
```

## 仓库地址

- Gitee: https://gitee.com/buyike/typevault
- GitCode: https://gitcode.com/buyike/TypeVault

## 开源协议

Copyright © 2025-2026 buyike

本项目基于 [GPL-3.0 License](./LICENSE) 开源。您可以自由使用、修改和分发，但衍生作品必须同样以 GPL-3.0 开源。

## 第三方依赖

详见 [THIRD-PARTY.md](./THIRD-PARTY.md)

---

## 免责声明

**系统级风险**：本软件涉及系统级字体文件操作，不当使用可能导致系统界面字体丢失、乱码或应用程序显示异常。

**按原样提供**：本软件开发以自用为主，软件按"原样"(AS-IS) 提供，不提供任何形式的明示或暗示担保。

**责任自负**：操作前请自行备份重要数据。因使用本软件导致的任何损失，开发者不承担任何法律责任或经济赔偿责任。

**备份说明**：本软件内置自动备份功能，但不能保证100%恢复成功，建议保留系统级完整备份。

**特别说明**：本软件完全免费，任何收费行为均为第三方冒充，请勿上当。

## 隐私承诺

TypeVault 是一款本地字体管理软件。不收集、不上传任何字体文件、系统信息或个人数据，所有操作均在本地完成。

## 致谢

感谢以下用户的建议与反馈：GXDEr、aofjbr、庸俗的浪漫着、mozixun、deepin-superuser、chmod700、lon、晚秋、JesseyLawson

## 推荐
最后，向大家推荐一个了解免费好用资源的宝藏网站， **那些免费的砖** https://www.thosefree.com

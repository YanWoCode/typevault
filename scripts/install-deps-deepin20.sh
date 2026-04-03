#!/bin/bash
# deepin 20 安装 libwebkit2gtk-4.1-0 依赖脚本
# TypeVault 需要 webkit2gtk 4.1 版本，deepin 20 默认只有 4.0

set -e

echo "=== TypeVault 依赖安装脚本 (deepin 20) ==="
echo ""

# 检查系统版本
if [ ! -f /etc/deepin-version ]; then
    echo "警告：未检测到 deepin 系统"
    read -p "是否继续安装？(y/N) " -n 1 -r
    echo
    if [[ ! $REPLY =~ ^[Yy]$ ]]; then
        exit 1
    fi
fi

# 检查是否已安装 webkit2gtk-4.1
if dpkg -l | grep -q "libwebkit2gtk-4.1-0"; then
    echo "✓ libwebkit2gtk-4.1-0 已安装"
    exit 0
fi

echo "检测到系统缺少 libwebkit2gtk-4.1-0 依赖"
echo ""
echo "安装方法："
echo ""
echo "方法一：从 deepin 23 源安装（推荐）"
echo "--------------------------------------"
echo "1. 添加 deepin 23 源（临时）："
echo "   sudo echo 'deb https://community-packages.deepin.com/deepin/ apricot main contrib non-free' > /etc/apt/sources.list.d/deepin23.list"
echo ""
echo "2. 更新并安装："
echo "   sudo apt-get update"
echo "   sudo apt-get install libwebkit2gtk-4.1-0"
echo ""
echo "3. 移除临时源："
echo "   sudo rm /etc/apt/sources.list.d/deepin23.list"
echo "   sudo apt-get update"
echo ""
echo "方法二：手动下载 deb 包"
echo "--------------------------------------"
echo "从以下地址下载并安装："
echo "https://packages.deepin.com/deepin/pool/main/w/webkit2gtk/"
echo ""
echo "需要下载的包："
echo "  - libwebkit2gtk-4.1-0_*.deb"
echo "  - libjavascriptcoregtk-4.1-0_*.deb"
echo ""
echo "安装命令："
echo "  sudo dpkg -i libjavascriptcoregtk-4.1-0_*.deb"
echo "  sudo dpkg -i libwebkit2gtk-4.1-0_*.deb"
echo ""

# 询问是否自动安装
read -p "是否尝试自动安装？(y/N) " -n 1 -r
echo
if [[ $REPLY =~ ^[Yy]$ ]]; then
    echo ""
    echo "正在尝试自动安装..."
    
    # 备份当前源列表
    sudo cp /etc/apt/sources.list /etc/apt/sources.list.bak.typevault 2>/dev/null || true
    
    # 添加 deepin 23 源
    echo "添加 deepin 23 源..."
    echo "deb https://community-packages.deepin.com/deepin/ apricot main contrib non-free" | sudo tee /etc/apt/sources.list.d/deepin23-temp.list
    
    # 更新并安装
    echo "更新软件源..."
    sudo apt-get update
    
    echo "安装 libwebkit2gtk-4.1-0..."
    sudo apt-get install -y libwebkit2gtk-4.1-0
    
    # 移除临时源
    echo "清理临时源..."
    sudo rm /etc/apt/sources.list.d/deepin23-temp.list
    sudo apt-get update
    
    echo ""
    echo "✓ 安装完成！现在可以安装 TypeVault 了。"
else
    echo ""
    echo "请按照上述方法手动安装依赖。"
fi

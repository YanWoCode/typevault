#!/bin/bash
# 将 Tauri 生成的标准 deb 包转换为 deepin 商店格式
# deepin 商店要求:
# 1. 包名使用倒置域名格式: com.buyike.typevault
# 2. 安装路径: /opt/apps/${appid}/
# 3. 目录结构: entries/、files/、info 文件

set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"
BUNDLE_DIR="${PROJECT_ROOT}/src-tauri/target/release/bundle/deb"

APPID="com.buyike.typevault"
APP_NAME="TypeVault"
APP_NAME_CN="字匣"
VERSION="0.7.0"
ARCH="amd64"

# 查找原始 deb 包
ORIG_DEB=$(find "$BUNDLE_DIR" -name "*.deb" -type f | head -1)
if [ -z "$ORIG_DEB" ]; then
    echo "错误: 找不到原始 deb 包，请先运行 pnpm tauri build"
    exit 1
fi

echo "=== 打包 deepin 格式 deb ==="
echo "原始包: $ORIG_DEB"

# 创建临时工作目录
WORK_DIR=$(mktemp -d)
EXTRACT_DIR="$WORK_DIR/extract"
BUILD_DIR="$WORK_DIR/build"
trap "rm -rf $WORK_DIR" EXIT

# 解压原始 deb
dpkg-deb -x "$ORIG_DEB" "$EXTRACT_DIR"

# 创建 deepin 格式目录结构
DEEPIN_ROOT="$BUILD_DIR/opt/apps/$APPID"
mkdir -p "$DEEPIN_ROOT/entries/applications"
mkdir -p "$DEEPIN_ROOT/entries/icons/hicolor/scalable/apps"
mkdir -p "$DEEPIN_ROOT/files/bin"

# 1. 复制可执行文件
if [ -f "$EXTRACT_DIR/usr/bin/typevault" ]; then
    cp "$EXTRACT_DIR/usr/bin/typevault" "$DEEPIN_ROOT/files/bin/"
    chmod +x "$DEEPIN_ROOT/files/bin/typevault"
fi

# 2. 创建 desktop 文件
cat > "$DEEPIN_ROOT/entries/applications/$APPID.desktop" << EOF
[Desktop Entry]
Version=1.0
Type=Application
Name=$APP_NAME
Name[zh_CN]=$APP_NAME_CN
Comment=A local font management tool
Comment[zh_CN]=本地字体管理工具
Exec=/opt/apps/$APPID/files/bin/typevault
Icon=$APPID
Terminal=false
Categories=Utility;Graphics;
StartupNotify=true
EOF

# 3. 复制图标 (优先使用 SVG，如果没有则用 PNG)
if [ -f "$PROJECT_ROOT/src-tauri/icons/icon.svg" ]; then
    cp "$PROJECT_ROOT/src-tauri/icons/icon.svg" "$DEEPIN_ROOT/entries/icons/hicolor/scalable/apps/$APPID.svg"
else
    # 使用 PNG 图标
    ICON_DIR="$DEEPIN_ROOT/entries/icons/hicolor"
    for size in 32 128 256; do
        SRC_ICON="$EXTRACT_DIR/usr/share/icons/hicolor/${size}x${size}/apps/typevault.png"
        if [ -f "$SRC_ICON" ]; then
            mkdir -p "$ICON_DIR/${size}x${size}/apps"
            cp "$SRC_ICON" "$ICON_DIR/${size}x${size}/apps/$APPID.png"
        fi
    done
    # 也复制一份作为 scalable (实际是 PNG)
    if [ -f "$EXTRACT_DIR/usr/share/icons/hicolor/128x128/apps/typevault.png" ]; then
        cp "$EXTRACT_DIR/usr/share/icons/hicolor/128x128/apps/typevault.png" "$DEEPIN_ROOT/entries/icons/hicolor/scalable/apps/$APPID.png"
    fi
fi

# 4. 复制 LICENSE 和文档文件
mkdir -p "$DEEPIN_ROOT/files/share/doc"
if [ -f "$PROJECT_ROOT/LICENSE" ]; then
    cp "$PROJECT_ROOT/LICENSE" "$DEEPIN_ROOT/files/share/doc/"
fi
if [ -f "$PROJECT_ROOT/THIRD-PARTY.md" ]; then
    cp "$PROJECT_ROOT/THIRD-PARTY.md" "$DEEPIN_ROOT/files/share/doc/"
fi

# 5. 创建 info 文件
cat > "$DEEPIN_ROOT/info" << EOF
{
    "appid": "$APPID",
    "name": "$APP_NAME",
    "version": "$VERSION",
    "arch": ["$ARCH"],
    "permissions": {
        "autostart": false,
        "notification": false,
        "trayicon": true,
        "clipboard": true,
        "account": false,
        "bluetooth": false,
        "camera": false,
        "audio_record": false,
        "installed_apps": false
    }
}
EOF

# 6. 创建 DEBIAN 控制文件
mkdir -p "$BUILD_DIR/DEBIAN"

# control 文件（包含运行时依赖）
cat > "$BUILD_DIR/DEBIAN/control" << EOF
Package: $APPID
Version: $VERSION
Architecture: $ARCH
Maintainer: buyike
Priority: optional
Depends: libwebkit2gtk-4.1-0, libgtk-3-0, fontconfig
Description: $APP_NAME - A local font management tool
 TypeVault is a free and open-source local font management tool
 for managing, previewing, and comparing fonts.
EOF

# 构建新的 deb 包
OUTPUT_DIR="/home/buyike/Desktop/TypeVault/安装包"
mkdir -p "$OUTPUT_DIR"
OUTPUT_DEB="${OUTPUT_DIR}/${APPID}_${VERSION}_${ARCH}.deb"

dpkg-deb -b "$BUILD_DIR" "$OUTPUT_DEB"

echo "=== 打包完成 ==="
echo "输出文件: $OUTPUT_DEB"
ls -lh "$OUTPUT_DEB"

#!/bin/bash
# 打包 deepin 商店格式 deb 包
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
ARCH="amd64"

# 从 package.json 读取版本号
VERSION=$(grep '"version"' "${PROJECT_ROOT}/package.json" | sed 's/.*"version": *"\([^"]*\)".*/\1/')
if [ -z "$VERSION" ]; then
    echo "错误: 无法从 package.json 读取版本号"
    exit 1
fi

# 查找原始 deb 包
ORIG_DEB=$(find "$BUNDLE_DIR" -name "TypeVault*.deb" -type f | head -1)
if [ -z "$ORIG_DEB" ]; then
    echo "错误: 找不到原始 deb 包，请先运行 pnpm tauri build"
    exit 1
fi

# 输出目录
OUTPUT_DIR="$(dirname "$PROJECT_ROOT")/安装包"
mkdir -p "$OUTPUT_DIR"

echo "=== 打包 deepin 格式 deb ==="
echo "原始包: $ORIG_DEB"

# 创建临时工作目录
WORK_DIR=$(mktemp -d)
EXTRACT_DIR="$WORK_DIR/extract"
BUILD_DIR="$WORK_DIR/build"
trap "rm -rf $WORK_DIR" EXIT

# 解压原始 deb
mkdir -p "$EXTRACT_DIR"
ar x "$ORIG_DEB" --output="$WORK_DIR"
tar -xzf "$WORK_DIR/data.tar.gz" -C "$EXTRACT_DIR"

# 创建 deepin 格式目录结构
DEEPIN_ROOT="$BUILD_DIR/opt/apps/$APPID"
mkdir -p "$DEEPIN_ROOT/entries/applications"
mkdir -p "$DEEPIN_ROOT/entries/icons/hicolor/128x128/apps"
mkdir -p "$DEEPIN_ROOT/files/bin"
mkdir -p "$DEEPIN_ROOT/files/share/doc"

# 1. 复制可执行文件
if [ -f "$EXTRACT_DIR/usr/bin/typevault" ]; then
    cp "$EXTRACT_DIR/usr/bin/typevault" "$DEEPIN_ROOT/files/bin/"
    chmod +x "$DEEPIN_ROOT/files/bin/typevault"
fi

# 2. 创建 desktop 文件
# 添加 WEBKIT_DISABLE_DMABUF_RENDERER=1 解决某些环境下的白屏问题
cat > "$DEEPIN_ROOT/entries/applications/$APPID.desktop" << EOF
[Desktop Entry]
Version=1.0
Type=Application
Name=$APP_NAME
Name[zh_CN]=$APP_NAME_CN
Comment=TypeVault字匣 - 本地字体管理工具
Comment[zh_CN]=TypeVault字匣 - 本地字体管理工具
Exec=env WEBKIT_DISABLE_DMABUF_RENDERER=1 /opt/apps/$APPID/files/bin/typevault
Icon=$APPID
Terminal=false
Categories=Utility;Graphics;
StartupNotify=true
X-Deepin-Vendor=deepin
EOF

# 3. 复制图标
ICON_SRC="$EXTRACT_DIR/usr/share/icons/hicolor/128x128/apps/typevault.png"
if [ -f "$ICON_SRC" ]; then
    cp "$ICON_SRC" "$DEEPIN_ROOT/entries/icons/hicolor/128x128/apps/$APPID.png"
fi

# 4. 复制 LICENSE 和文档文件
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
# 重要：此软件需要 libwebkit2gtk-4.1-0，deepin 20 默认只有 4.0 版本
# deepin 20 用户请查看 README 了解安装方法
cat > "$BUILD_DIR/DEBIAN/control" << EOF
Package: $APPID
Version: $VERSION
Architecture: $ARCH
Maintainer: buyike <buyike@users.noreply.gitee.com>
Priority: optional
Depends: libwebkit2gtk-4.1-0, libgtk-3-0, fontconfig
Section: utils
Homepage: https://gitee.com/buyike/typevault
Description: TypeVault字匣 - 本地字体管理工具
 TypeVault字匣是一款设计者自研自用、专注本地字体管理的免费开源软件。
 具有智能管理、设计适配、纯净安全等特点。
 .
 系统要求：deepin 23+ / Ubuntu 22.04+ / Debian 12+
EOF

# 构建新的 deb 包
OUTPUT_DEB="${OUTPUT_DIR}/${APPID}_${VERSION}_${ARCH}.deb"

dpkg-deb -b "$BUILD_DIR" "$OUTPUT_DEB"

echo ""
echo "=== deepin 包打包完成 ==="
echo "输出文件: $OUTPUT_DEB"
ls -lh "$OUTPUT_DEB"
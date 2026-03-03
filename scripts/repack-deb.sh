#!/bin/bash
# 重新打包 deb，将安装路径从 /usr/bin 改为 /opt/apps/TypeVault/files
# 符合 Linux 应用打包规范

set -e

# 配置
APP_NAME="TypeVault"
APP_DIR="typevault"
APP_ID="com.typevault.app"
VERSION="0.6.0"
ARCH="amd64"

# 获取脚本所在目录的父目录（项目根目录）
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"

ORIG_DEB="${PROJECT_ROOT}/src-tauri/target/release/bundle/deb/${APP_NAME}_${VERSION}_${ARCH}.deb"
BACKUP_DEB="${PROJECT_ROOT}/src-tauri/target/release/bundle/deb/${APP_NAME}_${VERSION}_${ARCH}_usrbin.deb"
OUTPUT_DIR="${PROJECT_ROOT}/src-tauri/target/release/bundle/deb/${APP_NAME}_${VERSION}_${ARCH}_work"
OUTPUT_DEB="${PROJECT_ROOT}/src-tauri/target/release/bundle/deb/${APP_NAME}_${VERSION}_${ARCH}.deb"

echo "=== 重新打包 ${APP_NAME} ==="
echo "目标路径: /opt/apps/${APP_DIR}/files"

# 检查原始 deb 是否存在
if [ ! -f "$ORIG_DEB" ]; then
    echo "错误: 找不到原始 deb 包: $ORIG_DEB"
    echo "请先运行 pnpm tauri build"
    exit 1
fi

# 备份原始文件（/usr/bin 版本）
if [ ! -f "$BACKUP_DEB" ]; then
    echo "备份原始 deb 包到: ${APP_NAME}_${VERSION}_${ARCH}_usrbin.deb"
    cp "$ORIG_DEB" "$BACKUP_DEB"
fi

# 清理并创建工作目录
rm -rf "$OUTPUT_DIR"
mkdir -p "$OUTPUT_DIR"
cd "$OUTPUT_DIR"

# 解压原始 deb
echo "解压原始 deb 包..."
ar x "${ORIG_DEB}"

# 解压 data.tar.gz
mkdir -p data
tar -xzf data.tar.gz -C data

# 创建新的目录结构
echo "重新组织文件结构..."
mkdir -p "data/opt/apps/${APP_DIR}/files"
mkdir -p "data/usr/bin"

# 移动可执行文件到 /opt/apps
mv "data/usr/bin/typevault" "data/opt/apps/${APP_DIR}/files/typevault"

# 创建符号链接到 /usr/bin
ln -sf "/opt/apps/${APP_DIR}/files/typevault" "data/usr/bin/typevault"

# 更新 desktop 文件中的路径
DESKTOP_FILE="data/usr/share/applications/TypeVault.desktop"
if [ -f "$DESKTOP_FILE" ]; then
    echo "更新 desktop 文件..."
    sed -i 's|Exec=/usr/bin/typevault|Exec=/opt/apps/'"${APP_DIR}"'/files/typevault|g' "$DESKTOP_FILE"
fi

# 更新 control 文件中的 Installed-Size
echo "更新 control 文件..."
mkdir -p control_new
tar -xzf control.tar.gz -C control_new
NEW_SIZE=$(du -sk data | cut -f1)
sed -i "s/Installed-Size:.*/Installed-Size: ${NEW_SIZE}/" control_new/control

# 重新打包
echo "重新打包..."
cd data
tar -czf ../data.tar.gz .
cd ..

cd control_new
tar -czf ../control.tar.gz .
cd ..

# 创建新的 deb 包
echo "创建新的 deb 包..."
ar rcs "${OUTPUT_DEB}" debian-binary control.tar.gz data.tar.gz

# 清理
cd ..
rm -rf "$OUTPUT_DIR"

echo ""
echo "=== 打包完成 ==="
echo "输出文件: $OUTPUT_DEB"
echo ""
echo "安装路径:"
echo "  可执行文件: /opt/apps/${APP_DIR}/files/typevault"
echo "  符号链接: /usr/bin/typevault -> /opt/apps/${APP_DIR}/files/typevault"

#!/bin/bash
# 重新打包标准 deb 包
# 包名格式: typevault-buyike_版本_架构.deb
# 安装路径: /opt/apps/typevault/files
# 添加环境变量解决 WebKitGTK 黑屏问题

set -e

# 配置
APP_NAME="TypeVault"
APP_DIR="typevault"
ARCH="amd64"
DEVELOPER="buyike"

# 获取脚本所在目录的父目录（项目根目录）
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"

# 从 package.json 读取版本号
VERSION=$(grep '"version"' "${PROJECT_ROOT}/package.json" | sed 's/.*"version": *"\([^"]*\)".*/\1/')
if [ -z "$VERSION" ]; then
    echo "错误: 无法从 package.json 读取版本号"
    exit 1
fi

BUNDLE_DIR="${PROJECT_ROOT}/src-tauri/target/release/bundle/deb"
ORIG_DEB=$(find "$BUNDLE_DIR" -name "TypeVault*.deb" -type f | head -1)

if [ -z "$ORIG_DEB" ]; then
    echo "错误: 找不到原始 deb 包，请先运行 pnpm tauri build"
    exit 1
fi

WORK_DIR="${BUNDLE_DIR}/repack_work"
# 输出到项目根目录的上一级目录下的"安装包"文件夹
OUTPUT_DIR="$(dirname "$PROJECT_ROOT")/安装包"
mkdir -p "$OUTPUT_DIR"
OUTPUT_DEB="${OUTPUT_DIR}/${APP_DIR}-${DEVELOPER}_${VERSION}_${ARCH}.deb"

echo "=== 打包标准 deb ==="
echo "原始包: $ORIG_DEB"
echo "输出包: $OUTPUT_DEB"

# 创建工作目录
echo "解压原始包..."
rm -rf "$WORK_DIR"
mkdir -p "$WORK_DIR"
cd "$WORK_DIR"

# 解压 deb 包
ar x "$ORIG_DEB"

# 解压 data.tar.gz
mkdir -p data
tar -xzf data.tar.gz -C data

# 创建 opt 目录结构
echo "重新组织文件结构..."
mkdir -p "data/opt/apps/${APP_DIR}/files"

# 移动可执行文件到 /opt/apps
mv "data/usr/bin/typevault" "data/opt/apps/${APP_DIR}/files/typevault"

# 创建包装脚本到 /usr/bin（自动设置环境变量）
cat > "data/usr/bin/typevault" << 'WRAPPER'
#!/bin/bash
# 解决 WebKitGTK 在某些系统上的黑屏问题
export WEBKIT_DISABLE_DMABUF_RENDERER=1
exec /opt/apps/typevault/files/typevault "$@"
WRAPPER
chmod +x "data/usr/bin/typevault"

# 更新 desktop 文件中的路径
DESKTOP_FILE="data/usr/share/applications/TypeVault.desktop"
if [ -f "$DESKTOP_FILE" ]; then
    echo "更新 desktop 文件..."
    sed -i 's|Exec=typevault|Exec=env WEBKIT_DISABLE_DMABUF_RENDERER=1 /opt/apps/typevault/files/typevault|g' "$DESKTOP_FILE"
    # 添加中英文描述
    sed -i 's|Comment=.*|Comment=TypeVault - Local Font Manager|' "$DESKTOP_FILE"
fi

# 解压并更新 control 文件
mkdir -p control
tar -xzf control.tar.gz -C control

# 更新 control 内容
NEW_SIZE=$(du -sk data/data | awk '{print $1}')
sed -i "s/Package: type-vault/Package: typevault/" control/control
sed -i "s/Installed-Size:.*/Installed-Size: ${NEW_SIZE}/" control/control
# 去除重复的依赖
sed -i "s/Depends:.*$/Depends: libwebkit2gtk-4.1-0, libgtk-3-0, fontconfig/" control/control
# 更新描述为中英文，添加系统要求
sed -i 's|Description:.*|Description: TypeVault - Local Font Manager|' control/control
# 在描述后添加系统要求
echo " 系统要求：deepin 23+ / Ubuntu 22.04+ / Debian 12+ (需要 webkit2gtk 4.1)" >> control/control

# 重新打包
echo "重新打包..."
cd data
tar -czf ../data.tar.gz .
cd ..
cd control
tar -czf ../control.tar.gz .
cd ..

# 创建新的 deb 包
mkdir -p "$OUTPUT_DIR"
ar rcs "$OUTPUT_DEB" debian-binary control.tar.gz data.tar.gz

# 清理
rm -rf "$WORK_DIR"

echo ""
echo "=== 标准包打包完成 ==="
echo "输出文件: $OUTPUT_DEB"
ls -lh "$OUTPUT_DEB"
echo ""
echo "安装路径:"
echo "  可执行文件: /opt/apps/${APP_DIR}/files/typevault"
echo "  包装脚本: /usr/bin/typevault"

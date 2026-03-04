#!/bin/bash
# 重新打包 deb，将安装路径从 /usr/bin 改为 /opt/apps/typevault/files
# 符合 Linux 应用打包规范
# 添加环境变量解决 WebKitGTK 黑屏问题

set -e

# 配置
APP_NAME="TypeVault"
APP_DIR="typevault"
VERSION="0.6.0"
ARCH="amd64"

# 获取脚本所在目录的父目录（项目根目录）
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"

BUNDLE_DIR="${PROJECT_ROOT}/src-tauri/target/release/bundle/deb"
ORIG_DIR="${BUNDLE_DIR}/${APP_NAME}_${VERSION}_${ARCH}"
OUTPUT_DEB="${BUNDLE_DIR}/${APP_NAME}_${VERSION}_${ARCH}.deb"
WORK_DIR="${BUNDLE_DIR}/repack_work"

echo "=== 重新打包 ${APP_NAME} ==="
echo "目标路径: /opt/apps/${APP_DIR}/files"

# 检查 Tauri 生成的原始目录是否存在
if [ ! -d "$ORIG_DIR" ]; then
    echo "错误: 找不到 Tauri 生成的目录: $ORIG_DIR"
    echo "请先运行 pnpm tauri build"
    exit 1
fi

# 创建工作目录
echo "准备工作目录..."
rm -rf "$WORK_DIR"
mkdir -p "$WORK_DIR"
cd "$WORK_DIR"

# 复制原始文件
cp "${ORIG_DIR}/debian-binary" .
cp "${ORIG_DIR}/control.tar.gz" .

# 解压 data.tar.gz
tar -xzf "${ORIG_DIR}/data.tar.gz"

# 创建 opt 目录结构
echo "重新组织文件结构..."
mkdir -p "opt/apps/${APP_DIR}/files"

# 移动可执行文件到 /opt/apps
mv "usr/bin/typevault" "opt/apps/${APP_DIR}/files/typevault"

# 创建包装脚本到 /usr/bin（自动设置环境变量）
cat > "usr/bin/typevault" << 'WRAPPER'
#!/bin/bash
# 解决 WebKitGTK 在某些系统上的黑屏问题
export WEBKIT_DISABLE_DMABUF_RENDERER=1
exec /opt/apps/typevault/files/typevault "$@"
WRAPPER
chmod +x "usr/bin/typevault"

# 更新 desktop 文件中的路径和环境变量
DESKTOP_FILE="usr/share/applications/TypeVault.desktop"
if [ -f "$DESKTOP_FILE" ]; then
    echo "更新 desktop 文件..."
    sed -i 's|Exec=typevault|Exec=env WEBKIT_DISABLE_DMABUF_RENDERER=1 /opt/apps/'"${APP_DIR}"'/files/typevault|g' "$DESKTOP_FILE"
fi

# 更新 control 文件
echo "更新 control 文件..."
mkdir -p control_new
tar -xzf control.tar.gz -C control_new
NEW_SIZE=$(du -sk usr opt | awk '{sum += $1} END {print sum}')
sed -i "s/Installed-Size:.*/Installed-Size: ${NEW_SIZE}/" control_new/control
# 修正 Package 名称
sed -i 's/Package: type-vault/Package: typevault/' control_new/control

# 重新打包
echo "重新打包..."
tar -czf data.tar.gz usr opt

cd control_new
tar -czf ../control-new.tar.gz .
cd ..

# 创建新的 deb 包
echo "创建新的 deb 包..."
ar rcs "${OUTPUT_DEB}" debian-binary control-new.tar.gz data.tar.gz

# 清理
rm -rf "$WORK_DIR"

echo ""
echo "=== 打包完成 ==="
echo "输出文件: $OUTPUT_DEB"
echo ""
echo "安装路径:"
echo "  可执行文件: /opt/apps/${APP_DIR}/files/typevault"
echo "  包装脚本: /usr/bin/typevault (已设置环境变量)"
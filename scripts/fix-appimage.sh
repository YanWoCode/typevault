#!/bin/bash
# 修复 AppImage 问题
# 1. 图标符号链接指向绝对路径
# 2. WebKitGTK 找不到子进程（需要 lib -> usr/lib 软链接）
# 3. 添加环境变量解决黑屏问题

set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"
BUNDLE_DIR="${PROJECT_ROOT}/src-tauri/target/release/bundle/appimage"
APPIMAGE="${BUNDLE_DIR}/TypeVault_0.6.1_amd64.AppImage"

if [ ! -f "$APPIMAGE" ]; then
    echo "错误: 找不到 AppImage 文件"
    exit 1
fi

echo "=== 修复 AppImage ==="

# 解压 AppImage
cd "$BUNDLE_DIR"
rm -rf squashfs-root
"$APPIMAGE" --appimage-extract 2>/dev/null || true

cd squashfs-root

# 1. 修复图标符号链接
echo "修复图标..."
rm -f .DirIcon typevault.png 2>/dev/null || true
cp usr/share/icons/hicolor/128x128/apps/typevault.png .DirIcon
cp usr/share/icons/hicolor/128x128/apps/typevault.png typevault.png

# 2. 创建 lib -> usr/lib 软链接（修复 WebKitGTK 子进程找不到的问题）
echo "创建 lib 软链接..."
ln -sf usr/lib lib

# 3. 修复 AppRun，添加环境变量
echo "修复 AppRun..."
cat > AppRun << 'APPRUN'
#!/bin/bash
# 解决 WebKitGTK 在某些系统上的黑屏问题
export WEBKIT_DISABLE_DMABUF_RENDERER=1
SELF=$(readlink -f "$0")
HERE=${SELF%/*}
EXEC="${HERE}/usr/bin/typevault"
exec "$EXEC" "$@"
APPRUN
chmod +x AppRun

# 4. 重新打包 AppImage
if command -v appimagetool &> /dev/null; then
    appimagetool squashfs-root "$APPIMAGE"
    echo "=== 修复完成 ==="
else
    echo "警告: 未安装 appimagetool，无法重新打包"
    echo "请手动安装: wget https://github.com/AppImage/AppImageKit/releases/download/continuous/appimagetool-x86_64.AppImage -O /usr/local/bin/appimagetool && chmod +x /usr/local/bin/appimagetool"
fi

# 清理
rm -rf "$BUNDLE_DIR/squashfs-root"

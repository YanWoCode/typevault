#!/bin/bash
# 修复 AppImage 图标问题
# Tauri 生成的 AppImage 中图标符号链接指向绝对路径，需要修复

set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"
BUNDLE_DIR="${PROJECT_ROOT}/src-tauri/target/release/bundle/appimage"
APPIMAGE="${BUNDLE_DIR}/TypeVault_0.6.0_amd64.AppImage"

if [ ! -f "$APPIMAGE" ]; then
    echo "错误: 找不到 AppImage 文件"
    exit 1
fi

echo "=== 修复 AppImage 图标 ==="

# 解压 AppImage
cd "$BUNDLE_DIR"
rm -rf squashfs-root
"$APPIMAGE" --appimage-extract 2>/dev/null || true

# 修复符号链接
cd squashfs-root

# 删除错误的符号链接
rm -f .DirIcon typevault.png 2>/dev/null || true

# 复制实际图标文件
cp usr/share/icons/hicolor/128x128/apps/typevault.png .DirIcon
cp usr/share/icons/hicolor/128x128/apps/typevault.png typevault.png

# 修复 AppRun，添加环境变量解决 WebKitGTK 黑屏问题
if [ -f AppRun ]; then
    echo "修复 AppRun 环境变量..."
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
fi

# 重新打包 AppImage
# 需要安装 appimagetool
if command -v appimagetool &> /dev/null; then
    appimagetool squashfs-root "$APPIMAGE"
    echo "=== 修复完成 ==="
else
    echo "警告: 未安装 appimagetool，无法重新打包"
    echo "请手动安装: wget https://github.com/AppImage/AppImageKit/releases/download/continuous/appimagetool-x86_64.AppImage -O /usr/local/bin/appimagetool && chmod +x /usr/local/bin/appimagetool"
fi

# 清理
rm -rf "$BUNDLE_DIR/squashfs-root"

#!/bin/bash
# 修复 RPM 包，添加环境变量解决 WebKitGTK 黑屏问题

set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"
BUNDLE_DIR="${PROJECT_ROOT}/src-tauri/target/release/bundle/rpm"
ORIG_RPM="${BUNDLE_DIR}/TypeVault-0.6.0-1.x86_64.rpm"
BACKUP_RPM="${BUNDLE_DIR}/TypeVault-0.6.0-1.x86_64_orig.rpm"
OUTPUT_RPM="${BUNDLE_DIR}/TypeVault-0.6.0-1.x86_64.rpm"
WORK_DIR="${BUNDLE_DIR}/fix_work"

echo "=== 修复 RPM 包 ==="

# 检查原始 RPM 是否存在
if [ ! -f "$ORIG_RPM" ]; then
    echo "错误: 找不到 RPM 包: $ORIG_RPM"
    exit 1
fi

# 检查是否已有备份
if [ ! -f "$BACKUP_RPM" ]; then
    echo "创建备份..."
    cp "$ORIG_RPM" "$BACKUP_RPM"
fi

# 检查 rpm 工具
if ! command -v rpm &> /dev/null; then
    echo "错误: 未安装 rpm 工具"
    echo "请安装: sudo apt install rpm"
    exit 1
fi

# 解压 RPM
echo "解压 RPM..."
rm -rf "$WORK_DIR"
mkdir -p "$WORK_DIR"
cd "$WORK_DIR"
rpm2cpio "${BACKUP_RPM}" | cpio -idmv 2>/dev/null

# 修复 desktop 文件
DESKTOP_FILE="usr/share/applications/TypeVault.desktop"
if [ -f "$DESKTOP_FILE" ]; then
    echo "修复 desktop 文件..."
    sed -i 's|Exec=typevault|Exec=env WEBKIT_DISABLE_DMABUF_RENDERER=1 typevault|g' "$DESKTOP_FILE"
fi

# 创建包装脚本替换原可执行文件
if [ -f "usr/bin/typevault" ]; then
    echo "创建包装脚本..."
    mv "usr/bin/typevault" "usr/bin/typevault.bin"
    cat > "usr/bin/typevault" << 'WRAPPER'
#!/bin/bash
# 解决 WebKitGTK 在某些系统上的黑屏问题
export WEBKIT_DISABLE_DMABUF_RENDERER=1
exec /usr/bin/typevault.bin "$@"
WRAPPER
    chmod +x "usr/bin/typevault"
fi

# 重新打包 RPM
echo "重新打包..."
mkdir -p BUILD RPMS SRPMS SOURCES SPECS

# 创建 spec 文件
cat > SPECS/typevault.spec << 'SPEC'
Name: typevault
Version: 0.6.0
Release: 1
Summary: A local font management tool
License: MIT
Vendor: buyike

%description
TypeVault is a free and open-source local font management tool.

%files
%defattr(-,root,root,-)
/usr/bin/typevault
/usr/bin/typevault.bin
/usr/share/applications/TypeVault.desktop
/usr/share/icons/hicolor/*/apps/typevault.png

%install
rm -rf %{buildroot}
cp -a usr %{buildroot}/
SPEC

# 使用 rpmbuild 重新打包
if command -v rpmbuild &> /dev/null; then
    rpmbuild --define "_topdir ${WORK_DIR}" -bb SPECS/typevault.spec
    cp RPMS/x86_64/*.rpm "${OUTPUT_RPM}"
    echo "=== 修复完成 ==="
else
    echo "警告: 未安装 rpmbuild，无法重新打包"
    echo "请安装: sudo apt install rpm"
fi

# 清理
rm -rf "$WORK_DIR"

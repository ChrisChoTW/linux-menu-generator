# Linux Menu Generator 使用手冊與參考指南

本手冊整合了 Linux 選單生成原理與 VSCode 快捷方式建立指南，協助您更深入了解本工具的運作背景。

## 目錄

- [Linux 選單列生成指南](#linux-選單列生成指南)
  - [.desktop 文件](#desktop-文件)
  - [選單規範](#選單規範)
  - [圖標主題](#圖標主題)
  - [選單生成過程](#選單生成過程)
  - [自定義選單](#自定義選單)
  - [刷新選單](#刷新選單)
  - [故障排除](#故障排除)
- [VSCode Linux 快捷方式創建指南](#vscode-linux-快捷方式創建指南)
  - [1. 創建桌面快捷方式](#1-創建桌面快捷方式)
  - [2. 創建應用程序菜單項](#2-創建應用程序菜單項)
  - [注意事項](#注意事項)

---

## Linux 選單列生成指南

這份指南主要針對 Linux Mint 系統，但大部分內容也適用於其他基於 Debian/Ubuntu 的 Linux 發行版。

### 選單列的組成部分

Linux 的應用程序選單（通常稱為"開始選單"）主要由以下部分組成：

1. `.desktop` 文件
2. 選單規範文件
3. 圖標主題
4. 選單渲染器（如 Cinnamon 中的 menu applet）

### .desktop 文件

`.desktop` 文件是選單項的核心。它們定義了應用程序的名稱、圖標、執行命令等信息。

#### .desktop 文件的位置

- 系統級：`/usr/share/applications/`
- 用戶級：`~/.local/share/applications/`

系統會優先使用用戶級的 .desktop 文件。

#### .desktop 文件的結構

基本結構如下：

```ini
[Desktop Entry]
Type=Application
Name=應用程序名稱
Comment=應用程序描述
Exec=執行命令
Icon=圖標路徑
Categories=分類;
```

### 選單規範

Linux Mint 使用 freedesktop.org 的選單規範。這個規範定義了如何組織和顯示選單項。

主要的選單分類文件位於：
- `/etc/xdg/menus/`
- `~/.config/menus/`

這些 XML 文件定義了選單的結構和每個類別應該包含哪些類型的應用程序。

### 圖標主題

圖標主題定義了選單項使用的圖標。Linux Mint 默認使用 Mint-Y 圖標主題。

圖標主題的位置：
- 系統級：`/usr/share/icons/`
- 用戶級：`~/.icons/`

### 選單生成過程

1. 系統讀取所有可用的 .desktop 文件。
2. 根據選單規範文件，系統決定每個 .desktop 文件應該出現在哪個類別中。
3. 系統應用任何用戶定義的修改（如隱藏某些項目）。
4. 選單渲染器（如 Cinnamon 的 menu applet）讀取這些信息並顯示選單。

### 自定義選單

1. 添加新項目：在 `~/.local/share/applications/` 創建新的 .desktop 文件。
2. 修改現有項目：複製系統級 .desktop 文件到用戶級目錄並修改。
3. 隱藏項目：在 .desktop 文件中添加 `NoDisplay=true`。
4. 修改類別：編輯 .desktop 文件的 `Categories` 行。

### 刷新選單

在大多數情況下，更改會立即生效。如果沒有：

1. 運行 `update-desktop-database ~/.local/share/applications`
2. 重新啟動 Cinnamon：按 Alt+F2，輸入 'r'，然後按 Enter。

### 故障排除

1. 檢查 .desktop 文件權限（應為可執行）。
2. 確保 `Categories` 行與系統選單分類匹配。
3. 檢查 `Exec` 行中的命令是否正確且可執行。
4. 查看系統日誌以獲取錯誤信息。

---

## VSCode Linux 快捷方式創建指南

這個指南將介紹如何在 Linux 系統中創建 VSCode 的桌面快捷方式和應用程序菜單項。

### 1. 創建桌面快捷方式

#### 手動方法

1. 創建一個新的文本文件，命名為 `VSCode_Projects.desktop`。
2. 將以下內容複製到文件中：

```ini
[Desktop Entry]
Version=1.0
Type=Application
Name=VSCode Projects
Comment=Open Projects folder in Visual Studio Code
Exec=code /path/to/your/projects
Icon=/usr/share/pixmaps/vscode.png
Terminal=false
StartupNotify=true
```

3. 將 `/path/to/your/projects` 替換為你想要打開的實際路徑。
4. 如果需要，更新 `Icon=` 行以指向正確的 VSCode 圖標位置。
5. 將文件保存到桌面或 `~/Desktop/` 目錄。
6. 右鍵點擊文件，選擇"屬性"，然後在"權限"標籤中勾選"允許作為程序執行文件"。

#### 使用腳本自動創建

創建一個名為 `create_vscode_shortcuts.sh` 的腳本文件，內容如下：

```bash
#!/bin/bash

create_vscode_shortcut() {
    local name=$1
    local path=$2
    local icon=${3:-"/usr/share/pixmaps/vscode.png"}

    cat << EOF > ~/Desktop/${name}.desktop
[Desktop Entry]
Version=1.0
Type=Application
Name=${name}
Comment=Open ${path} in Visual Studio Code
Exec=code ${path}
Icon=${icon}
Terminal=false
StartupNotify=true
EOF

    chmod +x ~/Desktop/${name}.desktop
}

# 創建快捷方式示例
create_vscode_shortcut "VSCode Projects" "/home/user/projects"
create_vscode_shortcut "VSCode Documents" "/home/user/Documents"
create_vscode_shortcut "VSCode Web Development" "/home/user/webdev"

echo "桌面快捷方式已創建完成。"
```

使用方法：
1. 保存腳本並給予執行權限：`chmod +x create_vscode_shortcuts.sh`
2. 根據需要修改腳本中的路徑。
3. 執行腳本：`./create_vscode_shortcuts.sh`

### 2. 創建應用程序菜單項

1. 創建一個新的文本文件，命名為 `vscode-projects.desktop`。
2. 將以下內容複製到文件中：

```ini
[Desktop Entry]
Version=1.0
Type=Application
Name=VSCode Projects
Comment=Open Projects folder in Visual Studio Code
Exec=code /path/to/your/projects
Icon=/usr/share/pixmaps/vscode.png
Terminal=false
StartupNotify=true
Categories=Development;IDE;
```

3. 修改 `Exec=` 和 `Icon=` 行以匹配你的實際路徑。
4. 將文件保存到 `~/.local/share/applications/` 目錄：
   ```bash
   mv vscode-projects.desktop ~/.local/share/applications/
   ```
5. 給予文件執行權限：
   ```bash
   chmod +x ~/.local/share/applications/vscode-projects.desktop
   ```

### 注意事項

- 確保 `code` 命令在你的系統路徑中。如果不是，你可能需要在 `Exec=` 行中使用 VSCode 的完整路徑。
- 如果菜單項沒有立即出現，嘗試註銷並重新登錄，或重啟 Cinnamon 桌面環境。
- 你可以通過修改 `Categories=` 行來改變快捷方式在菜單中的位置。

### 自定義

- 要創建多個快捷方式，只需重複上述過程，為每個快捷方式創建一個新的 .desktop 文件。
- 你可以修改 `Name=`、`Comment=`、和 `Exec=` 行來自定義快捷方式的名稱、描述和要打開的文件夾。

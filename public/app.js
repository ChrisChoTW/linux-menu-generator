// DOM Elements
const viewList = document.getElementById('view-list');
const viewEditor = document.getElementById('view-editor');
const navListBtn = document.getElementById('nav-list-btn');
const navCreateBtn = document.getElementById('nav-create-btn');
const themeToggleBtn = document.getElementById('theme-toggle-btn'); // New
const refreshBtn = document.getElementById('refresh-btn');
const searchInput = document.getElementById('search-input');
const fileTableBody = document.getElementById('file-table-body');
const loadingIndicator = document.getElementById('loading-indicator');
const selectAllCheckbox = document.getElementById('select-all-checkbox');

// Editor Elements
const backToListBtn = document.getElementById('back-to-list-btn');
const editorTitle = document.getElementById('editor-title');
const configForm = document.getElementById('config-form');
const saveBtn = document.getElementById('save-btn');
const batchSaveBtn = document.getElementById('batch-save-btn');
const batchUpdateInfo = document.getElementById('batch-update-info');
const filePreview = document.getElementById('file-preview');
const filepathPreview = document.getElementById('filepath-preview');
const copyBtn = document.getElementById('copy-btn');

// Form Fields
const formFields = {
    filename: document.getElementById('filename'),
    name: document.getElementById('name'),
    exec: document.getElementById('exec'),
    icon: document.getElementById('icon'),
    comment: document.getElementById('comment'),
    categories: document.getElementById('categories'),
    terminal: document.getElementById('terminal')
};

// Batch Elements
const batchToolbar = document.getElementById('batch-toolbar');
const selectedCountSpan = document.getElementById('selected-count');
const batchUpdateBtn = document.getElementById('batch-update-btn');
const batchDeleteBtn = document.getElementById('batch-delete-btn');
const cancelBatchBtn = document.getElementById('cancel-batch-btn');

// State
let files = [];
let selectedFiles = new Set();
let isBatchUpdateMode = false;
let currentEditingFile = null; // null = create new

// Init
document.addEventListener('DOMContentLoaded', () => {
    initTheme();
    fetchFileList();
    setupEventListeners();
});

function initTheme() {
    const storedTheme = localStorage.getItem('theme');
    // Default to dark if not set, or system pref (optional). For now default dark.
    if (storedTheme === 'light') {
        document.documentElement.setAttribute('data-theme', 'light');
    } else {
        document.documentElement.removeAttribute('data-theme');
    }
}

function toggleTheme() {
    const current = document.documentElement.getAttribute('data-theme');
    if (current === 'light') {
        document.documentElement.removeAttribute('data-theme');
        localStorage.setItem('theme', 'dark');
    } else {
        document.documentElement.setAttribute('data-theme', 'light');
        localStorage.setItem('theme', 'light');
    }
}

function setupEventListeners() {
    // Nav & View Switching
    navListBtn.addEventListener('click', () => switchView('list'));
    backToListBtn.addEventListener('click', () => switchView('list'));
    navCreateBtn.addEventListener('click', () => openEditor(null));
    refreshBtn.addEventListener('click', fetchFileList);

    // Theme Toggle
    if (themeToggleBtn) {
        themeToggleBtn.addEventListener('click', toggleTheme);
    }

    // Search Event
    if (searchInput) {
        searchInput.addEventListener('input', handleSearch);
    }

    // Form Events
    Object.values(formFields).forEach(input => {
        input.addEventListener('input', updatePreview);
    });

    saveBtn.addEventListener('click', saveFile);
    copyBtn.addEventListener('click', copyToClipboard);

    // Batch Events
    selectAllCheckbox.addEventListener('change', toggleSelectAll);
    batchDeleteBtn.addEventListener('click', batchDelete);
    cancelBatchBtn.addEventListener('click', clearSelection);

    batchUpdateBtn.addEventListener('click', () => {
        if (selectedFiles.size === 0) return;
        openEditor(null, true); // Open editor in batch mode
    });
    batchSaveBtn.addEventListener('click', executeBatchUpdate);
}

// --- View Management ---

function switchView(viewName) {
    if (viewName === 'list') {
        viewList.classList.remove('hidden');
        viewEditor.classList.add('hidden');
        navListBtn.classList.add('active');
        navCreateBtn.classList.remove('active');
        fetchFileList(); // Refresh list on return
    } else if (viewName === 'editor') {
        viewList.classList.add('hidden');
        viewEditor.classList.remove('hidden');
        navListBtn.classList.remove('active');
        // navCreateBtn active state depends on context, but simple logic:
        if (!currentEditingFile && !isBatchUpdateMode) navCreateBtn.classList.add('active');
        else navCreateBtn.classList.remove('active');
    }
}

function openEditor(filename = null, batchMode = false) {
    currentEditingFile = filename;
    isBatchUpdateMode = batchMode;

    // Reset Form
    configForm.reset();

    // UI Adjustments
    if (batchMode) {
        editorTitle.textContent = `批次修改 (${selectedFiles.size} 個檔案)`;
        batchUpdateInfo.classList.remove('hidden');
        saveBtn.classList.add('hidden');
        batchSaveBtn.classList.remove('hidden');

        // Hide unique fields
        formFields.filename.closest('.form-group').classList.add('hidden');
        formFields.name.closest('.form-group').classList.add('hidden');
        formFields.exec.closest('.form-group').classList.add('hidden');

    } else {
        batchUpdateInfo.classList.add('hidden');
        saveBtn.classList.remove('hidden');
        batchSaveBtn.classList.add('hidden');

        // Show all fields
        document.querySelectorAll('.form-group').forEach(el => el.classList.remove('hidden'));

        if (filename) {
            editorTitle.textContent = '編輯設定';
            loadFile(filename);
        } else {
            editorTitle.textContent = '新增設定';
            formFields.filename.disabled = false;
            updatePreview();
        }
    }

    switchView('editor');
}

// --- List Logic ---

async function fetchFileList() {
    loadingIndicator.classList.add('visible');
    fileTableBody.innerHTML = '';

    try {
        const res = await fetch('/api/desktop-files');
        if (!res.ok) throw new Error('Failed to fetch file list');
        const fileList = await res.json(); // Array of { filename: '...' }

        // Fetch details using Promise.allSettled
        const filePromises = fileList.map(fileObj => {
            const name = fileObj.filename;
            return fetch(`/api/desktop-files/${encodeURIComponent(name)}`)
                .then(r => {
                    if (!r.ok) throw new Error(`Failed to load ${name}`);
                    return r.json();
                })
                .then(data => {
                    // Pre-parse metadata for search performance
                    const metadata = parseDesktopFile(data.content);
                    return { filename: name, content: data.content, metadata, error: null };
                })
                .catch(err => ({ filename: name, content: '', metadata: {}, error: err.message }));
        });

        const results = await Promise.all(filePromises);
        files = results;

        renderTable(files); // Render all initially
        updateBatchToolbar();

        // Trigger search again if there's text (e.g. after refresh)
        if (searchInput.value) handleSearch();

    } catch (err) {
        showToast('無法載入檔案列表: ' + err.message, 'error');
        console.error(err);
    } finally {
        loadingIndicator.classList.remove('visible');
    }
}

function handleSearch() {
    const term = searchInput.value.toLowerCase().trim();
    if (!term) {
        renderTable(files);
        return;
    }

    const filtered = files.filter(f => {
        if (f.error) return false; // Skip errored files in search? Or match by filename
        const matchName = (f.metadata.name || '').toLowerCase().includes(term);
        const matchFile = f.filename.toLowerCase().includes(term);
        const matchExec = (f.metadata.exec || '').toLowerCase().includes(term);
        return matchName || matchFile || matchExec;
    });

    renderTable(filtered);
}

function renderTable(data = files) {
    fileTableBody.innerHTML = '';
    if (data.length === 0) {
        fileTableBody.innerHTML = '<tr><td colspan="6" style="text-align:center; padding: 20px;">尚無符合的檔案</td></tr>';
        return;
    }

    data.forEach(file => {
        const row = document.createElement('tr');
        const isSelected = selectedFiles.has(file.filename);

        // Use pre-parsed metadata
        const metadata = file.metadata || parseDesktopFile(file.content); // Fallback if not parsed yet (should be)

        row.innerHTML = `
            <td><input type="checkbox" class="file-chk" data-filename="${file.filename}" ${isSelected ? 'checked' : ''}></td>
            <td>${metadata.icon ? `<img src="${resolveIconPath(metadata.icon)}" class="cell-icon" onerror="this.classList.add('empty-icon-placeholder');this.src='data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIyNCIgaGVpZ2h0PSIyNCIgdmlld0JveD0iMCAwIDI0IDI0IiBmaWxsPSJub25lIiBzdHJva2U9IiMzMzMiIHN0cm9rZS13aWR0aD0iMiIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIiBzdHJva2UtbGluZWpvaW49InJvdW5kIj48cGF0aCBkPSJNMCAwaDI0djI0SDB6IiBmaWxsPSJub25lIi8+PHBhdGggZD0iTTE0IDN2NGg0IiAvPjxwYXRoIGQ9Ik0xNyAyMWgtMTBhMiAyIDAgMCAxIC0yIC0ydi0xNGEyIDIgMCAwIDEgMiAtMmgybDUsNSA1djEwYTIgMiAwIDAgMSAtMiAyeiIgLz48L3N2Zz4='">` : '<div class="empty-icon-placeholder"></div>'}</td>
            <td style="font-weight: 500;">${metadata.name || '<i>未命名</i>'}</td>
            <td style="color: var(--text-secondary);">${file.filename}</td>
            <td style="color: var(--text-muted); font-size: 0.85rem; max-width: 200px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${metadata.exec || ''}</td>
            <td>
                <div class="row-actions">
                    <button class="action-btn" title="編輯" onclick="openEditor('${file.filename}')">✎</button>
                    <button class="action-btn" title="複製項目 (建立副本)" onclick="duplicateFile('${file.filename}')">📋</button>
                    <button class="action-btn delete" title="刪除" onclick="deleteFile('${file.filename}')">🗑</button>
                </div>
            </td>
        `;

        // Checkbox event
        const chk = row.querySelector('.file-chk');
        chk.addEventListener('change', (e) => {
            if (e.target.checked) selectedFiles.add(file.filename);
            else selectedFiles.delete(file.filename);
            updateBatchToolbar();
        });

        fileTableBody.appendChild(row);
    });

    // --- Modal Logic ---

    function showConfirm(message, onConfirm) {
        const modal = document.getElementById('confirm-modal');
        const msgEl = document.getElementById('confirm-message');
        const yesBtn = document.getElementById('confirm-yes-btn');
        const cancelBtn = document.getElementById('confirm-cancel-btn');

        msgEl.textContent = message;
        modal.classList.remove('hidden');

        // Cleanup old listeners to avoid stacking
        const cleanup = () => {
            yesBtn.removeEventListener('click', handleConfirm);
            cancelBtn.removeEventListener('click', handleCancel);
            modal.classList.add('hidden');
        };

        const handleConfirm = () => {
            cleanup();
            onConfirm();
        };

        const handleCancel = () => {
            cleanup();
        };

        yesBtn.addEventListener('click', handleConfirm);
        cancelBtn.addEventListener('click', handleCancel);
    }

    // Global functions for inline buttons
    window.openEditor = openEditor;
    window.deleteFile = (filename) => {
        showConfirm(`確定要刪除 ${filename} 嗎？此操作無法復原。`, async () => {
            try {
                const res = await fetch(`/api/desktop-files/${filename}`, { method: 'DELETE' });
                if (res.ok) {
                    showToast('刪除成功');
                    fetchFileList();
                } else throw new Error(await res.text());
            } catch (err) {
                showToast(err.message, 'error');
            }
        });
    };
    window.duplicateFile = (filename) => {
        // Duplicate: Open editor with content pre-filled as new file
        const file = files.find(f => f.filename === filename);
        if (file) {
            openEditor(null); // New file mode
            parseToForm(file.content);

            // Set new filename
            const base = filename.replace('.desktop', '');
            formFields.filename.value = `${base}-copy`;
            updatePreview();

            showToast(`已建立 ${filename} 的副本，請確認後儲存`);
        } else {
            showToast('找不到檔案內容', 'error');
        }
    };
}

// --- Helper: Parse Desktop File Metadata for Table ---
function parseDesktopFile(content) {
    const lines = content.split('\n');
    const getVal = (key) => {
        const line = lines.find(l => l.startsWith(key + '='));
        return line ? line.split('=')[1].trim() : '';
    };
    return {
        name: getVal('Name'),
        icon: getVal('Icon'),
        exec: getVal('Exec')
    };
}

function resolveIconPath(icon) {
    if (!icon) return '';
    // Use our server proxy to resolve the system icon
    return `/api/icon?val=${encodeURIComponent(icon)}`;
}

// --- Batch Logic ---

function toggleSelectAll(e) {
    const isChecked = e.target.checked;
    const checkboxes = document.querySelectorAll('.file-chk');
    checkboxes.forEach(cb => {
        cb.checked = isChecked;
        const fname = cb.dataset.filename;
        if (isChecked) selectedFiles.add(fname);
        else selectedFiles.delete(fname);
    });
    updateBatchToolbar();
}

function updateBatchToolbar() {
    selectedCountSpan.textContent = `已選取 ${selectedFiles.size} 項`;
    if (selectedFiles.size > 0) {
        batchToolbar.classList.remove('hidden');
        selectAllCheckbox.checked = selectedFiles.size === files.length && files.length > 0;
    } else {
        batchToolbar.classList.add('hidden');
        selectAllCheckbox.checked = false;
    }
}

function clearSelection() {
    selectedFiles.clear();
    const checkboxes = document.querySelectorAll('.file-chk');
    checkboxes.forEach(cb => cb.checked = false);
    updateBatchToolbar();
}

async function batchDelete() {
    showConfirm(`確定要刪除這 ${selectedFiles.size} 個檔案嗎？`, async () => {
        try {
            const res = await fetch('/api/batch-delete', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(Array.from(selectedFiles))
            });
            if (res.ok) {
                showToast('批次刪除成功');
                clearSelection();
                fetchFileList();
            } else throw new Error(await res.text());
        } catch (err) {
            showToast(err.message, 'error');
        }
    });
}

async function executeBatchUpdate() {
    // Only collect filled fields
    const updates = {};
    if (formFields.icon.value) updates.Icon = formFields.icon.value;
    if (formFields.comment.value) updates.Comment = formFields.comment.value;
    if (formFields.categories.value) updates.Categories = formFields.categories.value;

    // Checkboxes need careful handling. For batch, mostly we set specific state or ignore.
    // Let's assume if checked/unchecked significantly, update. But checkbox is hard to know "untouched".
    // For this simple version, let's skip terminal batch update or assume if interact with, we update.
    // Let's skip boolean for batch safety unless explicitly needed.

    if (Object.keys(updates).length === 0) {
        showToast('未輸入任何修改內容', 'error');
        return;
    }

    try {
        const res = await fetch('/api/batch-update', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                filenames: Array.from(selectedFiles),
                updates: updates
            })
        });

        if (res.ok) {
            showToast('批次修改成功');
            clearSelection();
            switchView('list');
        } else throw new Error(await res.text());

    } catch (err) {
        showToast(err.message, 'error');
    }
}

// --- Editor Logic (Similar to before but adapted) ---

async function loadFile(filename) {
    try {
        const res = await fetch(`/api/desktop-files/${filename}`);
        if (!res.ok) throw new Error('File not found');
        const data = await res.json();

        formFields.filename.value = filename.replace('.desktop', '');
        formFields.filename.disabled = true; // Cannot rename safely yet

        parseToForm(data.content);
        updatePreview();

    } catch (err) {
        showToast('載入失敗: ' + err.message, 'error');
        switchView('list');
    }
}

function parseToForm(content) {
    const lines = content.split('\n');
    const getVal = (key) => {
        const line = lines.find(l => l.startsWith(key + '='));
        return line ? line.split('=')[1].trim() : '';
    };

    formFields.name.value = getVal('Name');
    formFields.exec.value = getVal('Exec');
    formFields.icon.value = getVal('Icon');
    formFields.comment.value = getVal('Comment');
    formFields.categories.value = getVal('Categories');
    formFields.terminal.checked = getVal('Terminal') === 'true';
}

function updatePreview() {
    const filename = formFields.filename.value || 'untitled';
    filepathPreview.textContent = `~/.local/share/applications/${filename}.desktop`;

    const content = `[Desktop Entry]
Version=1.0
Type=Application
Name=${formFields.name.value}
Exec=${formFields.exec.value}
Icon=${formFields.icon.value}
Comment=${formFields.comment.value}
Categories=${formFields.categories.value}
Terminal=${formFields.terminal.checked}`;

    filePreview.textContent = content;
}

async function saveFile() {
    const filenameBase = formFields.filename.value.trim();
    if (!filenameBase) return showToast('請輸入檔案名稱', 'error');

    const filename = filenameBase.endsWith('.desktop') ? filenameBase : filenameBase + '.desktop';
    const content = filePreview.textContent;

    try {
        const res = await fetch('/api/desktop-files', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ filename, content })
        });

        if (res.ok) {
            showToast('儲存成功');
            if (!currentEditingFile) {
                // If new file, switch to edit mode for it or back to list?
                // Let's go back to list to see it.
                switchView('list');
            }
        } else throw new Error(await res.text());

    } catch (err) {
        showToast('儲存失敗: ' + err.message, 'error');
    }
}

async function copyToClipboard() {
    try {
        await navigator.clipboard.writeText(filePreview.textContent);
        showToast('已複製預覽內容');
    } catch (err) {
        showToast('複製失敗', 'error');
    }
}

function showToast(msg, type = 'success') {
    const container = document.getElementById('toast-container');
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = msg;
    container.appendChild(el);
    setTimeout(() => el.remove(), 3000);
}

const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const fs = require('fs');
const path = require('path');
const os = require('os');

const app = express();
const PORT = 3000;

// Middleware
app.use(cors());
app.use(bodyParser.json());
app.use(express.static(path.join(__dirname, 'public')));

// Path to user's .desktop files
const APPLICATIONS_DIR = path.join(os.homedir(), '.local', 'share', 'applications');

// Ensure directory exists
if (!fs.existsSync(APPLICATIONS_DIR)) {
    console.log(`Creating directory: ${APPLICATIONS_DIR}`);
    fs.mkdirSync(APPLICATIONS_DIR, { recursive: true });
} else {
    console.log(`Using directory: ${APPLICATIONS_DIR}`);
}

// Routes

// GET /api/desktop-files - List all .desktop files
app.get('/api/desktop-files', (req, res) => {
    fs.readdir(APPLICATIONS_DIR, (err, files) => {
        if (err) {
            return res.status(500).json({ error: 'Unable to scan directory: ' + err });
        }

        const desktopFiles = files.filter(file => file.endsWith('.desktop'));
        const fileList = desktopFiles.map(filename => {
            // Simple metadata extraction could go here if needed, keeping it simple for now
            return { filename };
        });

        res.json(fileList);
    });
});

// GET /api/desktop-files/:filename - Get content of a specific file
app.get('/api/desktop-files/:filename', (req, res) => {
    const filename = req.params.filename;
    // Basic security check to prevent directory traversal
    if (filename.includes('..') || filename.includes('/')) {
        return res.status(400).json({ error: 'Invalid filename' });
    }

    const filePath = path.join(APPLICATIONS_DIR, filename);

    if (!fs.existsSync(filePath)) {
        return res.status(404).json({ error: 'File not found' });
    }

    fs.readFile(filePath, 'utf8', (err, data) => {
        if (err) {
            return res.status(500).json({ error: 'Error reading file' });
        }
        res.json({ filename, content: data });
    });
});

// POST /api/desktop-files - Create or Update a file
app.post('/api/desktop-files', (req, res) => {
    const { filename, content } = req.body;

    if (!filename || !content) {
        return res.status(400).json({ error: 'Filename and content are required' });
    }

    if (!filename.endsWith('.desktop')) {
        return res.status(400).json({ error: 'Filename must end with .desktop' });
    }

    // Basic security check
    if (filename.includes('..') || filename.includes('/')) {
        return res.status(400).json({ error: 'Invalid filename' });
    }

    const filePath = path.join(APPLICATIONS_DIR, filename);

    fs.writeFile(filePath, content, 'utf8', (err) => {
        if (err) {
            return res.status(500).json({ error: 'Error writing file' });
        }
        res.json({ message: 'File saved successfully', filename });
    });
});

// DELETE /api/desktop-files/:filename - Delete a file
app.delete('/api/desktop-files/:filename', (req, res) => {
    const filename = req.params.filename;

    // Basic security check
    if (filename.includes('..') || filename.includes('/')) {
        return res.status(400).json({ error: 'Invalid filename' });
    }

    const filePath = path.join(APPLICATIONS_DIR, filename);

    if (!fs.existsSync(filePath)) {
        return res.status(404).json({ error: 'File not found' });
    }

    fs.unlink(filePath, (err) => {
        if (err) {
            return res.status(500).json({ error: 'Error deleting file' });
        }
        res.json({ message: 'File deleted successfully' });
    });
});

// POST /api/batch-delete - Delete multiple files
app.post('/api/batch-delete', (req, res) => {
    const { filenames } = req.body;

    if (!Array.isArray(filenames)) {
        return res.status(400).json({ error: 'filenames must be an array' });
    }

    let deletedCount = 0;
    const errors = [];

    filenames.forEach(filename => {
        if (filename.includes('..') || filename.includes('/')) {
            errors.push(`${filename}: Invalid filename`);
            return;
        }

        const filePath = path.join(APPLICATIONS_DIR, filename);
        try {
            if (fs.existsSync(filePath)) {
                fs.unlinkSync(filePath);
                deletedCount++;
            }
        } catch (err) {
            errors.push(`${filename}: ${err.message}`);
        }
    });

    res.json({ message: `Deleted ${deletedCount} files`, errors });
});

// POST /api/batch-update - Update multiple files with common fields
app.post('/api/batch-update', (req, res) => {
    const { filenames, updates } = req.body; // updates is an object like { Categories: "New;", Icon: "..." }

    if (!Array.isArray(filenames) || typeof updates !== 'object') {
        return res.status(400).json({ error: 'Invalid payload' });
    }

    let updatedCount = 0;
    const errors = [];

    filenames.forEach(filename => {
        if (filename.includes('..') || filename.includes('/')) {
            errors.push(`${filename}: Invalid filename`);
            return;
        }

        const filePath = path.join(APPLICATIONS_DIR, filename);

        try {
            if (fs.existsSync(filePath)) {
                let content = fs.readFileSync(filePath, 'utf8');

                // Simple regex replacement for each key in updates
                // This assumes standard key=value format
                for (const [key, value] of Object.entries(updates)) {
                    if (value === undefined || value === null || value === '') continue; // Skip empty updates? Or allow clearing?
                    // Let's assume if it's explicitly passed, we update it.

                    const regex = new RegExp(`^${key}=.*$`, 'm');
                    if (regex.test(content)) {
                        content = content.replace(regex, `${key}=${value}`);
                    } else {
                        // Key doesn't exist, append it to [Desktop Entry] section end or file end
                        // Simplest: just append to end of file if not found, 
                        // but ideally should be inside [Desktop Entry].
                        // Let's assume most files have [Desktop Entry] at top.
                        // Safe bet: replace [Desktop Entry] with [Desktop Entry]\nKey=Value
                        // But that's messy if it exists.
                        // Let's just append to end of file for now as fallback.
                        content += `\n${key}=${value}`;
                    }
                }

                fs.writeFileSync(filePath, content, 'utf8');
                updatedCount++;
            }
        } catch (err) {
            console.error(err);
            errors.push(`${filename}: ${err.message}`);
        }
    });

    res.json({ message: `Updated ${updatedCount} files`, errors });
});

// GET /api/icon - Proxy/Resolve system icons
app.get('/api/icon', (req, res) => {
    const iconName = req.query.val;
    if (!iconName) return res.status(404).send('Icon not defined');

    // 1. If absolute path
    if (iconName.startsWith('/')) {
        if (fs.existsSync(iconName)) {
            return res.sendFile(iconName);
        }
        // Try with extensions if provided path lacks it but is intended as path (rare but possible)
        const extensions = ['.png', '.svg', '.xpm', '.ico'];
        for (const ext of extensions) {
            if (fs.existsSync(iconName + ext)) return res.sendFile(iconName + ext);
        }
        return res.status(404).send('Icon file not found');
    }

    // 2. Search common search paths (Brute force-ish)
    // Order matters: prefer hicolor, prefer scalable/48x48
    const commonPaths = [
        path.join(os.homedir(), '.local/share/icons'),
        '/usr/share/icons/hicolor/48x48/apps',
        '/usr/share/icons/hicolor/scalable/apps',
        '/usr/share/icons/hicolor/128x128/apps',
        '/usr/share/icons/hicolor/32x32/apps',
        '/usr/share/pixmaps',
        '/usr/share/icons', // Generic fallback
        '/var/lib/flatpak/exports/share/icons/hicolor/48x48/apps',
        '/var/lib/flatpak/exports/share/icons/hicolor/scalable/apps'
    ];

    const extensions = ['.png', '.svg', '.xpm', '.ico', '']; // empty string for exact match if ext is in name

    for (const searchPath of commonPaths) {
        if (!fs.existsSync(searchPath)) continue;

        // Try direct name in path
        for (const ext of extensions) {
            const tryPath = path.join(searchPath, iconName + ext);
            if (fs.existsSync(tryPath)) {
                return res.sendFile(tryPath);
            }
        }

        // Deep search? Maybe too slow for real-time. 
        // Let's stick to top-level of these dirs. 
        // Actually, /usr/share/pixmaps is flat. 
        // /usr/share/icons/Theme/Size/Apps is structured.
        // The above hardcoded paths cover the most common standard apps.
    }

    // Fallback: Default generic icon?
    res.status(404).send('Icon not found');
});

// Export for Electron or other consumers
function startServer(portOverride) {
    const targetPort = portOverride || PORT;
    return new Promise((resolve, reject) => {
        const server = app.listen(targetPort, () => {
            console.log(`Server is running at http://localhost:${targetPort}`);
            console.log(`Managing files in: ${APPLICATIONS_DIR}`);
            resolve(server);
        }).on('error', reject);
    });
}

// Allow standalone running
if (require.main === module) {
    startServer(PORT);
}

module.exports = { app, startServer };

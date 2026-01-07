const { app, BrowserWindow, Menu } = require('electron');
const { startServer } = require('./server');
const net = require('net');
const path = require('path');

let mainWindow;

// Helper to find a free port
function getFreePort() {
    return new Promise((resolve, reject) => {
        const server = net.createServer();
        server.unref();
        server.on('error', reject);
        server.listen(0, () => {
            const port = server.address().port;
            server.close(() => resolve(port));
        });
    });
}

async function createMainWindow() {
    try {
        const port = await getFreePort();
        console.log(`Electron finding free port: ${port}`);

        // Start the Express Server
        await startServer(port);

        // Create the browser window
        mainWindow = new BrowserWindow({
            width: 1280,
            height: 800,
            title: 'Linux Menu Generator',
            webPreferences: {
                nodeIntegration: false,
                contextIsolation: true
            },
            autoHideMenuBar: true // Hide default menu
        });

        // Load the app
        mainWindow.loadURL(`http://localhost:${port}`);

        mainWindow.on('closed', () => {
            mainWindow = null;
        });

    } catch (err) {
        console.error('Failed to start application:', err);
    }
}

app.whenReady().then(createMainWindow);

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
        app.quit();
    }
});

app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
        createMainWindow();
    }
});

const { app, BrowserWindow } = require("electron");
const path = require("node:path");

app.setAppUserModelId("com.weatherwise.app");

function createWindow() {
  const window = new BrowserWindow({
    width: 1180,
    height: 900,
    minWidth: 360,
    minHeight: 640,
    backgroundColor: "#f5f7f5",
    title: "Weatherwise",
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  window.loadFile(path.join(__dirname, "..", "dist", "index.html"));
}

app.whenReady().then(() => {
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

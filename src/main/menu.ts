import { app, BrowserWindow, Menu, type MenuItemConstructorOptions } from 'electron'
import type { AppMenuAction } from '../shared/adapters/menu'

export function installApplicationMenu(getMainWindow: () => BrowserWindow | null): void {
  const sendAction = (action: AppMenuAction) => {
    const win = getMainWindow()
    if (win && !win.isDestroyed()) {
      win.webContents.send('app:menu-action', action)
    }
  }

  const isMac = process.platform === 'darwin'

  const template: MenuItemConstructorOptions[] = [
    ...(isMac
      ? [
          {
            label: app.name,
            submenu: [
              { role: 'about' as const },
              { type: 'separator' as const },
              {
                label: 'Settings…',
                accelerator: 'CmdOrCtrl+,',
                click: () => sendAction('open-settings')
              },
              { type: 'separator' as const },
              { role: 'hide' as const },
              { role: 'hideOthers' as const },
              { role: 'unhide' as const },
              { type: 'separator' as const },
              { role: 'quit' as const }
            ]
          }
        ]
      : []),
    {
      label: 'File',
      submenu: [
        {
          label: 'New Project / Vault…',
          accelerator: 'CmdOrCtrl+Shift+N',
          click: () => sendAction('new-vault')
        },
        {
          label: 'Open Project / Vault…',
          accelerator: 'CmdOrCtrl+O',
          click: () => sendAction('open-vault')
        },
        {
          label: 'Back to Projects Home',
          click: () => sendAction('go-home')
        },
        { type: 'separator' },
        {
          label: 'Explore Example Project (Treasure Island)',
          click: () => sendAction('open-example-vault')
        },
        {
          label: 'Reset Example Project',
          click: () => sendAction('reset-example-vault')
        },
        { type: 'separator' },
        {
          label: 'Export Manuscript / World Bible…',
          accelerator: 'CmdOrCtrl+E',
          click: () => sendAction('open-export')
        },
        { type: 'separator' },
        {
          label: 'Settings…',
          accelerator: 'CmdOrCtrl+,',
          click: () => sendAction('open-settings')
        },
        { type: 'separator' },
        isMac ? { role: 'close' } : { role: 'quit' }
      ]
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' },
        ...(isMac
          ? []
          : [
              { type: 'separator' as const },
              {
                label: 'Preferences / Settings…',
                click: () => sendAction('open-settings')
              }
            ])
      ]
    },
    {
      label: 'View',
      submenu: [
        {
          label: 'Search Vault…',
          accelerator: 'CmdOrCtrl+K',
          click: () => sendAction('open-search')
        },
        {
          label: 'Toggle AI Scribe Sidebar',
          accelerator: 'CmdOrCtrl+Shift+A',
          click: () => sendAction('toggle-ai')
        },
        {
          label: 'Focus / Zen Writing Mode',
          accelerator: 'CmdOrCtrl+Shift+F',
          click: () => sendAction('toggle-zen')
        },
        { type: 'separator' },
        {
          label: 'Increase UI Size',
          accelerator: 'CmdOrCtrl+=',
          click: () => sendAction('ui-scale-up')
        },
        {
          label: 'Decrease UI Size',
          accelerator: 'CmdOrCtrl+-',
          click: () => sendAction('ui-scale-down')
        },
        {
          label: 'Reset UI Size (100%)',
          accelerator: 'CmdOrCtrl+0',
          click: () => sendAction('ui-scale-reset')
        },
        { type: 'separator' },
        { role: 'reload' },
        { role: 'forceReload' },
        { role: 'toggleDevTools' },
        { type: 'separator' },
        { role: 'togglefullscreen' }
      ]
    },
    {
      label: 'Window',
      submenu: [{ role: 'minimize' }, { role: 'close' }]
    }
  ]

  const menu = Menu.buildFromTemplate(template)
  Menu.setApplicationMenu(menu)
}

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import { App } from './App'
import { Providers } from './lib/query'
import { ConfirmDialogProvider } from './components/ui/confirm-dialog'
import { ToastViewport } from './components/ui/toast'
import { initializePwaCache } from './lib/pwa-cache'
import './index.css'

// 供 index.html 中的自愈脚本判断入口模块是否成功执行。
window.__nextnavEntryLoaded = true

registerSW({ immediate: true })

async function renderApp() {
  await initializePwaCache().catch((err) => {
    console.warn('离线缓存初始化失败', err)
  })
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <Providers>
        <ConfirmDialogProvider>
          <App />
          <ToastViewport />
        </ConfirmDialogProvider>
      </Providers>
    </StrictMode>,
  )
}

void renderApp()
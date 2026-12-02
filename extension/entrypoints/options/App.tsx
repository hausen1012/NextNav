import { SettingsPanel } from '../../components/SettingsPanel'

// 独立设置页：右键收藏缺少配置时由后台打开，内容与弹窗「设置」标签一致。
export function App() {
  return (
    <main className='min-h-screen bg-background px-4 py-8'>
      <div className='mx-auto w-full max-w-[420px] space-y-3'>
        <header className='px-1'>
          <h1 className='text-base font-semibold'>NextNav 收藏助手</h1>
          <p className='mt-1 text-[12px] text-muted-foreground'>连接自建站点后即可收藏与浏览导航链接。</p>
        </header>

        <SettingsPanel />

        <p className='px-1 text-[11px] leading-5 text-muted-foreground'>
          快捷键 Alt+Shift+S 可在 chrome://extensions/shortcuts 中调整。
        </p>
      </div>
    </main>
  )
}

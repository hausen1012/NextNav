import { createRoot } from 'react-dom/client'
import '../../assets/tailwind.css'
import { applySystemTheme } from '../../lib/theme'
import { App } from './App'

applySystemTheme()

const root = document.getElementById('root')
if (root) {
  createRoot(root).render(<App />)
}

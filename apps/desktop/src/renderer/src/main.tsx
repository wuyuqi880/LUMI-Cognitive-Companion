import './assets/main.css'
import './assets/playful-panel.css'

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import LumiWorkbench from './LumiWorkbench'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <LumiWorkbench />
  </StrictMode>
)

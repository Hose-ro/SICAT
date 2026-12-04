import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { registerServiceWorker } from './lib/registerServiceWorker'
import { iniciarSentry } from './lib/sentry'

const opcionesSentry = iniciarSentry()
registerServiceWorker()

createRoot(document.getElementById('root'), opcionesSentry).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

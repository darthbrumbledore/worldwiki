import React from 'react'
import ReactDOM from 'react-dom/client'
import '@fontsource/crimson-pro/400.css'
import '@fontsource/crimson-pro/400-italic.css'
import '@fontsource/crimson-pro/600.css'
import '@fontsource/crimson-pro/600-italic.css'
import '@fontsource/crimson-pro/700.css'
import '@fontsource/pt-sans/400.css'
import '@fontsource/pt-sans/400-italic.css'
import '@fontsource/pt-sans/700.css'
import '@fontsource/spline-sans-mono/400.css'
import '@fontsource/spline-sans-mono/500.css'
import '@fontsource/spline-sans-mono/600.css'
import App from './App'
import './index.css'
import './store/useThemeStore'
import './store/usePreferencesStore'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)

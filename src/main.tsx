import ReactDOM from 'react-dom/client'
import App from './App'
import './index.css'

// StrictMode is intentionally omitted: its dev-only double effect invocation makes drei <Html>
// portals synchronously unmount nested roots during render (console errors, no production impact).
ReactDOM.createRoot(document.getElementById('root')!).render(<App />)

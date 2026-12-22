import '@fontsource/ibm-plex-sans/400.css'
import '@fontsource/ibm-plex-sans/500.css'
import '@fontsource/ibm-plex-sans/600.css'
import '@fontsource/ibm-plex-sans/700.css'
import '@fontsource/ibm-plex-sans-arabic/arabic-400.css'
import '@fontsource/ibm-plex-sans-arabic/arabic-500.css'
import '@fontsource/ibm-plex-sans-arabic/arabic-600.css'
import '@fontsource/ibm-plex-sans-arabic/arabic-700.css'
import './tokens.css'
import './base.css'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { App } from './App'
import { ApiError } from './lib/api'
import { LanguageProvider } from './lib/i18n'
import { SessionProvider } from './lib/session'
import { Crash } from './ui/Crash'
import { ToastProvider } from './ui/kit'

const client = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 5000, refetchInterval: 20000, retry: (n, e) => !(e instanceof ApiError) && n < 1 },
  },
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Crash>
    <LanguageProvider>
      <QueryClientProvider client={client}>
        <BrowserRouter>
          <SessionProvider>
            <ToastProvider>
              <App />
            </ToastProvider>
          </SessionProvider>
        </BrowserRouter>
      </QueryClientProvider>
    </LanguageProvider>
    </Crash>
  </StrictMode>,
)

if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js')

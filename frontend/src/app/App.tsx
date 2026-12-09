import { RouterProvider } from 'react-router-dom'
import { router } from './router'
import { ToastProvider } from '../components/ui'
import { AuthProvider } from '../features/auth'
import { MekaAiChatProvider } from '../features/meka-ai/MekaAiChatContext'

export function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <MekaAiChatProvider>
          <RouterProvider router={router} />
        </MekaAiChatProvider>
      </ToastProvider>
    </AuthProvider>
  )
}

export default App

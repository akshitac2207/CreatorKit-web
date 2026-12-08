import { Route, Routes } from 'react-router-dom'
import { DefaultRedirect, GuestOnly, RequireAuth } from './auth/guards.jsx'
import { RegisterPage } from './pages/RegisterPage.jsx'
import { LoginPage } from './pages/LoginPage.jsx'
import { OnboardingPage } from './pages/OnboardingPage.jsx'
import { HomePage } from './pages/HomePage.jsx'

export default function App() {
  return (
    <Routes>
      <Route element={<GuestOnly />}>
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/login" element={<LoginPage />} />
      </Route>
      <Route element={<RequireAuth />}>
        <Route path="/onboarding" element={<OnboardingPage />} />
        <Route path="/home" element={<HomePage />} />
      </Route>
      <Route path="*" element={<DefaultRedirect />} />
    </Routes>
  )
}

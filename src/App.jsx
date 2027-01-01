import { Route, Routes } from 'react-router-dom'
import { DefaultRedirect, GuestOnly, RequireAuth, RequireProfile } from './auth/guards.jsx'
import { RegisterPage } from './pages/RegisterPage.jsx'
import { LoginPage } from './pages/LoginPage.jsx'
import { OnboardingPage } from './pages/OnboardingPage.jsx'
import { HomePage } from './pages/HomePage.jsx'
import { IdeaBoardPage } from './pages/IdeaBoardPage.jsx'
import { CalendarPage } from './pages/CalendarPage.jsx'
import { RepurposePage } from './pages/RepurposePage.jsx'
import { BrandVoicePage } from './pages/BrandVoicePage.jsx'
import { AnalyticsPage } from './pages/AnalyticsPage.jsx'
import { ReviewPage } from './pages/ReviewPage.jsx'
import { LandingPage } from './pages/LandingPage.jsx'
import { AccountPage } from './pages/AccountPage.jsx'
import { VideosPage } from './pages/VideosPage.jsx'
import { IdentityPage } from './pages/IdentityPage.jsx'
import { InstagramCallbackPage, InstagramPage } from './instagram/InstagramPage.jsx'
import { PrivacyPage } from './pages/PrivacyPage.jsx'

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/privacy" element={<PrivacyPage />} />
      <Route element={<GuestOnly />}>
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/login" element={<LoginPage />} />
      </Route>
      <Route element={<RequireAuth />}>
        <Route path="/onboarding" element={<OnboardingPage />} />
        <Route path="/home" element={<HomePage />} />
        <Route path="/calendar" element={<CalendarPage />} />
        <Route path="/settings/voice" element={<BrandVoicePage />} />
        <Route path="/settings/identity" element={<IdentityPage />} />
        <Route path="/settings/instagram" element={<InstagramPage />} />
        <Route path="/instagram/callback" element={<InstagramCallbackPage />} />
        <Route path="/settings/account" element={<AccountPage />} />
        <Route path="/analytics" element={<AnalyticsPage />} />
        <Route path="/review" element={<ReviewPage />} />
        <Route path="/videos" element={<VideosPage />} />
        <Route element={<RequireProfile />}>
          <Route path="/ideas" element={<IdeaBoardPage />} />
          <Route path="/repurpose" element={<RepurposePage />} />
        </Route>
      </Route>
      <Route path="*" element={<DefaultRedirect />} />
    </Routes>
  )
}

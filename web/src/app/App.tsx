import { BrowserRouter, HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { isDemo } from '@/lib/supabase'
import { AuthGate } from './AuthGate'
import { Layout } from './Layout'
import { ClassPage } from '@/features/class/ClassPage'
import { StudentPage } from '@/features/student/StudentPage'
import { SettingsPage } from '@/features/settings/SettingsPage'
import { MarkPage } from '@/features/marks/MarkPage'
import { ReportPage } from '@/features/report/ReportPage'

// The demo is served from any static path, so it routes by hash.
const Router = isDemo ? HashRouter : BrowserRouter

export function App() {
  return (
    <Router>
      <AuthGate>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<ClassPage />} />
            <Route path="student/:studentId" element={<StudentPage />} />
            <Route path="mark" element={<MarkPage />} />
            <Route path="report" element={<ReportPage />} />
            <Route path="manage" element={<SettingsPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </AuthGate>
    </Router>
  )
}

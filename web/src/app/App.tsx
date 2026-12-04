import { useContext } from 'react'
import { BrowserRouter, HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { isDemo } from '@/lib/supabase'
import { AuthGate } from './AuthGate'
import { Layout } from './Layout'
import { ClassContext, useAccount } from './ClassContext'
import { ClassPage } from '@/features/class/ClassPage'
import { StudentPage } from '@/features/student/StudentPage'
import { SettingsPage } from '@/features/settings/SettingsPage'
import { MarkPage } from '@/features/marks/MarkPage'
import { ReportPage } from '@/features/report/ReportPage'
import { UsersPage } from '@/features/users/UsersPage'

// The demo is served from any static path, so it routes by hash.
const Router = isDemo ? HashRouter : BrowserRouter

function AppRoutes() {
  const cls = useContext(ClassContext)
  const { isAdmin } = useAccount()
  return (
    <Routes>
      <Route element={<Layout />}>
        {cls && (
          <>
            <Route index element={<ClassPage />} />
            <Route path="student/:studentId" element={<StudentPage />} />
            <Route path="report" element={<ReportPage />} />
            {/* Marking and class management change data: teachers of the class only. */}
            {cls.canEdit && <Route path="mark" element={<MarkPage />} />}
            {cls.canEdit && <Route path="manage" element={<SettingsPage />} />}
          </>
        )}
        {isAdmin && <Route path="users" element={<UsersPage />} />}
        <Route path="*" element={<Navigate to={cls ? '/' : '/users'} replace />} />
      </Route>
    </Routes>
  )
}

export function App() {
  return (
    <Router>
      <AuthGate>
        <AppRoutes />
      </AuthGate>
    </Router>
  )
}

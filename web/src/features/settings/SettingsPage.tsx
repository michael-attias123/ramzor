import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { UploadCard } from './UploadCard'
import { DemoClassCard } from './DemoClassCard'
import { WeeksList } from './WeeksList'
import { ThresholdsCard } from './ThresholdsCard'
import { RosterCard } from './RosterCard'
import { AccountCard } from './AccountCard'

export function SettingsPage() {
  const { hash } = useLocation()
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView()
  }, [hash])
  return (
    <div className="flex flex-col gap-5">
      <h1 className="sr-only">ניהול כיתה</h1>
      <UploadCard />
      <DemoClassCard />
      <WeeksList />
      <ThresholdsCard kind="week" />
      <ThresholdsCard kind="day" />
      <RosterCard />
      <AccountCard />
    </div>
  )
}

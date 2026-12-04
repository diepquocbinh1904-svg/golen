import { PageHeader } from '../components/layout/PageHeader'
import { AccountSection } from '../components/settings/AccountSection'
import { GoalsSection } from '../components/settings/GoalsSection'
import { ProfileSection } from '../components/settings/ProfileSection'

export function SettingsPage() {
  return (
    <>
      <PageHeader eyebrow="Cài đặt" title="Hồ sơ & mục tiêu" />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] xl:items-start xl:gap-5">
        <ProfileSection />
        <div className="flex flex-col gap-4 xl:gap-5">
          <GoalsSection />
          <AccountSection />
        </div>
      </div>
    </>
  )
}

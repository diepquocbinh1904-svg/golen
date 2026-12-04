import { Outlet } from 'react-router-dom'
import { AppBackground } from './AppBackground'
import { BottomNav } from './BottomNav'
import { Sidebar } from './Sidebar'

export function AppShell() {
  return (
    <>
      <AppBackground />
      <Sidebar />
      <main
        className="mx-auto w-full max-w-[1400px] px-4 pt-[max(16px,env(safe-area-inset-top))] pb-[calc(env(safe-area-inset-bottom)+104px)] md:pt-6 md:pr-6 md:pb-10 md:pl-[116px] xl:pl-[288px]"
      >
        <Outlet />
      </main>
      <BottomNav />
    </>
  )
}

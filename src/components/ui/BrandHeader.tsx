import { Link } from 'react-router-dom'

import LinkaLogo from '@/components/brand/LinkaLogo'
import LanguageSwitcher from '@/components/ui/LanguageSwitcher'
import { cn } from '@/lib/cn'

/** The page head: the LINKA :))) logo (the way home) and the languages, top right. */
export default function BrandHeader({ className }: { className?: string }) {
  return (
    <div className={cn('flex min-h-11 items-center justify-between gap-3', className)}>
      <Link to="/home" className="pointer-events-auto flex min-h-11 items-center rounded-md outline-none focus-visible:ring-2 focus-visible:ring-graphite/40">
        <LinkaLogo className="h-[1.35rem]" />
      </Link>
      <LanguageSwitcher />
    </div>
  )
}

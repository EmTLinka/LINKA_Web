import { cn } from '@/lib/cn'

/**
 * The LINKA :))) logo, traced from the original artwork so it stays sharp at
 * any size. Its proportions and colour are fixed: size it by height only.
 * `public/brand/linka-logo.svg` is the same drawing as a file.
 *
 * `animate` plays the short "saved" flourish: the three arcs arrive one after
 * another. With reduced motion they are simply there.
 */
export default function LinkaLogo({ className, animate = false }: { className?: string; animate?: boolean }) {
  return (
    <svg viewBox="104 140 830 256" role="img" aria-label="LINKA :)))" className={cn('block w-auto shrink-0', className)}>
      <g fill="var(--color-linka)">
        <path d="M108 198H123.5V314.5H191V329H108Z" />
        <path d="M221 198H237V329H221Z" />
        <path d="M273.8 198H291.5L367 295.5V198H382.2V329H365L289 231V329H273.8Z" />
        <path d="M418 198H433.5V255L494 198H518.5L466 257L520.5 329H500L449 263L433.5 280V329H418Z" />
        <path d="M599.5 198H619L682.5 329H665.5L609.3 216L555 329H538Z" />
        <ellipse cx="610" cy="287.5" rx="9" ry="5.6" opacity=".82" />
        <circle cx="735.5" cy="234.5" r="9.8" />
        <circle cx="736" cy="301.5" r="9" />
      </g>
      <g fill="none" stroke="var(--color-linka)" strokeWidth="13.2" strokeLinecap="round">
        {['M782.5 191A153 153 0 0 1 781.5 345', 'M836.3 169A190 190 0 0 1 834.3 367', 'M887.3 149A217 217 0 0 1 885.5 388'].map((d, i) => (
          <path
            key={d}
            d={d}
            className={animate ? 'animate-[linka-arc_520ms_var(--ease-calm)_both] motion-reduce:animate-none' : undefined}
            style={animate ? { animationDelay: `${180 + i * 170}ms` } : undefined}
          />
        ))}
      </g>
    </svg>
  )
}

import { Sec } from './ui/Sec'
import { cn } from '../lib/utils'
import { useTheme } from '../lib/theme'

const OPTIONS = [
  {
    value: 'dark',
    label: 'Tmavý',
    preview: 'bg-[#080b16] border-[#202948]',
    bar: 'bg-[#161e38]',
    line: 'bg-[#4a7bff]',
  },
  {
    value: 'light',
    label: 'Světlý',
    preview: 'bg-[#e4dfd8] border-[#cfc7bc]',
    bar: 'bg-[#f4f1ec]',
    line: 'bg-[#2d5fe8]',
  },
]

export function ThemeSettings({ className }) {
  const [theme, setTheme] = useTheme()

  return (
    <div className={className}>
      <Sec>Vzhled</Sec>
      <p className="text-xs text-ctrl-text2 mb-3 leading-relaxed">
        Barevný režim portálu. Volba se uloží v tomto prohlížeči.
      </p>
      <div className="grid grid-cols-2 gap-2.5" role="radiogroup" aria-label="Barevný režim">
        {OPTIONS.map(option => {
          const active = theme === option.value
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => setTheme(option.value)}
              className={cn(
                'p-2 border rounded-xl text-left transition-colors cursor-pointer',
                active
                  ? 'border-ctrl-accent bg-ctrl-accent/10'
                  : 'border-ctrl-border hover:border-ctrl-border2'
              )}
            >
              <div className={cn('h-14 rounded-lg border p-1.5 flex gap-1.5', option.preview)}>
                <div className={cn('w-4 rounded', option.bar)} />
                <div className="flex-1 flex flex-col gap-1">
                  <div className={cn('h-2.5 rounded', option.bar)} />
                  <div className={cn('h-1.5 w-2/3 rounded', option.line)} />
                  <div className={cn('flex-1 rounded', option.bar)} />
                </div>
              </div>
              <div className="flex items-center gap-2 mt-2 px-0.5">
                <span
                  className={cn(
                    'w-3.5 h-3.5 rounded-full border flex items-center justify-center',
                    active ? 'border-ctrl-accent' : 'border-ctrl-border2'
                  )}
                >
                  {active && <span className="w-1.5 h-1.5 rounded-full bg-ctrl-accent" />}
                </span>
                <span className={cn('text-[13px] font-medium', active ? 'text-ctrl-text' : 'text-ctrl-text2')}>
                  {option.label}
                </span>
              </div>
            </button>
          )
        })}
      </div>
    </div>
  )
}

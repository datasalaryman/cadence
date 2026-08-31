import { cn } from '#/lib/utils'

export function TokenMark({
  symbol,
  icon,
  className,
}: {
  symbol: string
  icon?: string | null
  className?: string
}) {
  return (
    <span
      className={cn(
        'grid size-9 shrink-0 place-items-center rounded-full text-[10px] font-black tracking-[-0.04em] ring-1 ring-black/10',
        'bg-stone-200 text-stone-900',
        className,
      )}
    >
      {icon ? (
        <img
          src={icon}
          alt=""
          className="size-full rounded-full object-cover"
        />
      ) : (
        symbol.slice(0, 3)
      )}
    </span>
  )
}

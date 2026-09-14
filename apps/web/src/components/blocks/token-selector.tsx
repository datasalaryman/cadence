import { useQuery } from '@tanstack/react-query'
import {
  Check,
  ChevronDown,
  LoaderCircle,
  Search,
  ShieldCheck,
} from 'lucide-react'
import { useEffect, useState } from 'react'

import { TokenMark } from '#/components/blocks/token-mark'
import { Button } from '#/components/ui/button'
import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '#/components/ui/command'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '#/components/ui/popover'
import { cn } from '#/lib/utils'
import { orpc } from '#/orpc/client'
import type { Token } from '#/orpc/schema'

export function TokenSelector({
  value,
  excludeAddress,
  ariaLabel,
  onValueChange,
}: {
  value: Token | null
  excludeAddress?: string
  ariaLabel: string
  onValueChange: (value: Token) => void
}) {
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')

  useEffect(() => {
    const timeout = window.setTimeout(
      () => setDebouncedSearch(search.trim()),
      500,
    )
    return () => window.clearTimeout(timeout)
  }, [search])

  const canSearch = open && debouncedSearch.length >= 2
  const tokenQuery = useQuery(
    orpc.tokens.list.queryOptions({
      input: { query: debouncedSearch || 'disabled' },
      enabled: canSearch,
      staleTime: 5 * 60 * 1000,
    }),
  )
  const availableTokens = (tokenQuery.data ?? []).filter(
    (token) => token.address !== excludeAddress,
  )

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          aria-label={ariaLabel}
          aria-expanded={open}
          className="h-auto min-h-16 w-full justify-between rounded-2xl border-black/12 bg-white px-4 py-3 shadow-none hover:bg-[#faf9f3]"
        >
          <span className="flex min-w-0 items-center gap-3 text-left">
            {value ? (
              <TokenMark symbol={value.symbol} icon={value.icon} />
            ) : (
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-stone-100 ring-1 ring-black/10">
                <Search className="size-4 text-black/45" />
              </span>
            )}
            <span className="min-w-0">
              <span className="block font-semibold">
                {value?.name ?? 'Find a token'}
              </span>
              <span className="block truncate font-mono text-[10px] font-normal text-black/42">
                {value
                  ? `${value.symbol} · ${value.address}`
                  : 'Search name, symbol, or mint address'}
              </span>
            </span>
          </span>
          <ChevronDown className="size-4 shrink-0 text-black/35" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        className="w-[var(--radix-popover-trigger-width)] rounded-2xl border-black/10 p-0"
        align="start"
      >
        <Command shouldFilter={false}>
          <CommandInput
            value={search}
            onValueChange={setSearch}
            placeholder="Name, symbol, or mint address..."
          />
          <CommandList className="max-h-72">
            {!canSearch ? (
              <SearchMessage>
                Enter at least 2 characters to search Jupiter.
              </SearchMessage>
            ) : tokenQuery.isFetching ? (
              <SearchMessage>
                <LoaderCircle className="mx-auto mb-2 size-4 animate-spin" />
                Searching Jupiter tokens...
              </SearchMessage>
            ) : tokenQuery.isError ? (
              <SearchMessage>
                Token search is unavailable. Try again shortly.
              </SearchMessage>
            ) : availableTokens.length === 0 ? (
              <SearchMessage>No matching tokens found.</SearchMessage>
            ) : (
              <CommandGroup heading="Jupiter tokens">
                {availableTokens.map((token) => (
                  <CommandItem
                    key={token.address}
                    value={token.address}
                    className="rounded-xl px-3 py-3"
                    onSelect={() => {
                      if (token.address === excludeAddress) return
                      onValueChange(token)
                      setSearch('')
                      setOpen(false)
                    }}
                  >
                    <TokenMark symbol={token.symbol} icon={token.icon} />
                    <span className="min-w-0">
                      <span className="flex items-center gap-1.5 font-semibold">
                        {token.name}
                        {token.isVerified && (
                          <ShieldCheck
                            className="size-3.5 text-[#659000]"
                            aria-label="Verified"
                          />
                        )}
                      </span>
                      <span className="block truncate text-xs text-black/45">
                        {token.symbol}
                        {token.price === null
                          ? ''
                          : ` · $${token.price.toLocaleString(undefined, { maximumSignificantDigits: 5 })}`}
                      </span>
                    </span>
                    <Check
                      className={cn(
                        'ml-auto size-4',
                        value?.address === token.address
                          ? 'opacity-100'
                          : 'opacity-0',
                      )}
                    />
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}

function SearchMessage({ children }: { children: React.ReactNode }) {
  return (
    <output className="block px-5 py-8 text-center text-sm text-black/45">
      {children}
    </output>
  )
}

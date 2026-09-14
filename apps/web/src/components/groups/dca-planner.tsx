import { useForm } from '@tanstack/react-form'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  CalendarDays,
  Check,
  Clock3,
  Info,
  ShieldCheck,
  Sparkles,
  WalletCards,
} from 'lucide-react'
import { useEffect, useState } from 'react'

import { TokenSelector } from '#/components/blocks/token-selector'
import { Badge } from '#/components/ui/badge'
import { Button } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import { Label } from '#/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '#/components/ui/select'
import { parseTokenAmount } from '#/lib/token-amount'
import { orpc } from '#/orpc/client'
import type { Token } from '#/orpc/schema'

const USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
const SOL_MINT = 'So11111111111111111111111111111111111111112'

const frequencies = [
  { value: 'daily', label: 'Every day' },
  { value: 'weekly', label: 'Every week' },
  { value: 'biweekly', label: 'Every 2 weeks' },
  { value: 'monthly', label: 'Every month' },
] as const

export function DcaPlanner() {
  const queryClient = useQueryClient()
  const [submissionError, setSubmissionError] = useState<string | null>(null)
  const createJob = useMutation(
    orpc.jobs.create.mutationOptions({
      onSuccess: () => {
        void queryClient.invalidateQueries({ queryKey: orpc.jobs.list.key() })
      },
    }),
  )
  const form = useForm({
    defaultValues: {
      inputToken: null as Token | null,
      outputToken: null as Token | null,
      amount: '100',
      frequency: 'weekly',
      expiry: '2026-11-23',
    },
    onSubmit: async ({ value }) => {
      setSubmissionError(null)
      createJob.reset()
      const { inputToken, outputToken } = value
      if (
        !inputToken ||
        !outputToken ||
        inputToken.address === outputToken.address
      ) {
        setSubmissionError('Choose two different tokens.')
        return
      }
      const amount = parseTokenAmount(value.amount, inputToken.decimals)
      if ('error' in amount) {
        setSubmissionError(amount.error ?? 'Enter a valid amount.')
        return
      }
      const expiresAt = new Date(`${value.expiry}T00:00:00Z`)
      if (!Number.isFinite(expiresAt.getTime()) || expiresAt <= new Date()) {
        setSubmissionError('Choose an expiry date in the future.')
        return
      }
      const recurrence = frequencies.find(
        (frequency) => frequency.value === value.frequency,
      )?.value
      if (!recurrence) return
      try {
        await createJob.mutateAsync({
          type: 'dca',
          payloadVersion: '1',
          recurrence,
          expiresAt: expiresAt.toISOString(),
          payload: {
            inputTokenAddress: inputToken.address,
            inputTokenSymbol: inputToken.symbol,
            outputTokenAddress: outputToken.address,
            outputTokenSymbol: outputToken.symbol,
            inputAmountBaseUnits: amount.baseUnits.toString(),
            inputTokenDecimals: inputToken.decimals,
          },
        })
      } catch (error) {
        setSubmissionError(
          error instanceof Error ? error.message : 'Could not submit the job.',
        )
      }
    },
  })
  const defaultTokensQuery = useQuery(
    orpc.tokens.list.queryOptions({
      input: { query: `${USDC_MINT},${SOL_MINT}` },
      staleTime: 60 * 60 * 1000,
    }),
  )

  useEffect(() => {
    if (!defaultTokensQuery.data) return

    const usdc = defaultTokensQuery.data.find(
      (token) => token.address === USDC_MINT,
    )
    const sol = defaultTokensQuery.data.find(
      (token) => token.address === SOL_MINT,
    )

    if (!form.state.values.inputToken && usdc) {
      form.setFieldValue('inputToken', usdc)
    }
    if (!form.state.values.outputToken && sol) {
      form.setFieldValue('outputToken', sol)
    }
  }, [defaultTokensQuery.data, form])

  return (
    <main className="relative min-h-screen overflow-hidden bg-[#f4f1e8] text-[#171712] selection:bg-[#c9ff55]">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_18%_8%,rgba(201,255,85,0.3),transparent_28%),radial-gradient(circle_at_92%_72%,rgba(165,208,255,0.35),transparent_26%)]" />
      <div className="pointer-events-none absolute inset-0 opacity-[0.18] [background-image:linear-gradient(to_right,#282820_1px,transparent_1px),linear-gradient(to_bottom,#282820_1px,transparent_1px)] [background-size:44px_44px]" />

      <header className="relative z-10 flex h-20 items-center justify-between border-b border-black/10 px-5 sm:px-8 lg:px-12">
        <a
          href="/"
          className="flex items-center gap-3 text-inherit no-underline"
        >
          <span className="grid size-9 place-items-center rounded-[11px] bg-[#171712] text-[#c9ff55] shadow-[3px_3px_0_#c9ff55]">
            <Sparkles className="size-4" />
          </span>
          <span className="font-display text-xl font-semibold tracking-[-0.03em]">
            Cadence
          </span>
        </a>
        <div className="flex items-center gap-2">
          <Badge className="hidden rounded-full border-black/10 bg-white/55 px-3 py-1.5 font-mono text-[10px] font-medium tracking-wider text-black shadow-none sm:inline-flex">
            SOLANA DEVNET
          </Badge>
          <Button
            type="button"
            variant="outline"
            className="h-10 rounded-full border-black/15 bg-white/65 px-4 text-xs font-semibold shadow-none"
          >
            <WalletCards className="size-4" />
            Connect wallet
          </Button>
        </div>
      </header>

      <section className="relative z-[1] mx-auto grid w-full max-w-7xl gap-10 px-5 py-12 sm:px-8 sm:py-16 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16 lg:px-12 lg:py-20">
        <div className="flex flex-col justify-between gap-10 lg:py-4">
          <div>
            <p className="mb-5 flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-black/55">
              <span className="size-2 rounded-full bg-[#79a400] shadow-[0_0_0_4px_rgba(121,164,0,0.12)]" />
              Automated accumulation
            </p>
            <h1 className="font-display max-w-xl text-5xl font-semibold leading-[0.94] tracking-[-0.055em] sm:text-6xl lg:text-7xl">
              Build a position,{' '}
              <span className="italic text-black/45">one interval</span> at a
              time.
            </h1>
            <p className="mt-7 max-w-lg text-base leading-7 text-black/58 sm:text-lg">
              Set a token and cadence. Cadence turns market timing into a quiet,
              repeatable habit.
            </p>
          </div>

          <div className="grid max-w-lg grid-cols-3 gap-3">
            {[
              ['01', 'Choose asset'],
              ['02', 'Set rhythm'],
              ['03', 'Stay steady'],
            ].map(([number, label]) => (
              <div className="border-t border-black/20 pt-3" key={number}>
                <span className="font-mono text-[10px] text-black/35">
                  {number}
                </span>
                <p className="mt-1 text-xs font-semibold sm:text-sm">{label}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="relative">
          <div className="absolute -right-2 -top-3 hidden rotate-3 rounded-full border border-black/15 bg-[#c9ff55] px-4 py-2 font-mono text-[10px] font-bold uppercase tracking-widest shadow-[3px_3px_0_#171712] sm:block">
            Plan preview
          </div>
          <form
            className="overflow-hidden rounded-[28px] border border-black/15 bg-[#fffdf8]/90 shadow-[0_28px_80px_rgba(38,36,25,0.14)] backdrop-blur-sm"
            onSubmit={(event) => {
              event.preventDefault()
              event.stopPropagation()
              void form.handleSubmit()
            }}
          >
            <div className="border-b border-black/10 px-6 py-6 sm:px-8">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-black/42">
                    New strategy
                  </p>
                  <h2 className="font-display mt-1 text-3xl font-semibold tracking-[-0.035em]">
                    Configure your DCA
                  </h2>
                </div>
                <span className="grid size-10 place-items-center rounded-full border border-black/10 bg-[#eeeadf]">
                  <Clock3 className="size-4" />
                </span>
              </div>
            </div>

            <div className="space-y-7 px-6 py-7 sm:px-8 sm:py-8">
              <form.Subscribe
                selector={(state) => [
                  state.values.inputToken,
                  state.values.outputToken,
                ]}
              >
                {([inputToken, outputToken]) => (
                  <div className="space-y-5">
                    <form.Field name="inputToken">
                      {(field) => (
                        <div className="space-y-2.5">
                          <Label className="text-xs font-bold uppercase tracking-[0.12em] text-black/55">
                            With
                          </Label>
                          <TokenSelector
                            ariaLabel="Select the token to provide"
                            value={field.state.value}
                            excludeAddress={outputToken?.address}
                            onValueChange={(value) => {
                              if (value.address !== outputToken?.address)
                                field.handleChange(value)
                            }}
                          />
                        </div>
                      )}
                    </form.Field>

                    <form.Field
                      name="amount"
                      validators={{
                        onChange: ({ value }) =>
                          value
                            ? parseTokenAmount(value, inputToken?.decimals)
                                .error
                            : undefined,
                        onBlur: ({ value }) =>
                          parseTokenAmount(value, inputToken?.decimals).error,
                        onSubmit: ({ value }) =>
                          parseTokenAmount(value, inputToken?.decimals).error,
                      }}
                    >
                      {(field) => {
                        const error = field.state.meta.errors[0]
                        return (
                          <div className="space-y-2.5">
                            <div className="flex items-end justify-between gap-3">
                              <Label
                                htmlFor={field.name}
                                className="text-xs font-bold uppercase tracking-[0.12em] text-black/55"
                              >
                                Amount
                              </Label>
                              {inputToken && (
                                <span className="font-mono text-[9px] uppercase tracking-wider text-black/38">
                                  Up to {inputToken.decimals} decimals
                                </span>
                              )}
                            </div>
                            <div className="relative">
                              <Input
                                id={field.name}
                                name={field.name}
                                type="text"
                                inputMode="decimal"
                                autoComplete="off"
                                placeholder="0.00"
                                value={field.state.value}
                                aria-invalid={Boolean(error)}
                                aria-describedby={`${field.name}-help`}
                                onBlur={field.handleBlur}
                                onChange={(event) =>
                                  field.handleChange(event.target.value)
                                }
                                className="h-14 rounded-2xl border-black/12 bg-white px-4 pr-20 text-lg font-semibold shadow-none"
                              />
                              <span className="pointer-events-none absolute right-4 top-1/2 max-w-16 -translate-y-1/2 truncate text-sm font-bold text-black/45">
                                {inputToken?.symbol ?? 'TOKEN'}
                              </span>
                            </div>
                            <p
                              id={`${field.name}-help`}
                              className={
                                error ? 'text-xs text-destructive' : 'sr-only'
                              }
                            >
                              {error
                                ? String(error)
                                : 'Enter the amount provided per order'}
                            </p>
                          </div>
                        )
                      }}
                    </form.Field>

                    <div className="flex items-center gap-3" aria-hidden="true">
                      <span className="h-px flex-1 bg-black/10" />
                      <span className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-black/35">
                        Swap for
                      </span>
                      <span className="h-px flex-1 bg-black/10" />
                    </div>

                    <form.Field name="outputToken">
                      {(field) => (
                        <div className="space-y-2.5">
                          <Label className="sr-only">Swap for</Label>
                          <TokenSelector
                            ariaLabel="Select the token to receive"
                            value={field.state.value}
                            excludeAddress={inputToken?.address}
                            onValueChange={(value) => {
                              if (value.address !== inputToken?.address)
                                field.handleChange(value)
                            }}
                          />
                        </div>
                      )}
                    </form.Field>
                  </div>
                )}
              </form.Subscribe>

              <div className="grid gap-5 sm:grid-cols-2">
                <form.Field name="frequency">
                  {(field) => (
                    <div className="space-y-2.5">
                      <Label className="text-xs font-bold uppercase tracking-[0.12em] text-black/55">
                        Frequency
                      </Label>
                      <Select
                        value={field.state.value}
                        onValueChange={(value) =>
                          field.handleChange(value ?? 'weekly')
                        }
                      >
                        <SelectTrigger className="h-12 w-full rounded-xl border-black/12 bg-white px-4 shadow-none">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="rounded-xl">
                          {frequencies.map((frequency) => (
                            <SelectItem
                              key={frequency.value}
                              value={frequency.value}
                            >
                              {frequency.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}
                </form.Field>
                <form.Field name="expiry">
                  {(field) => (
                    <div className="space-y-2.5">
                      <Label
                        htmlFor={field.name}
                        className="text-xs font-bold uppercase tracking-[0.12em] text-black/55"
                      >
                        Expiry
                      </Label>
                      <div className="relative">
                        <CalendarDays className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-black/40" />
                        <Input
                          id={field.name}
                          name={field.name}
                          type="date"
                          min="2026-09-01"
                          value={field.state.value}
                          onBlur={field.handleBlur}
                          onChange={(event) =>
                            field.handleChange(event.target.value)
                          }
                          className="h-12 rounded-xl border-black/12 bg-white pl-11 shadow-none"
                        />
                      </div>
                    </div>
                  )}
                </form.Field>
              </div>

              <div className="rounded-2xl border border-black/10 bg-[#efede5] p-4 sm:p-5">
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                  <div>
                    <p className="font-mono text-[9px] uppercase tracking-widest text-black/42">
                      Per order
                    </p>
                    <form.Subscribe
                      selector={(state) =>
                        [state.values.amount, state.values.inputToken] as const
                      }
                    >
                      {([amount, inputToken]) => (
                        <p className="mt-1 truncate text-lg font-bold">
                          {amount || '—'} {inputToken?.symbol ?? ''}
                        </p>
                      )}
                    </form.Subscribe>
                  </div>
                  <div>
                    <p className="font-mono text-[9px] uppercase tracking-widest text-black/42">
                      Funding asset
                    </p>
                    <form.Subscribe
                      selector={(state) => state.values.inputToken}
                    >
                      {(inputToken) => (
                        <p className="mt-1 text-lg font-bold">
                          {inputToken?.symbol ?? '—'}
                        </p>
                      )}
                    </form.Subscribe>
                  </div>
                  <div className="col-span-2 border-t border-black/10 pt-3 sm:col-span-1 sm:border-l sm:border-t-0 sm:pl-4 sm:pt-0">
                    <p className="font-mono text-[9px] uppercase tracking-widest text-black/42">
                      Network fee
                    </p>
                    <p className="mt-1 text-lg font-bold">~$0.01</p>
                  </div>
                </div>
              </div>

              <form.Subscribe selector={(state) => state.isSubmitting}>
                {(isSubmitting) => (
                  <Button
                    type="submit"
                    disabled={isSubmitting}
                    className="h-14 w-full rounded-2xl bg-[#171712] text-sm font-bold text-white disabled:opacity-50"
                  >
                    {isSubmitting ? 'Submitting…' : 'Submit DCA job'}
                  </Button>
                )}
              </form.Subscribe>
              {submissionError && (
                <p role="alert" className="text-sm text-red-700">
                  {submissionError}
                </p>
              )}
              {createJob.isSuccess && (
                <output className="block break-all text-sm text-green-800">
                  Job queued: {createJob.data.id}
                </output>
              )}
              <p className="flex items-center justify-center gap-2 text-center text-[11px] leading-5 text-black/42">
                <Info className="size-3.5 shrink-0" />
                Jobs are saved for a future worker; execution is not yet
                available.
              </p>
              <p className="text-center text-xs">
                <a
                  href="/api/docs"
                  target="_blank"
                  rel="noreferrer"
                  className="underline"
                >
                  Open Swagger API
                </a>
              </p>
            </div>
          </form>

          <div className="mt-4 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[10px] font-semibold uppercase tracking-widest text-black/38">
            <span className="flex items-center gap-1.5">
              <ShieldCheck className="size-3.5" /> Non-custodial
            </span>
            <span className="flex items-center gap-1.5">
              <Check className="size-3.5" /> Route preview
            </span>
            <span>Powered by Solana</span>
          </div>
        </div>
      </section>
    </main>
  )
}

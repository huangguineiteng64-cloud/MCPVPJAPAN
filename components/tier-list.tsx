'use client'

import { useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import { Trophy } from 'lucide-react'
import { cn } from '@/lib/utils'
import { isReferenceRankings, type ReferenceRankings } from '@/lib/reference-rankings'
import { MinecraftSkin } from '@/components/minecraft-skin'
import styles from './tier-list.module.css'

type Mode = { id: string; label: string; icon: string }
type VanillaRanking = { name: string; rank: number; tier?: string }
type KitRankingPlayer = { name: string; rank: number; tier: string }
const rankingRefreshInterval = 30_000

const modes: Mode[] = [
  { id: 'overall', label: 'Overall', icon: 'overall' },
  { id: 'java-overall', label: 'Java Overall', icon: 'overall' },
  { id: 'bedrock-overall', label: '統合版 Overall', icon: 'overall' },
  { id: 'vanilla', label: 'Vanilla', icon: 'クリスタル　アイコン' },
  { id: 'uhc', label: 'UHC', icon: 'uhc' },
  { id: 'pot', label: 'Pot', icon: 'ポット　アイコン２' },
  { id: 'nethop', label: 'NethOP', icon: 'nethop' },
  { id: 'smp', label: 'SMP', icon: 'smp' },
  { id: 'sword', label: 'Sword', icon: 'sword' },
  { id: 'axe', label: 'Axe', icon: 'axe' },
  { id: 'mace', label: 'Mace', icon: 'mace' },
  { id: 'midfight', label: 'Mid Fight', icon: 'midfight' },
  { id: 'sg', label: 'SG', icon: 'sg' },
  { id: 'skywars', label: 'SkyWars', icon: 'SKY WARS' },
  { id: 'bedfight', label: 'BedFight', icon: 'betwars' },
  { id: 'buhc', label: 'BUHC', icon: 'buhc' },
  { id: 'creeper', label: 'Creeper', icon: 'creeper' },
  { id: 'cart', label: 'Cart', icon: 'cart' },
  { id: 'spear', label: 'Spear', icon: 'spear' },
]

const summaryModeIds = ['overall', 'java-overall', 'bedrock-overall']
const summaryModes = modes.filter((mode) => summaryModeIds.includes(mode.id))
const bedrockOnlyModeIds = ['midfight', 'sg', 'skywars', 'bedfight', 'buhc']
const javaKitIds = ['vanilla', 'uhc', 'pot', 'nethop', 'smp', 'sword', 'axe', 'mace', 'creeper', 'cart', 'spear']
const bedrockKitIds = ['midfight', 'sg', 'skywars', 'bedfight', 'buhc']
const summaryKitModes = {
  overall: modes.filter((mode) => [...javaKitIds, ...bedrockKitIds].includes(mode.id)),
  'java-overall': modes.filter((mode) => javaKitIds.includes(mode.id)),
  'bedrock-overall': modes.filter((mode) => bedrockKitIds.includes(mode.id)),
}
const tierColumns = [
  { level: 1, label: 'Tier 1', color: 'gold' },
  { level: 2, label: 'Tier 2', color: 'silver' },
  { level: 3, label: 'Tier 3', color: 'bronze' },
  { level: 4, label: 'Tier 4', color: 'slate' },
  { level: 5, label: 'Tier 5', color: 'slate' },
] as const

function getTierLevel(tier?: string) {
  const match = tier?.match(/(?:^|\D)([1-5])(?:\D|$)/)
  return match ? Number(match[1]) : null
}

function getTierOrder(tier?: string) {
  const match = tier?.match(/^(HT|LT)([1-5])$/i)
  if (!match) return null

  return (Number(match[2]) - 1) * 2 + (match[1].toUpperCase() === 'HT' ? 0 : 1)
}

function getTopTierKits(kits: Mode[], tiers?: Record<string, string>) {
  return kits
    .flatMap((kit, index) => {
      const tier = tiers?.[kit.id]
      const order = getTierOrder(tier)
      return tier && order !== null ? [{ kit, tier, order, index }] : []
    })
    .sort((first, second) => first.order - second.order || first.index - second.index)
    .slice(0, 8)
}

function getTierBadgeClass(tier?: string) {
  switch (getTierLevel(tier)) {
    case 1:
      return 'bg-amber-500/20 text-amber-300'
    case 2:
      return 'bg-slate-300/20 text-slate-200'
    case 3:
      return 'bg-amber-900/50 text-amber-300'
    default:
      return 'bg-slate-700/50 text-slate-300'
  }
}

function preserveKnownTiers(ranking: VanillaRanking[], previousRanking: VanillaRanking[]) {
  const previousByName = new Map(previousRanking.map((player) => [player.name, player]))
  const updatedRanking: VanillaRanking[] = ranking.map((player) => ({
    ...player,
    tier: player.tier || previousByName.get(player.name)?.tier,
  }))
  const includedNames = new Set(updatedRanking.map((player) => player.name))

  for (const player of previousRanking) {
    if (player.tier && !includedNames.has(player.name)) updatedRanking.push(player)
  }

  return updatedRanking.sort((first, second) => first.rank - second.rank)
}

export function TierList({
  vanillaRanking: initialVanillaRanking,
  initialIsStale,
  initialReferenceRankings,
  initialReferenceRankingsAreStale,
}: {
  vanillaRanking: VanillaRanking[]
  initialIsStale: boolean
  initialReferenceRankings: ReferenceRankings
  initialReferenceRankingsAreStale: boolean
}) {
  const [vanillaRanking, setVanillaRanking] = useState(initialVanillaRanking)
  const [referenceRankings, setReferenceRankings] = useState(initialReferenceRankings)
  const vanillaRankingRef = useRef(initialVanillaRanking)
  const [rankingRefreshFailed, setRankingRefreshFailed] = useState(initialIsStale)
  const [referenceRankingRefreshFailed, setReferenceRankingRefreshFailed] = useState(
    initialReferenceRankingsAreStale,
  )
  const [activeSummary, setActiveSummary] = useState('java-overall')
  const [activeKit, setActiveKit] = useState('java-overall')

  const updateVanillaRanking = (ranking: VanillaRanking[]) => {
    vanillaRankingRef.current = ranking
    setVanillaRanking(ranking)
  }

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    let referenceTimer: ReturnType<typeof setTimeout>
    let disposed = false
    const cacheKey = 'vanilla-ranking-cache'

    const refreshRanking = async () => {
      try {
        const response = await fetch('/api/ranking', { cache: 'no-store' })
        if (!response.ok) throw new Error('Ranking refresh failed')

        const data: unknown = await response.json()
        if (!Array.isArray(data)) throw new Error('Invalid ranking response')

        const ranking = data.filter(
          (player): player is VanillaRanking =>
            typeof player === 'object' &&
            player !== null &&
            'name' in player &&
            typeof player.name === 'string' &&
            'rank' in player &&
            typeof player.rank === 'number' &&
            (!('tier' in player) || typeof player.tier === 'string'),
        )
        if (ranking.length === 0) throw new Error('Ranking response contained no players')

        if (!disposed) {
          const rankingWithKnownTiers = preserveKnownTiers(ranking, vanillaRankingRef.current)
          updateVanillaRanking(rankingWithKnownTiers)
          setRankingRefreshFailed(false)
          try {
            window.localStorage.setItem(cacheKey, JSON.stringify(rankingWithKnownTiers))
          } catch {
            // Keep the in-memory update even when browser storage is unavailable.
          }
        }
      } catch {
        if (!disposed) setRankingRefreshFailed(true)
      } finally {
        if (!disposed) timer = setTimeout(refreshRanking, rankingRefreshInterval)
      }
    }

    const refreshReferenceRankings = async () => {
      try {
        const response = await fetch('/api/reference-rankings', { cache: 'no-store' })
        if (!response.ok) throw new Error(`Reference ranking refresh failed with HTTP ${response.status}`)

        const data: unknown = await response.json()
        if (!isReferenceRankings(data)) throw new Error('Invalid reference ranking response')

        if (!disposed) {
          setReferenceRankings(data)
          setReferenceRankingRefreshFailed(false)
        }
      } catch (error) {
        if (!disposed) {
          console.error('Failed to refresh reference rankings:', error)
          setReferenceRankingRefreshFailed(true)
        }
      } finally {
        if (!disposed) referenceTimer = setTimeout(refreshReferenceRankings, rankingRefreshInterval)
      }
    }

    try {
      const cachedData = window.localStorage.getItem(cacheKey)
      if (cachedData) {
        const parsedData: unknown = JSON.parse(cachedData)
        if (Array.isArray(parsedData)) {
          const cachedRanking = parsedData.filter(
            (player): player is VanillaRanking =>
              typeof player === 'object' &&
              player !== null &&
              'name' in player &&
              typeof player.name === 'string' &&
              'rank' in player &&
              typeof player.rank === 'number' &&
              (!('tier' in player) || typeof player.tier === 'string'),
          )
          if (cachedRanking.length > 0) updateVanillaRanking(cachedRanking)
        }
      }
    } catch {
      // Ignore invalid or unavailable browser storage and use the server data.
    }

    void refreshRanking()
    void refreshReferenceRankings()

    return () => {
      disposed = true
      clearTimeout(timer)
      clearTimeout(referenceTimer)
    }
  }, [])

  const activeMode =
    modes.find((m) => m.id === activeKit) ??
    modes.find((m) => m.id === activeSummary) ??
    modes[0]

  const showsRankingList =
    activeMode.id === 'overall' ||
    activeMode.id === 'java-overall' ||
    activeMode.id === 'bedrock-overall'
  const activeSummaryKits =
    activeMode.id in summaryKitModes
      ? summaryKitModes[activeMode.id as keyof typeof summaryKitModes]
      : null
  const activeRanking =
    activeMode.id === 'java-overall'
      ? referenceRankings.java
      : activeMode.id === 'bedrock-overall'
        ? referenceRankings.bedrock
        : referenceRankings.overall
  const rankingByRank = new Map(activeRanking.map((player) => [player.rank, player]))
  const rankingRowCount = Math.max(100, ...activeRanking.map((player) => player.rank))
  const kitRankingSource = bedrockOnlyModeIds.includes(activeMode.id)
    ? referenceRankings.bedrock
    : referenceRankings.java
  const rankedKitPlayers = kitRankingSource
    .flatMap((player) => {
      const tier = player.tiers[activeMode.id]
      if (!tier || getTierLevel(tier) === null) return []

      return [
        {
          name: player.name,
          tier,
          points: player.kitPoints[activeMode.id] ?? 0,
          overallRank: player.rank,
        },
      ]
    })
    .sort(
      (first, second) =>
        second.points - first.points ||
        first.overallRank - second.overallRank ||
        first.name.localeCompare(second.name),
    )
    .map(({ name, tier }, index) => ({ name, tier, rank: index + 1 }))
  const activeKitPlayers: KitRankingPlayer[] =
    activeMode.id === 'vanilla' && rankedKitPlayers.length === 0
      ? vanillaRanking.flatMap((player) =>
          player.tier && getTierLevel(player.tier) !== null
            ? [{ name: player.name, rank: player.rank, tier: player.tier }]
            : [],
        )
      : rankedKitPlayers

  const regularModes = (() => {
    if (activeSummary === 'java-overall') {
      return modes.filter((mode) => !bedrockOnlyModeIds.includes(mode.id) && !summaryModeIds.includes(mode.id))
    }

    if (activeSummary === 'bedrock-overall') {
      return modes.filter((mode) => bedrockOnlyModeIds.includes(mode.id))
    }

    return modes.filter((mode) => !summaryModeIds.includes(mode.id))
  })()

  return (
    <section id="tiers" aria-labelledby="tiers-heading" className="mx-auto max-w-7xl py-1 md:py-1">
      <h2 id="tiers-heading" className="sr-only">
        ティアリスト
      </h2>

      <div className="flex flex-col gap-0">
        <div role="tablist" aria-label="全体モード" className="mt-1 flex gap-1.5 overflow-x-auto pb-0">
          {summaryModes.map((mode) => {
            const selected = mode.id === activeSummary

            return (
              <button
                key={mode.id}
                type="button"
                role="tab"
                id={`tab-${mode.id}`}
                aria-selected={selected}
                aria-controls="tier-panel"
                onClick={() => {
                  setActiveSummary(mode.id)
                  setActiveKit(mode.id)
                }}
                className={cn(
                  'relative flex min-w-[110px] shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full border px-3 py-2 text-sm font-semibold transition-all duration-200',
                  selected
                    ? 'border-slate-300/40 bg-slate-300/10 text-white shadow-[0_0_12px_rgba(148,163,184,0.2)]'
                    : 'border-border bg-[#030a27]/40 text-muted-foreground hover:border-slate-300/30 hover:text-foreground',
                )}
              >
                <div
                  className={cn(
                    'relative flex size-8 items-center justify-center overflow-hidden rounded-md border border-white/10 bg-[#030a27] p-1 shadow-inner transition-transform duration-200 ease-out hover:scale-110',
                    !selected && 'bg-[#09152a]',
                  )}
                >
                  <Image
                    src={`/icons/${mode.icon}.png`}
                    alt=""
                    width={30}
                    height={30}
                    className={cn(
                      'size-full object-contain transition-transform duration-200 ease-out hover:scale-110',
                      !selected && 'opacity-60',
                    )}
                  />
                </div>
                <span className="leading-none">{mode.label}</span>
              </button>
            )
          })}
        </div>

        <div role="tablist" aria-label="ゲームモード" className="mt-1.5 flex gap-1.5 overflow-x-auto pb-px">
          {regularModes.map((mode) => {
            const selected = mode.id === activeKit

            return (
              <button
                key={mode.id}
                type="button"
                role="tab"
                id={`tab-${mode.id}`}
                aria-selected={selected}
                aria-controls="tier-panel"
                onClick={() => setActiveKit(mode.id)}
                className={cn(
                  'relative flex min-w-24 shrink-0 flex-col items-center gap-1 whitespace-nowrap rounded-t-xl border border-b-0 border-border px-4 pb-2 pt-3 text-sm font-semibold transition-colors',
                  selected
                    ? 'bg-card text-foreground shadow-[inset_0_-2px_0_0_var(--foreground)]'
                    : 'bg-card/40 text-muted-foreground hover:text-foreground',
                )}
              >
                <div
                  className={cn(
                    'relative flex size-12 items-center justify-center overflow-hidden rounded-md border border-white/10 bg-[#030a27] p-1 shadow-inner transition-transform duration-300 ease-out hover:scale-110',
                    !selected && 'bg-[#09152a]',
                  )}
                >
                  <Image
                    src={`/icons/${mode.icon}.png`}
                    alt=""
                    width={40}
                    height={40}
                    className={cn(
                      'size-full object-contain transition-transform duration-200 ease-out hover:scale-110',
                      !selected && 'opacity-60',
                    )}
                  />
                </div>
                <span className="mt-0.5 leading-none">{mode.label}</span>
              </button>
            )
          })}
        </div>
      </div>

      <div
        id="tier-panel"
        role="tabpanel"
        aria-labelledby={`tab-${activeMode.id}`}
        className="rounded-b-2xl rounded-tr-2xl border border-slate-400/20 bg-gradient-to-br from-[#101d31]/95 via-[#071226]/95 to-[#030711] p-4 shadow-[0_20px_60px_rgba(0,0,0,0.45)] md:p-6"
      >
        {showsRankingList ? (
          <div
            className={cn(
              'lg:max-h-[60vh] lg:overflow-y-auto lg:overscroll-contain',
              activeSummaryKits && 'overflow-x-auto',
            )}
          >
            <div className="space-y-0">
              {Array.from({ length: rankingRowCount }, (_, index) => index + 1).map((rank) => (
                <div
                  key={rank}
                  className={cn(
                    'relative z-0 overflow-visible transition-transform duration-150 ease-out hover:z-10 hover:scale-[1.03] active:z-10 active:scale-[1.03]',
                    activeSummaryKits ? styles.summaryRow : 'h-[50.5px]',
                  )}
                >
                  <div
                    className={cn(
                      'overflow-hidden rounded-lg',
                      activeSummaryKits ? styles.summaryRowContent : 'h-12',
                    )}
                  >
                    <div
                      className={cn(
                        'relative flex items-start overflow-hidden rounded-none bg-[#14233a]/95 text-foreground shadow-sm sm:items-center',
                        activeSummaryKits ? styles.summaryRowBackground : 'top-[-10px] h-[68px]',
                      )}
                    >
                      <div className={activeSummaryKits ? 'relative flex h-12 min-w-0 flex-1 sm:static sm:h-full sm:w-auto sm:flex-none' : 'contents'}>
                        <div
                          className={cn(
                            'relative z-[1] h-full shrink-0 [clip-path:polygon(0_0,100%_0,80%_100%,0_100%)]',
                            activeSummaryKits ? styles.summaryRankPanel : 'w-36 sm:w-48',
                            rank === 1 && 'bg-gradient-to-r from-amber-400 via-amber-300 to-yellow-400',
                            rank === 2 && 'bg-gradient-to-r from-slate-300 via-gray-200 to-slate-400',
                            rank === 3 && 'bg-gradient-to-r from-amber-700 via-orange-500 to-amber-800',
                            rank > 3 && 'bg-gradient-to-r from-gray-500 via-gray-400 to-gray-600',
                          )}
                        >
                          <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-2xl font-black italic text-white drop-shadow-[0_2px_2px_rgba(0,0,0,0.75)] sm:text-4xl">
                            {rank}.
                          </span>
                          {rankingByRank.has(rank) && (
                            <span
                              className={cn(
                                'absolute z-10',
                                activeSummaryKits && styles.summarySkinPosition,
                              )}
                            >
                              <MinecraftSkin
                                playerName={rankingByRank.get(rank)?.name ?? ''}
                                lazy
                              />
                            </span>
                          )}
                        </div>
                        <div className={cn('z-[1] min-w-0', activeSummaryKits ? 'flex-1 sm:w-40 sm:shrink-0 sm:flex-none' : 'flex-1')}>
                          {rankingByRank.has(rank) && (
                            <div
                              className={cn(
                                activeSummaryKits
                                  ? 'absolute left-0 top-12 z-[2] flex h-12 w-36 items-center sm:relative sm:left-auto sm:top-auto sm:z-[1] sm:h-12 sm:w-auto'
                                  : 'relative flex h-12 items-center',
                              )}
                            >
                              <span className="truncate pl-2 text-[9px] font-bold text-slate-100 sm:text-sm">
                                {rankingByRank.get(rank)?.name}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                      {activeSummaryKits && (
                        <div className="ml-auto grid h-28 w-48 shrink-0 grid-cols-4 sm:ml-0 sm:flex sm:h-full sm:w-auto">
                          {getTopTierKits(
                            activeSummaryKits,
                            rankingByRank.get(rank)?.tiers,
                          ).map(({ kit, tier }) => (
                            <div
                              key={kit.id}
                              title={`${kit.label}: ${tier}`}
                              className="flex h-14 w-full flex-col items-center justify-center gap-0.5 sm:h-full sm:w-12 sm:shrink-0 sm:gap-1"
                            >
                              <span className="flex size-8 items-center justify-center rounded-full border border-slate-600 bg-[#081327] sm:size-9">
                                <Image
                                  src={`/icons/${kit.icon}.png`}
                                  alt={kit.label}
                                  width={32}
                                  height={32}
                                  className="size-6 object-contain sm:size-7"
                                />
                              </span>
                              <span
                                className={cn(
                                  'flex h-5 min-w-9 items-center justify-center rounded-full px-1 text-[10px] font-bold leading-none sm:h-6 sm:min-w-12 sm:text-sm',
                                  getTierBadgeClass(tier),
                                )}
                              >
                                {tier}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                      {!activeSummaryKits && (
                        <div className="z-[1] flex w-24 shrink-0 items-center justify-center gap-1.5 border-l border-slate-500/50 sm:w-28">
                          {rank === 1 && (
                            <>
                              <Image
                                src="/icons/クリスタル　アイコン.png"
                                alt="Vanilla"
                                width={28}
                                height={28}
                                className="size-7 shrink-0 object-contain"
                              />
                              <span className="truncate text-base font-black leading-none text-amber-300 [text-shadow:0_0_5px_rgba(251,191,36,0.9),0_0_12px_rgba(245,158,11,0.65)] sm:text-2xl">
                                HT1
                              </span>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto lg:max-h-[60vh] lg:overflow-y-auto lg:overscroll-contain">
            <div className="grid min-w-[900px] grid-cols-5 gap-2">
              {tierColumns.map((column) => {
                const players = activeKitPlayers.filter(
                  (player) => getTierLevel(player.tier) === column.level,
                )

                return (
                  <section
                    key={column.level}
                    aria-labelledby={`tier-column-${column.level}`}
                    className="min-w-0 overflow-hidden rounded-t-2xl"
                  >
                    <h3
                      id={`tier-column-${column.level}`}
                      className={cn(
                        'flex h-16 items-center justify-center gap-2 whitespace-nowrap text-2xl font-bold sm:h-[72px] sm:gap-2 sm:text-3xl',
                        column.color === 'gold' && 'bg-amber-500/20 text-amber-400',
                        column.color === 'silver' && 'bg-slate-300/20 text-slate-300',
                        column.color === 'bronze' && 'bg-orange-700/20 text-orange-400',
                        column.color === 'slate' && 'bg-slate-800/60 text-slate-300',
                      )}
                    >
                      {column.level <= 3 && <Trophy className="size-5 shrink-0 sm:size-6" aria-hidden="true" />}
                      {column.label}
                    </h3>
                    <div className="space-y-0.5">
                      {players.map((player) => (
                        <div
                          key={`${player.name}-${player.rank}`}
                          className={cn(
                            styles.kitPlayerRow,
                            'flex min-w-0 items-center gap-1 border-l-2 border-slate-400/50 bg-[#172740]/90 px-1 sm:gap-2 sm:px-2',
                          )}
                        >
                          <MinecraftSkin playerName={player.name} lazy size="kit" />
                          <div className="flex min-w-0 flex-1 flex-col justify-center gap-1">
                            <span className="min-w-0 truncate text-[9px] font-medium text-white sm:text-[10px]">
                              {player.name}
                            </span>
                            <div className="flex min-w-0 items-center justify-between gap-1">
                              <span className="text-xs font-bold text-slate-300 sm:text-sm">
                                {player.rank}.
                              </span>
                              <span
                                className={cn(
                                  'flex h-5 min-w-8 shrink-0 items-center justify-center rounded-full px-1 text-[9px] font-bold leading-none sm:h-6 sm:min-w-10 sm:text-xs',
                                  getTierBadgeClass(player.tier),
                                )}
                              >
                                {player.tier}
                              </span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                )
              })}
            </div>
          </div>
        )}

        {(activeMode.id === 'vanilla' || showsRankingList) && (
          <p className="mt-3 text-right text-xs text-muted-foreground" aria-live="polite">
            {showsRankingList
              ? referenceRankingRefreshFailed
                ? '参考サイトのランキング取得に失敗しました。30秒後に再試行します。'
                : 'ランキングを30秒ごとに自動確認中'
              : rankingRefreshFailed
                ? 'APIの確認に失敗しました。30秒後に再試行します。'
                : 'ランキングを30秒ごとに自動確認中'}
          </p>
        )}
      </div>
    </section>
  )
}

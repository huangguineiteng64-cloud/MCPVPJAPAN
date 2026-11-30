import { SiteHeader } from '@/components/site-header'
import { TierList } from '@/components/tier-list'
import { fetchRanking, type RankingPlayer } from '@/lib/ranking-api'
import { fetchReferenceRankings, type ReferenceRankings } from '@/lib/reference-rankings'
import { knownTieredPlayers } from '@/lib/tiered-players'

async function getVanillaRanking(): Promise<{ ranking: RankingPlayer[]; isStale: boolean }> {
  try {
    const ranking = await fetchRanking()
    if (ranking.length === 0) return { ranking: knownTieredPlayers, isStale: true }

    return { ranking, isStale: false }
  } catch (error) {
    console.error('Failed to load the vanilla ranking:', error)
    return { ranking: knownTieredPlayers, isStale: true }
  }
}

async function getReferenceRankings(): Promise<{
  rankings: ReferenceRankings
  isStale: boolean
}> {
  try {
    return { rankings: await fetchReferenceRankings(), isStale: false }
  } catch (error) {
    console.error('Failed to load reference rankings:', error)
    return {
      rankings: { overall: [], java: [], bedrock: [] },
      isStale: true,
    }
  }
}

export default async function TierPage() {
  const [{ ranking: vanillaRanking, isStale }, referenceRanking] = await Promise.all([
    getVanillaRanking(),
    getReferenceRankings(),
  ])

  return (
    <>
      <SiteHeader />
      <main className="min-h-[calc(100vh-3.5rem)]">
        <div className="mx-auto max-w-7xl px-4 pt-4 md:px-6 lg:px-8">
          <TierList
            vanillaRanking={vanillaRanking}
            initialIsStale={isStale}
            initialReferenceRankings={referenceRanking.rankings}
            initialReferenceRankingsAreStale={referenceRanking.isStale}
          />
        </div>
      </main>
    </>
  )
}

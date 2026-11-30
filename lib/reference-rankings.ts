const rankingApiUrl = 'https://mcjapanpvp.vercel.app/api/rankings'

const javaKitIds = [
  'vanilla',
  'mace',
  'uhc',
  'axe',
  'pot',
  'sword',
  'npot',
  'smp',
  'spearmace',
  'creeper',
  'cart',
]
const bedrockKitIds = ['sg', 'midfight', 'skywars', 'bedfight', 'buhc']

type SourceRankingPlayer = {
  mcid: string
  rank: number
  totalPoints: number
  mcids: { java: string; be: string }
  kits: Record<string, { tier: string; points: number }>
}

export type RankedPlayer = {
  name: string
  rank: number
  points: number
  tiers: Record<string, string>
  kitPoints: Record<string, number>
}
export type ReferenceRankings = {
  overall: RankedPlayer[]
  java: RankedPlayer[]
  bedrock: RankedPlayer[]
}

const sourceKitAliases: Record<string, string> = {
  npot: 'nethop',
  spearmace: 'spear',
}

function isSourceRankingPlayer(value: unknown): value is SourceRankingPlayer {
  if (typeof value !== 'object' || value === null) return false

  const player = value as Record<string, unknown>
  if (
    typeof player.mcid !== 'string' ||
    typeof player.rank !== 'number' ||
    !Number.isInteger(player.rank) ||
    player.rank < 1 ||
    typeof player.totalPoints !== 'number' ||
    !Number.isFinite(player.totalPoints) ||
    typeof player.mcids !== 'object' ||
    player.mcids === null ||
    typeof player.kits !== 'object' ||
    player.kits === null ||
    Array.isArray(player.kits)
  ) {
    return false
  }

  const mcids = player.mcids as Record<string, unknown>
  if (typeof mcids.java !== 'string' || typeof mcids.be !== 'string') return false

  return Object.values(player.kits).every(
    (kit) =>
      typeof kit === 'object' &&
      kit !== null &&
      'points' in kit &&
      typeof kit.points === 'number' &&
      Number.isFinite(kit.points) &&
      'tier' in kit &&
      typeof kit.tier === 'string',
  )
}

function getPlayerName(player: SourceRankingPlayer, edition: 'overall' | 'java' | 'be') {
  if (edition === 'java') return player.mcids.java
  if (edition === 'be') return player.mcids.be

  const names = [...new Set([player.mcids.be, player.mcids.java].filter(Boolean))]
  return names.join(' / ') || player.mcid
}

function getPlayerTiers(player: SourceRankingPlayer, kitIds: string[]) {
  const tiers: Record<string, string> = {}

  for (const sourceKitId of kitIds) {
    const tier = player.kits[sourceKitId]?.tier
    if (tier) tiers[sourceKitAliases[sourceKitId] ?? sourceKitId] = tier
  }

  return tiers
}

function getPlayerKitPoints(player: SourceRankingPlayer, kitIds: string[]) {
  const kitPoints: Record<string, number> = {}

  for (const sourceKitId of kitIds) {
    const points = player.kits[sourceKitId]?.points
    if (points !== undefined) kitPoints[sourceKitAliases[sourceKitId] ?? sourceKitId] = points
  }

  return kitPoints
}

export function isReferenceRankings(value: unknown): value is ReferenceRankings {
  if (typeof value !== 'object' || value === null) return false

  const rankings = value as Record<string, unknown>
  return (['overall', 'java', 'bedrock'] as const).every(
    (edition) =>
      Array.isArray(rankings[edition]) &&
      rankings[edition].every(
        (player) =>
          typeof player === 'object' &&
          player !== null &&
          'name' in player &&
          typeof player.name === 'string' &&
          'rank' in player &&
          typeof player.rank === 'number' &&
          Number.isInteger(player.rank) &&
          player.rank > 0 &&
          'points' in player &&
          typeof player.points === 'number' &&
          Number.isFinite(player.points) &&
          'tiers' in player &&
          typeof player.tiers === 'object' &&
          player.tiers !== null &&
          Object.values(player.tiers).every((tier) => typeof tier === 'string') &&
          'kitPoints' in player &&
          typeof player.kitPoints === 'object' &&
          player.kitPoints !== null &&
          Object.values(player.kitPoints).every(
            (points) => typeof points === 'number' && Number.isFinite(points),
          ),
      ),
  )
}

function rankEdition(
  players: SourceRankingPlayer[],
  edition: 'java' | 'be',
  kitIds: string[],
): RankedPlayer[] {
  const collator = new Intl.Collator('en', { sensitivity: 'base' })
  const rankedPlayers = players.flatMap((player) => {
    const name = player.mcids[edition]
    if (!name) return []

    const points = kitIds.reduce((total, kitId) => total + (player.kits[kitId]?.points ?? 0), 0)
    return points > 0
      ? [
          {
            name,
            points,
            tiers: getPlayerTiers(player, kitIds),
            kitPoints: getPlayerKitPoints(player, kitIds),
          },
        ]
      : []
  })

  return rankedPlayers
    .sort((first, second) => second.points - first.points || collator.compare(first.name, second.name))
    .map((player, index) => ({ ...player, rank: index + 1 }))
}

export async function fetchReferenceRankings(): Promise<ReferenceRankings> {
  const response = await fetch(rankingApiUrl, { cache: 'no-store' })
  if (!response.ok) {
    throw new Error(`Reference ranking API returned HTTP ${response.status}`)
  }

  const data: unknown = await response.json()
  if (typeof data !== 'object' || data === null || !('total' in data) || !Array.isArray(data.total)) {
    throw new Error('Reference ranking API returned invalid data')
  }

  const players = data.total.filter(isSourceRankingPlayer)
  if (data.total.length > 0 && players.length === 0) {
    throw new Error('Reference ranking API returned no valid players')
  }

  return {
    overall: players
      .filter((player) => getPlayerName(player, 'overall').length > 0)
      .map((player) => ({
        name: getPlayerName(player, 'overall'),
        rank: player.rank,
        points: player.totalPoints,
        tiers: getPlayerTiers(player, Object.keys(player.kits)),
        kitPoints: getPlayerKitPoints(player, Object.keys(player.kits)),
      }))
      .sort((first, second) => first.rank - second.rank),
    java: rankEdition(players, 'java', javaKitIds),
    bedrock: rankEdition(players, 'be', bedrockKitIds),
  }
}

import { NextResponse } from 'next/server'
import { fetchReferenceRankings } from '@/lib/reference-rankings'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const rankings = await fetchReferenceRankings()
    return NextResponse.json(rankings, {
      headers: { 'Cache-Control': 'no-store' },
    })
  } catch (error) {
    console.error('Failed to fetch reference rankings:', error)
    return NextResponse.json(
      { error: '参考サイトのランキングを取得できませんでした' },
      { status: 502, headers: { 'Cache-Control': 'no-store' } },
    )
  }
}

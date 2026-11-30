import { createHash } from 'node:crypto'
import { NextResponse } from 'next/server'

const usernamePattern = /^[a-zA-Z0-9_]{1,16}$/
const uuidPattern = /^[a-f0-9]{32}$/i
const knownProfileUuids: Record<string, string> = {
  gmm_youtube: '7eaa988552384ae4ac020ed99ceebec3',
  _gmm: '7eaa988552384ae4ac020ed99ceebec3',
}
const fallbackSkinProviders = [
  {
    name: 'MC-Heads',
    baseUrl: 'https://mc-heads.net/skin/',
    defaultSkinSha1: '399d61a54bced37a8551be5ce7ad1cc50906c50e',
  },
  {
    name: 'Minotar',
    baseUrl: 'https://minotar.net/skin/',
    defaultSkinSha1: '9c95353352fd1150f6bf53e9827c3ef568a3d10e',
  },
]

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function getSkinUrl(profile: unknown): string | null {
  if (!isRecord(profile) || !Array.isArray(profile.properties)) return null

  let encodedTextures: string | null = null
  for (const property of profile.properties) {
    if (
      isRecord(property) &&
      property.name === 'textures' &&
      typeof property.value === 'string'
    ) {
      encodedTextures = property.value
      break
    }
  }
  if (!encodedTextures) return null

  let textures: unknown
  try {
    textures = JSON.parse(Buffer.from(encodedTextures, 'base64').toString('utf8'))
  } catch {
    return null
  }
  if (
    !isRecord(textures) ||
    !isRecord(textures.textures) ||
    !isRecord(textures.textures.SKIN) ||
    typeof textures.textures.SKIN.url !== 'string'
  ) {
    return null
  }

  const match = /^https?:\/\/textures\.minecraft\.net\/texture\/([a-f0-9]{64})$/i.exec(
    textures.textures.SKIN.url,
  )
  return match ? `https://textures.minecraft.net/texture/${match[1]}` : null
}

function isPng(bytes: Uint8Array) {
  return (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  )
}

async function getFallbackSkinUrl(username: string) {
  let hadProviderError = false

  for (const provider of fallbackSkinProviders) {
    const skinUrl = `${provider.baseUrl}${encodeURIComponent(username)}`

    try {
      const response = await fetch(skinUrl, { next: { revalidate: 86_400 } })
      if (response.status === 404) continue
      if (!response.ok) {
        console.error(`${provider.name} skin lookup returned HTTP ${response.status} for ${username}`)
        hadProviderError = true
        continue
      }

      const contentType = response.headers.get('content-type')?.toLowerCase() ?? ''
      const image = new Uint8Array(await response.arrayBuffer())
      if (!contentType.startsWith('image/png') || !isPng(image)) {
        console.error(`${provider.name} returned invalid skin data for ${username}`)
        hadProviderError = true
        continue
      }

      const imageSha1 = createHash('sha1').update(image).digest('hex')
      if (imageSha1 === provider.defaultSkinSha1) continue

      return { skinUrl, hadProviderError }
    } catch (error) {
      console.error(`${provider.name} skin lookup failed for ${username}:`, error)
      hadProviderError = true
    }
  }

  return { skinUrl: null, hadProviderError }
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ username: string }> },
) {
  const { username } = await params
  if (!usernamePattern.test(username)) {
    return NextResponse.json({ error: 'Minecraftユーザー名が不正です' }, { status: 400 })
  }

  try {
    let uuid = knownProfileUuids[username.toLowerCase()]
    let skinUrl: string | null = null
    let failureStatus: 404 | 502 = 404

    try {
      if (!uuid) {
        const response = await fetch(
          `https://api.mojang.com/users/profiles/minecraft/${encodeURIComponent(username)}`,
          { next: { revalidate: 86_400 } },
        )
        if (response.ok) {
          const profile: unknown = await response.json()
          if (
            isRecord(profile) &&
            typeof profile.id === 'string' &&
            uuidPattern.test(profile.id)
          ) {
            uuid = profile.id
          } else {
            console.error(`Mojang profile lookup returned invalid data for ${username}`)
            failureStatus = 502
          }
        } else if (response.status !== 404) {
          console.error(`Mojang profile lookup returned HTTP ${response.status} for ${username}`)
          failureStatus = 502
        }
      }

      if (uuid) {
        const textureResponse = await fetch(
          `https://sessionserver.mojang.com/session/minecraft/profile/${uuid}`,
          { next: { revalidate: 86_400 } },
        )
        if (textureResponse.ok) {
          skinUrl = getSkinUrl(await textureResponse.json())
          if (!skinUrl) {
            console.error(`Mojang skin lookup returned invalid data for ${username}`)
            failureStatus = 502
          }
        } else {
          console.error(`Mojang skin lookup returned HTTP ${textureResponse.status} for ${username}`)
          failureStatus = 502
        }
      }
    } catch (error) {
      console.error(`Mojang skin lookup failed for ${username}:`, error)
      failureStatus = 502
    }

    if (!skinUrl) {
      const fallback = await getFallbackSkinUrl(username)
      skinUrl = fallback.skinUrl
      if (fallback.hadProviderError) failureStatus = 502
    }

    if (skinUrl) {
      return NextResponse.json(
        { uuid: uuid ?? null, skinUrl },
        { headers: { 'Cache-Control': 'public, max-age=86400' } },
      )
    }

    return NextResponse.json(
      {
        error:
          failureStatus === 404
            ? 'Minecraftプロフィールが見つかりません'
            : 'Minecraftスキンを取得できませんでした',
      },
      { status: failureStatus },
    )
  } catch (error) {
    console.error(`Failed to look up the Minecraft profile for ${username}:`, error)
    return NextResponse.json({ error: 'Minecraftプロフィールに接続できませんでした' }, { status: 502 })
  }
}

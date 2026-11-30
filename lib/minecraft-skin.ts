const skinUrlCache = new Map<string, string>()

function isAllowedSkinUrl(value: string) {
  try {
    const url = new URL(value)
    if (url.protocol !== 'https:') return false
    if (
      url.hostname === 'textures.minecraft.net' &&
      /^\/texture\/[a-f0-9]{64}$/i.test(url.pathname)
    ) {
      return true
    }

    return (
      (url.hostname === 'mc-heads.net' || url.hostname === 'minotar.net') &&
      /^\/skin\/[a-zA-Z0-9_]{1,16}$/.test(url.pathname)
    )
  } catch {
    return false
  }
}

export async function resolveMinecraftSkinUrl(username: string, signal?: AbortSignal) {
  const minecraftUsername = username.split('/').pop()?.trim() ?? username
  const cacheKey = minecraftUsername.toLowerCase()
  const cachedSkinUrl = skinUrlCache.get(cacheKey)
  if (cachedSkinUrl) return cachedSkinUrl

  const response = await fetch(
    `/api/minecraft-profile/${encodeURIComponent(minecraftUsername)}`,
    { signal, cache: 'no-store' },
  )
  if (!response.ok) {
    throw new Error(`Minecraft profile lookup returned HTTP ${response.status} for ${username}`)
  }

  const profile: unknown = await response.json()
  if (
    typeof profile !== 'object' ||
    profile === null ||
    !('skinUrl' in profile) ||
    typeof profile.skinUrl !== 'string' ||
    !isAllowedSkinUrl(profile.skinUrl)
  ) {
    throw new Error(`Minecraft profile lookup returned invalid data for ${username}`)
  }

  skinUrlCache.set(cacheKey, profile.skinUrl)
  return profile.skinUrl
}

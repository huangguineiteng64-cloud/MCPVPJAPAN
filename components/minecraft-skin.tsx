'use client'

import { useEffect, useRef, useState } from 'react'
import { FunctionAnimation, SkinViewer } from 'skinview3d'
import { resolveMinecraftSkinUrl } from '@/lib/minecraft-skin'
import styles from './minecraft-skin.module.css'

const maxActiveViewers = 8
let activeViewers = 0
const waitingViewers = new Set<() => void>()

function scheduleViewer(createViewer: () => void) {
  if (activeViewers < maxActiveViewers) {
    activeViewers += 1
    createViewer()
    return () => {}
  }

  waitingViewers.add(createViewer)
  return () => waitingViewers.delete(createViewer)
}

function releaseViewerSlot() {
  activeViewers -= 1
  const [nextViewer] = waitingViewers
  if (!nextViewer) return

  waitingViewers.delete(nextViewer)
  activeViewers += 1
  nextViewer()
}

function loseWebGLContext(canvas: HTMLCanvasElement) {
  const context = canvas.getContext('webgl2') ?? canvas.getContext('webgl')
  context?.getExtension('WEBGL_lose_context')?.loseContext()
}

export function MinecraftSkin({
  playerName = '_GMM',
  profile = false,
  lazy = false,
  size = 'standard',
}: {
  playerName?: string
  profile?: boolean
  lazy?: boolean
  size?: 'standard' | 'kit'
}) {
  const containerRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const isHoveredRef = useRef(false)
  const [isVisible, setIsVisible] = useState(!lazy)
  const [loadError, setLoadError] = useState(false)

  useEffect(() => {
    if (!lazy) {
      setIsVisible(true)
      return
    }

    const container = containerRef.current
    if (!container) return

    let isIntersecting = false
    const updateVisibility = () => {
      setIsVisible(isIntersecting && !document.hidden)
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        isIntersecting = Boolean(entry?.isIntersecting)
        updateVisibility()
      },
      { rootMargin: '0px' },
    )
    observer.observe(container)
    document.addEventListener('visibilitychange', updateVisibility)
    return () => {
      observer.disconnect()
      document.removeEventListener('visibilitychange', updateVisibility)
    }
  }, [lazy])

  useEffect(() => {
    const container = containerRef.current
    const canvas = canvasRef.current
    if (!container || !canvas || !isVisible) return

    let disposed = false
    let hasViewerSlot = false
    let viewer: SkinViewer | undefined
    let resizeObserver: ResizeObserver | undefined
    const controller = new AbortController()
    setLoadError(false)

    const createViewer = () => {
      if (disposed) {
        releaseViewerSlot()
        return
      }

      hasViewerSlot = true
      try {
        viewer = new SkinViewer({
          canvas,
          width: container.clientWidth,
          height: container.clientHeight,
          pixelRatio: Math.min(Math.max(window.devicePixelRatio, 2), 3),
          fov: 38,
        })
      } catch {
        setLoadError(true)
        hasViewerSlot = false
        loseWebGLContext(canvas)
        releaseViewerSlot()
        return
      }

      viewer.autoRotate = false
      viewer.controls.enableRotate = false
      viewer.controls.enableZoom = false
      viewer.controls.enablePan = false
      viewer.zoom = profile ? 3.75 : 1.5
      viewer.controls.target.set(0, 10, 0)
      viewer.camera.position.set(0, 10, 28)
      viewer.controls.update()
      viewer.animation = new FunctionAnimation((player, progress) => {
        if (!isHoveredRef.current) {
          player.skin.head.rotation.x = 0
          player.skin.leftArm.rotation.x = 0
          player.skin.rightArm.rotation.x = 0
          player.skin.rightArm.rotation.z = 0
          return
        }

        player.skin.head.rotation.x = 0
        player.skin.leftArm.rotation.x = 0
        player.skin.rightArm.rotation.x = 0
        player.skin.rightArm.rotation.z = -2.7 + Math.sin(progress * 3) * 0.12
      })

      void resolveMinecraftSkinUrl(playerName, controller.signal)
        .then((skinUrl) => {
          if (disposed) return
          return viewer?.loadSkin(skinUrl, { model: 'auto-detect' })
        })
        .catch((error: unknown) => {
          if (!disposed && !(error instanceof DOMException && error.name === 'AbortError')) {
            console.error(`Failed to load the Minecraft skin for ${playerName}:`, error)
            setLoadError(true)
          }
        })

      resizeObserver = new ResizeObserver(([entry]) => {
        if (!entry || disposed || !viewer) return
        viewer.setSize(
          Math.max(1, Math.round(entry.contentRect.width)),
          Math.max(1, Math.round(entry.contentRect.height)),
        )
      })
      resizeObserver.observe(container)
    }

    const cancelQueuedViewer = scheduleViewer(createViewer)

    return () => {
      disposed = true
      controller.abort()
      cancelQueuedViewer()
      resizeObserver?.disconnect()
      viewer?.dispose()
      if (hasViewerSlot) {
        loseWebGLContext(canvas)
        releaseViewerSlot()
      }
    }
  }, [playerName, profile, isVisible])

  return (
    <a
      href={`https://namemc.com/profile/${encodeURIComponent(playerName)}`}
      target="_blank"
      rel="noreferrer"
      aria-label={`${playerName}のNameMCプロフィールを開く`}
      className={styles.link}
      onPointerEnter={(event) => {
        if (event.pointerType === 'mouse' || event.pointerType === 'pen') {
          isHoveredRef.current = true
        }
      }}
      onPointerLeave={() => {
        isHoveredRef.current = false
      }}
    >
      <div
        ref={containerRef}
        className={
          profile ? styles.profileScene : size === 'kit' ? styles.kitScene : styles.scene
        }
        role="img"
        aria-label={`${playerName}のMinecraftスキン。標準のMinecraft 3Dモデル`}
      >
        <canvas ref={canvasRef} className={styles.canvas} />
        {loadError && <span className={styles.error}>3Dスキンを読み込めませんでした</span>}
      </div>
    </a>
  )
}

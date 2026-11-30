import Image from 'next/image'
import Link from 'next/link'

import { SiteHeader } from '@/components/site-header'

export default function HomePage() {
  return (
    <>
      <SiteHeader />
      <main className="min-h-[calc(100vh-3.5rem)] pt-0">
        <div className="mx-auto max-w-none px-0 py-0">
          <section className="relative overflow-hidden rounded-none border-0 bg-transparent shadow-none">
            <Link href="/tier" className="group block overflow-hidden">
              <Image
                src="/icons/ranking home2.png"
                alt="ランキングサイトホーム"
                width={1600}
                height={900}
                priority
                className="mx-auto block h-auto object-contain object-center transition-transform duration-300 ease-out group-hover:scale-[1.01]"
                style={{ width: 1600, maxWidth: '100%' }}
              />
            </Link>

            <Link href="/rules" className="group mt-0 block overflow-hidden">
              <Image
                src="/icons/ranking home3.png"
                alt="ランキングサイトホーム 下部"
                width={1600}
                height={900}
                className="mx-auto block h-auto object-contain object-center transition-transform duration-300 ease-out group-hover:scale-[1.01]"
                style={{ width: 1600, maxWidth: '100%' }}
              />
            </Link>
          </section>
        </div>
      </main>
    </>
  )
}

import { useEffect, useState } from "react"
import { DEFAULT_SEED, randomSeed } from "./utils"

export { DEFAULT_SEED }

export function useResolvedSeed(seed?: number): number {
  const [clientSeed, setClientSeed] = useState<number | null>(null)

  useEffect(() => {
    if (seed != null) return
    setClientSeed(randomSeed())
  }, [seed])

  if (seed != null) return seed
  return clientSeed ?? DEFAULT_SEED
}

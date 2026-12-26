"use client"

import React, {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useReducer,
  useRef,
  useState
} from "react"
import { AnimatePresence, motion, useReducedMotion, useWillChange } from "framer-motion"
import { cn } from "@/lib/utils"

const stiffness = 380
const damping = 30
const MIN_WIDTH = 691
const MAX_HEIGHT_MOBILE_ULTRA = 400
const MAX_HEIGHT_MOBILE_MASSIVE = 700

const min = (a: number, b: number) => (a < b ? a : b)

export type SizePresets =
  | "reset"
  | "empty"
  | "default"
  | "compact"
  | "compactLong"
  | "large"
  | "long"
  | "minimalLeading"
  | "minimalTrailing"
  | "compactMedium"
  | "medium"
  | "tall"
  | "ultra"
  | "massive"

const SIZE_PRESETS = {
  RESET: "reset",
  EMPTY: "empty",
  DEFAULT: "default",
  COMPACT: "compact",
  COMPACT_LONG: "compactLong",
  LARGE: "large",
  LONG: "long",
  MINIMAL_LEADING: "minimalLeading",
  MINIMAL_TRAILING: "minimalTrailing",
  COMPACT_MEDIUM: "compactMedium",
  MEDIUM: "medium",
  TALL: "tall",
  ULTRA: "ultra",
  MASSIVE: "massive"
} as const

type Preset = {
  width: number
  height?: number
  aspectRatio: number
  borderRadius: number
}

const DynamicIslandSizePresets: Record<SizePresets, Preset> = {
  [SIZE_PRESETS.RESET]: {
    width: 150,
    aspectRatio: 1,
    borderRadius: 20
  },
  [SIZE_PRESETS.EMPTY]: {
    width: 0,
    aspectRatio: 0,
    borderRadius: 0
  },
  [SIZE_PRESETS.DEFAULT]: {
    width: 150,
    aspectRatio: 44 / 150,
    borderRadius: 46
  },
  [SIZE_PRESETS.MINIMAL_LEADING]: {
    width: 52.33,
    aspectRatio: 44 / 52.33,
    borderRadius: 22
  },
  [SIZE_PRESETS.MINIMAL_TRAILING]: {
    width: 52.33,
    aspectRatio: 44 / 52.33,
    borderRadius: 22
  },
  [SIZE_PRESETS.COMPACT]: {
    width: 235,
    aspectRatio: 44 / 235,
    borderRadius: 46
  },
  [SIZE_PRESETS.COMPACT_LONG]: {
    width: 320,
    aspectRatio: 52 / 320,
    borderRadius: 26
  },
  [SIZE_PRESETS.COMPACT_MEDIUM]: {
    width: 368,
    aspectRatio: 84 / 368,
    borderRadius: 24
  },
  [SIZE_PRESETS.LONG]: {
    width: 384,
    aspectRatio: 96 / 384,
    borderRadius: 24
  },
  [SIZE_PRESETS.MEDIUM]: {
    width: 392,
    aspectRatio: 146 / 392,
    borderRadius: 24
  },
  [SIZE_PRESETS.LARGE]: {
    width: 392,
    aspectRatio: 128 / 392,
    borderRadius: 24
  },
  [SIZE_PRESETS.TALL]: {
    width: 392,
    aspectRatio: 210 / 392,
    borderRadius: 26
  },
  [SIZE_PRESETS.ULTRA]: {
    width: 630,
    aspectRatio: 630 / 800,
    borderRadius: 32
  },
  [SIZE_PRESETS.MASSIVE]: {
    width: 891,
    height: 1900,
    aspectRatio: 891 / 891,
    borderRadius: 36
  }
}

type BlobStateType = {
  size: SizePresets
  previousSize: SizePresets | undefined
  animationQueue: Array<{ size: SizePresets; delay: number }>
  isAnimating: boolean
}

type BlobAction =
  | { type: "SET_SIZE"; newSize: SizePresets }
  | { type: "INITIALIZE"; firstState: SizePresets }
  | {
      type: "SCHEDULE_ANIMATION"
      animationSteps: Array<{ size: SizePresets; delay: number }>
    }
  | { type: "ANIMATION_END" }

type BlobContextType = {
  state: BlobStateType
  dispatch: React.Dispatch<BlobAction>
  setSize: (size: SizePresets) => void
  scheduleAnimation: (
    animationSteps: Array<{ size: SizePresets; delay: number }>
  ) => void
  presets: Record<SizePresets, Preset>
}

const BlobContext = createContext<BlobContextType | undefined>(undefined)

const blobReducer = (
  state: BlobStateType,
  action: BlobAction
): BlobStateType => {
  switch (action.type) {
    case "SET_SIZE":
      if (action.newSize === state.size) return state
      return {
        ...state,
        size: action.newSize,
        previousSize: state.size,
        isAnimating: false
      }
    case "SCHEDULE_ANIMATION":
      return {
        ...state,
        animationQueue: action.animationSteps,
        isAnimating: action.animationSteps.length > 0
      }
    case "INITIALIZE":
      return {
        ...state,
        size: action.firstState,
        previousSize: SIZE_PRESETS.EMPTY,
        isAnimating: false
      }
    case "ANIMATION_END":
      return {
        ...state,
        isAnimating: false
      }
    default:
      return state
  }
}

interface DynamicIslandProviderProps {
  children: React.ReactNode
  initialSize?: SizePresets
  initialAnimation?: Array<{ size: SizePresets; delay: number }>
}

const DynamicIslandProvider: React.FC<DynamicIslandProviderProps> = ({
  children,
  initialSize = SIZE_PRESETS.DEFAULT,
  initialAnimation = []
}) => {
  const initialState: BlobStateType = {
    size: initialSize,
    previousSize: SIZE_PRESETS.EMPTY,
    animationQueue: initialAnimation,
    isAnimating: initialAnimation.length > 0
  }

  const [state, dispatch] = useReducer(blobReducer, initialState)

  useEffect(() => {
    let cancelled = false
    const processQueue = async () => {
      for (const step of state.animationQueue) {
        await new Promise((resolve) => setTimeout(resolve, step.delay))
        if (cancelled) return
        dispatch({ type: "SET_SIZE", newSize: step.size })
      }
      if (!cancelled) dispatch({ type: "ANIMATION_END" })
    }

    if (state.animationQueue.length > 0) {
      void processQueue()
    }
    return () => {
      cancelled = true
    }
  }, [state.animationQueue])

  const setSize = useCallback((newSize: SizePresets) => {
    dispatch({ type: "SET_SIZE", newSize })
  }, [])

  const scheduleAnimation = useCallback(
    (animationSteps: Array<{ size: SizePresets; delay: number }>) => {
      dispatch({ type: "SCHEDULE_ANIMATION", animationSteps })
    },
    []
  )

  const contextValue = {
    state,
    dispatch,
    setSize,
    scheduleAnimation,
    presets: DynamicIslandSizePresets
  }

  return (
    <BlobContext.Provider value={contextValue}>{children}</BlobContext.Provider>
  )
}

const useDynamicIslandSize = () => {
  const context = useContext(BlobContext)
  if (!context) {
    throw new Error(
      "useDynamicIslandSize must be used within a DynamicIslandProvider"
    )
  }
  return context
}

const useScheduledAnimations = (
  animations: Array<{ size: SizePresets; delay: number }>
) => {
  const { scheduleAnimation } = useDynamicIslandSize()
  const animationsRef = useRef(animations)

  useEffect(() => {
    scheduleAnimation(animationsRef.current)
  }, [scheduleAnimation])
}

const DynamicIslandContainer = ({ children }: { children: ReactNode }) => {
  return (
    <div className="z-10 flex h-full w-full items-end justify-center bg-transparent">
      {children}
    </div>
  )
}

const DynamicIsland = ({
  children,
  id,
  className,
  autoHeight = false
}: {
  children: ReactNode
  id: string
  className?: string
  /** Allows content-driven height while morphing width & borderRadius with spring physics. */
  autoHeight?: boolean
}) => {
  const willChange = useWillChange()
  const [screenSize, setScreenSize] = useState("desktop")

  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth <= 640) {
        setScreenSize("mobile")
      } else if (window.innerWidth <= 1024) {
        setScreenSize("tablet")
      } else {
        setScreenSize("desktop")
      }
    }

    handleResize()
    window.addEventListener("resize", handleResize, { passive: true })
    return () => window.removeEventListener("resize", handleResize)
  }, [])

  return (
    <DynamicIslandContainer>
      <DynamicIslandContent
        id={id}
        willChange={willChange}
        screenSize={screenSize}
        className={className}
        autoHeight={autoHeight}
      >
        {children}
      </DynamicIslandContent>
    </DynamicIslandContainer>
  )
}

const calculateDimensions = (
  size: SizePresets,
  screenSize: string,
  currentSize: Preset
): { width: string; height: number } => {
  const isMassiveOnMobile = size === "massive" && screenSize === "mobile"
  const isUltraOnMobile = size === "ultra" && screenSize === "mobile"

  if (isMassiveOnMobile) {
    return { width: "350px", height: MAX_HEIGHT_MOBILE_MASSIVE }
  }

  if (isUltraOnMobile) {
    return { width: "350px", height: MAX_HEIGHT_MOBILE_ULTRA }
  }

  const width = min(currentSize.width, MIN_WIDTH)
  return { width: `${width}px`, height: Math.round(currentSize.aspectRatio * width) }
}

const DynamicIslandContent = ({
  children,
  id,
  willChange,
  screenSize,
  className,
  autoHeight = false
}: {
  children: React.ReactNode
  id: string
  willChange: ReturnType<typeof useWillChange>
  screenSize: string
  className?: string
  autoHeight?: boolean
}) => {
  const reduce = useReducedMotion()
  const { state, presets } = useDynamicIslandSize()
  const currentSize = presets[state.size]

  const dimensions = calculateDimensions(state.size, screenSize, currentSize)

  return (
    <motion.div
      id={id}
      layout={autoHeight && !reduce ? "size" : false}
      className={cn(
        "mx-auto max-w-[calc(100vw-2rem)] overflow-hidden border border-slate-300/75 bg-white/92 text-slate-900 shadow-xl backdrop-blur-xl dark:border-slate-700/75 dark:bg-slate-900/92 dark:text-slate-50",
        className
      )}
      initial={reduce ? false : { opacity: 0, scale: 0.94, y: 12 }}
      animate={{
        opacity: 1,
        scale: 1,
        y: 0,
        width: dimensions.width,
        ...(autoHeight ? {} : { height: dimensions.height }),
        borderRadius: currentSize.borderRadius
      }}
      exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.95, y: 12 }}
      transition={
        reduce
          ? { duration: 0.01 }
          : {
              type: "spring",
              stiffness,
              damping
            }
      }
      style={{ willChange, minHeight: autoHeight ? 44 : undefined }}
    >
      <AnimatePresence mode="wait" initial={false}>
        {children}
      </AnimatePresence>
    </motion.div>
  )
}

type DynamicContainerProps = {
  className?: string
  children?: React.ReactNode
}

const DynamicContainer = ({ className, children }: DynamicContainerProps) => {
  const reduce = useReducedMotion()
  const willChange = useWillChange()

  return (
    <motion.div
      initial={reduce ? false : { opacity: 0, scale: 0.95, y: 4 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: -4 }}
      transition={
        reduce
          ? { duration: 0.01 }
          : { type: "spring", stiffness, damping }
      }
      style={{ willChange }}
      className={className}
    >
      {children}
    </motion.div>
  )
}

type DynamicChildrenProps = {
  className?: string
  children?: React.ReactNode
}

const DynamicDiv = ({ className, children }: DynamicChildrenProps) => {
  const reduce = useReducedMotion()
  const willChange = useWillChange()

  return (
    <motion.div
      initial={reduce ? false : { opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.95 }}
      transition={reduce ? { duration: 0.01 } : { type: "spring", stiffness, damping }}
      style={{ willChange }}
      className={className}
    >
      {children}
    </motion.div>
  )
}

type MotionProps = {
  className?: string
  children: React.ReactNode
}

const DynamicTitle = ({ className, children }: MotionProps) => {
  const reduce = useReducedMotion()
  const willChange = useWillChange()

  return (
    <motion.h3
      className={className}
      initial={reduce ? false : { opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={reduce ? { duration: 0.01 } : { type: "spring", stiffness, damping }}
      style={{ willChange }}
    >
      {children}
    </motion.h3>
  )
}

const DynamicDescription = ({ className, children }: MotionProps) => {
  const reduce = useReducedMotion()
  const willChange = useWillChange()

  return (
    <motion.p
      className={className}
      initial={reduce ? false : { opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={reduce ? { duration: 0.01 } : { type: "spring", stiffness, damping }}
      style={{ willChange }}
    >
      {children}
    </motion.p>
  )
}

export {
  DynamicContainer,
  DynamicTitle,
  DynamicDescription,
  DynamicIsland,
  SIZE_PRESETS,
  stiffness,
  DynamicDiv,
  damping,
  DynamicIslandSizePresets,
  BlobContext,
  useDynamicIslandSize,
  useScheduledAnimations,
  DynamicIslandProvider
}

export default DynamicIsland

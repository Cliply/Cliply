import { create } from "zustand"
import type {
  UpdateInfo,
  UpdateProgress,
  UpdateSnapshot,
  UpdateSnapshotPhase
} from "@/lib/api-types"

export interface UpdateStoreState {
  phase: UpdateSnapshotPhase
  updateInfo: UpdateInfo | null
  downloadProgress: UpdateProgress | null
  showProgressPill: boolean
  dismissedKey: string | null
}

const INITIAL_STATE: UpdateStoreState = {
  phase: "idle",
  updateInfo: null,
  downloadProgress: null,
  showProgressPill: false,
  dismissedKey: null
}

export const useUpdateStore = create<UpdateStoreState>(() => ({
  ...INITIAL_STATE
}))

export function hasActionableUpdate(state: UpdateStoreState): boolean {
  return (
    Boolean(state.updateInfo) &&
    (state.phase === "manual_available" ||
      state.phase === "ready_to_download" ||
      state.phase === "ready_to_install")
  )
}

export const updateActions = {
  reset() {
    useUpdateStore.setState({ ...INITIAL_STATE })
  },

  hydrateFromSnapshot(snapshot: UpdateSnapshot | null) {
    if (!snapshot || !snapshot.info) return
    const current = useUpdateStore.getState()
    // Do not clobber live renderer state that has already progressed further
    if (
      current.phase === "installing" ||
      (current.phase === "ready_to_install" &&
        snapshot.phase !== "ready_to_install")
    ) {
      return
    }
    if (
      snapshot.phase === "manual_available" ||
      snapshot.phase === "downloading" ||
      snapshot.phase === "ready_to_install"
    ) {
      useUpdateStore.setState({
        phase: snapshot.phase,
        updateInfo: snapshot.info,
        downloadProgress: snapshot.progress,
        showProgressPill:
          snapshot.phase === "downloading" ? Boolean(snapshot.manual) : false
      })
    }
  },

  /**
   * Re-surface an active update or active background download immediately when
   * the user clicks `update` in the top-left menu, avoiding a redundant network
   * round-trip when an update is already waiting.
   */
  reveal(): boolean {
    const state = useUpdateStore.getState()
    if (hasActionableUpdate(state)) {
      useUpdateStore.setState({ dismissedKey: null })
      return true
    }
    if (state.phase === "downloading" && state.updateInfo) {
      useUpdateStore.setState({
        dismissedKey: null,
        showProgressPill: true
      })
      return true
    }
    return false
  }
}

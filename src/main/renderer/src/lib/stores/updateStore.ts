import { create } from "zustand"
import type {
  UpdateDelivery,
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
  installRequested: boolean
  dismissedKey: string | null
}

const INITIAL_STATE: UpdateStoreState = {
  phase: "idle",
  updateInfo: null,
  downloadProgress: null,
  showProgressPill: false,
  installRequested: false,
  dismissedKey: null
}

export const useUpdateStore = create<UpdateStoreState>(() => ({
  ...INITIAL_STATE
}))

export function resolveUpdateDeliveryMode(
  info: UpdateInfo | null
): UpdateDelivery {
  if (info?.delivery) return info.delivery
  if (info?.requiresManualDownload) {
    return info.platform === "linux-deb" ? "manual_deb" : "manual_mac"
  }
  return "auto"
}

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
          snapshot.phase === "downloading" ? Boolean(snapshot.manual) : false,
        installRequested: false
      })
    }
  },

  /**
   * Handle an explicit click on `update` in the top-left menu without ever
   * presenting a "restart or later?" choice dialog:
   * - If a self-updating release is already staged (`ready_to_install`),
   *   immediately request silent installation + relaunch.
   * - If a background download is currently in flight, show live progress and
   *   arm automatic installation as soon as the download completes.
   * - If a manual package (`.dmg` / `.deb`) is available, re-surface its
   *   1-click download card.
   */
  reveal(): boolean {
    const state = useUpdateStore.getState()
    if (state.phase === "installing") {
      return true
    }
    if (state.phase === "ready_to_install" && state.updateInfo) {
      useUpdateStore.setState({
        dismissedKey: null,
        installRequested: true
      })
      return true
    }
    if (state.phase === "downloading" && state.updateInfo) {
      useUpdateStore.setState({
        dismissedKey: null,
        showProgressPill: true,
        installRequested: true
      })
      return true
    }
    if (hasActionableUpdate(state)) {
      useUpdateStore.setState({ dismissedKey: null })
      return true
    }
    return false
  }
}

import type { NetworkInterfaceKind } from '@shared/types'
import { themeNetworkColours } from '@shared/themes'
import { useMemo } from 'react'
import { useAppStore } from '../store/useAppStore'
import { usePrefersDark } from './usePrefersDark'
import { assignNetworkColors, resolveNetworkVisual, type NetworkVisual } from '../theme'

export type ResolveNetworkVisual = (
  id: string,
  kind: NetworkInterfaceKind,
  osName: string
) => NetworkVisual

/** Every known network and its kind, as JSON: a string, so a progress update that brings no
 * new network leaves it equal and doesn't re-render whoever asks. */
function knownNetworks(store: ReturnType<typeof useAppStore.getState>): string {
  const networks = new Map<string, NetworkInterfaceKind>()
  for (const iface of store.interfaces) networks.set(iface.id, iface.kind)
  for (const download of Object.values(store.downloads)) {
    for (const network of download.networks) {
      if (!networks.has(network.id)) networks.set(network.id, network.kind)
    }
  }
  for (const download of store.history) {
    for (const network of download.networks) {
      if (!networks.has(network.id)) networks.set(network.id, network.kind)
    }
  }
  return JSON.stringify([...networks])
}

/** Colors are assigned across every known network at once (detected interfaces plus any a
 * download, running or finished, used), so each screen agrees on which network is which color.
 * The function returned stays the same until a network or a preference changes, so it can be
 * handed to memoized rows. */
export function useNetworkVisuals(): ResolveNetworkVisual {
  const known = useAppStore(knownNetworks)
  const preferences = useAppStore((store) => store.networkPreferences)
  // The theme's network colours in the current mode, which an extra network's colour must not
  // look like (assignNetworkColors).
  const theme = useAppStore((store) => store.appearanceTheme)
  const dark = usePrefersDark()

  return useMemo(() => {
    const networks = new Map<string, NetworkInterfaceKind>(JSON.parse(known))
    const colors = assignNetworkColors(networks, preferences, {
      dark,
      colours: themeNetworkColours(theme, dark)
    })
    return (id, kind, osName) =>
      resolveNetworkVisual(kind, osName, preferences[id], colors.get(id) ?? 'teal')
  }, [known, preferences, theme, dark])
}

/** Every known network's kind and system name, as JSON (see knownNetworks). */
function namedNetworks(store: ReturnType<typeof useAppStore.getState>): string {
  const networks = new Map<string, [NetworkInterfaceKind, string]>()
  for (const iface of store.interfaces) networks.set(iface.id, [iface.kind, iface.displayName])
  for (const download of Object.values(store.downloads)) {
    for (const network of download.networks) {
      if (!networks.has(network.id)) networks.set(network.id, [network.kind, network.label])
    }
  }
  return JSON.stringify([...networks])
}

/** A network's name as every screen shows it, from its id alone: one that has gone since is named
 * as a download that used it saw it, and one nobody knows by its id. */
export function useNetworkName(): (id: string) => string {
  const networkVisual = useNetworkVisuals()
  const named = useAppStore(namedNetworks)
  return useMemo(() => {
    const networks = new Map<string, [NetworkInterfaceKind, string]>(JSON.parse(named))
    return (id) => {
      const [kind, osName] = networks.get(id) ?? ['other', id]
      return networkVisual(id, kind, osName).name
    }
  }, [named, networkVisual])
}

import { defineStore } from 'pinia'
import { ref } from 'vue'
import { mshdApi } from '../api/mshd'
import type { DictionaryEntry, DictionaryKind } from '../types/mshd'

const ALL_KINDS: DictionaryKind[] = [
  'region',
  'source',
  'carrier',
  'class',
  'subtype',
  'indicator',
]

export const useDictionaryStore = defineStore('dictionaries', () => {
  const map = ref<Record<DictionaryKind, DictionaryEntry[]>>({
    region: [],
    source: [],
    carrier: [],
    class: [],
    subtype: [],
    indicator: [],
  })
  const loaded = ref(false)
  const loading = ref(false)

  async function loadKind(kind: DictionaryKind): Promise<DictionaryEntry[]> {
    const entries = await mshdApi.listDictionary(kind)
    map.value[kind] = entries
    return entries
  }

  async function ensureLoaded(force = false) {
    if (loaded.value && !force) return
    loading.value = true
    try {
      await Promise.all(ALL_KINDS.map((kind) => loadKind(kind)))
      loaded.value = true
    } finally {
      loading.value = false
    }
  }

  function reset() {
    loaded.value = false
    for (const kind of ALL_KINDS) {
      map.value[kind] = []
    }
  }

  function resolveRegion(code12: string): string {
    const clean = (code12 || '').trim()
    if (!clean) return '—'
    const candidates = [12, 9, 6, 4, 2]
      .filter((len) => clean.length >= len)
      .map((len) => clean.slice(0, len))
    for (const prefix of candidates) {
      const hit = map.value.region.find((r) => r.enabled && r.code === prefix)
      if (hit) return hit.name
    }
    return clean
  }

  function findEntry(kind: DictionaryKind, code: string): DictionaryEntry | undefined {
    return map.value[kind].find((item) => item.code === code)
  }

  function resolveLabel(kind: DictionaryKind, code: string): string {
    if (kind === 'region') return resolveRegion(code)
    return findEntry(kind, code)?.name ?? ''
  }

  return {
    map,
    loaded,
    loading,
    loadKind,
    ensureLoaded,
    reset,
    resolveRegion,
    findEntry,
    resolveLabel,
  }
})

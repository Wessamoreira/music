import { searchKey, searchWords } from './search'

export const musicStyles = ['Sertanejo', 'Modão', 'Funk'] as const
export type MusicStyle = typeof musicStyles[number]

export function isMusicStyle(value: unknown): value is MusicStyle {
  return musicStyles.some(style => style === value)
}

export function stylesFromTags(tags: readonly string[]) {
  const names = tags.flatMap(tag => searchKey(tag).split(/[;,/]/).map(part => part.trim()))
  const modao = names.some(name => /\b(modao|moda de viola|sertanejo raiz|musica caipira|pagode de viola)\b/.test(name))
  return musicStyles.filter(style => {
    if (style === 'Modão') return modao
    if (style === 'Sertanejo') return modao || names.some(name => /\bsertanejo\b/.test(name))
    return names.some(name => /^(funk($| (brasileiro|carioca|paulista|ostentacao|consciente|mtg)\b)|baile funk\b|mandelao\b)/.test(name))
  })
}

export function artistKey(name: string) {
  return searchWords(name).join(' ')
}

export function artistUrl(name: string) {
  return '/biblioteca?' + new URLSearchParams({ artista: name })
}

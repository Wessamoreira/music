export function searchKey(value: string) {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('pt-BR').trim()
}

const connectors = new Set(['a', 'as', 'o', 'os', 'e', 'de', 'da', 'do', 'das', 'dos', 'and'])

export function searchWords(value: string) {
  const words = searchKey(value).match(/[\p{L}\p{N}]+/gu) ?? []
  const meaningful = words.filter(word => !connectors.has(word))
  return meaningful.length ? meaningful : words
}

function editDistance(first: string, second: string) {
  let previous = Array.from({ length: second.length + 1 }, (_, index) => index)
  let beforePrevious = previous
  for (let row = 1; row <= first.length; row++) {
    const current = [row]
    for (let column = 1; column <= second.length; column++) {
      const substitution = first[row - 1] === second[column - 1] ? 0 : 1
      current[column] = Math.min(previous[column] + 1, current[column - 1] + 1, previous[column - 1] + substitution)
      if (row > 1 && column > 1 && first[row - 1] === second[column - 2] && first[row - 2] === second[column - 1]) {
        current[column] = Math.min(current[column], beforePrevious[column - 2] + 1)
      }
    }
    beforePrevious = previous
    previous = current
  }
  return previous[second.length]
}

export function matchScore(query: string[], words: string[], allowTypos = false) {
  if (!query.length || !words.length) return 0
  if (query.length === words.length && query.every((word, index) => word === words[index])) return 4
  let total = 0
  for (const word of query) {
    let best = 0
    for (const candidate of words) {
      if (candidate === word) {
        best = 3
        break
      }
      if (candidate.startsWith(word)) best = Math.max(best, 2)
      else if (candidate.includes(word)) best = Math.max(best, 1.5)
      else if (allowTypos && word.length >= 4 && candidate.length >= 4) {
        const limit = Math.min(word.length, candidate.length) >= 7 ? 2 : 1
        if (Math.abs(word.length - candidate.length) > limit) continue
        const edits = editDistance(word, candidate)
        if (edits <= limit) best = Math.max(best, edits === 1 ? 1 : 0.75)
      }
    }
    if (!best) return 0
    total += best
  }
  return total / query.length
}

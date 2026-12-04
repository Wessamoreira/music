export const commonsLicenses = {
  'CC0 1.0': 'https://creativecommons.org/publicdomain/zero/1.0/',
  'CC BY 2.0': 'https://creativecommons.org/licenses/by/2.0/',
  'CC BY 2.5': 'https://creativecommons.org/licenses/by/2.5/',
  'CC BY 3.0': 'https://creativecommons.org/licenses/by/3.0/',
  'CC BY 4.0': 'https://creativecommons.org/licenses/by/4.0/',
  'CC BY-SA 2.0': 'https://creativecommons.org/licenses/by-sa/2.0/',
  'CC BY-SA 2.5': 'https://creativecommons.org/licenses/by-sa/2.5/',
  'CC BY-SA 3.0': 'https://creativecommons.org/licenses/by-sa/3.0/',
  'CC BY-SA 4.0': 'https://creativecommons.org/licenses/by-sa/4.0/',
} as const

export type CommonsLicense = keyof typeof commonsLicenses

export interface CommonsCredit {
  pageId: number
  title: string
  author: string
  license: CommonsLicense
}

export function commonsSource(pageId: number) {
  return `https://commons.wikimedia.org/?curid=${pageId}`
}

export function readCommonsCredit(value: unknown): CommonsCredit | undefined {
  if (!value || typeof value !== 'object') return
  const fields = value as Record<string, unknown>
  const { pageId, title, author, license } = fields
  if (typeof pageId !== 'number' || !Number.isSafeInteger(pageId) || pageId < 1 ||
      typeof title !== 'string' || !title.trim() || title.length > 250 ||
      typeof author !== 'string' || !author.trim() || author.length > 250 ||
      typeof license !== 'string' || !Object.hasOwn(commonsLicenses, license) ||
      /[\u0000-\u001f\u007f]/.test(title + author)) return
  return { pageId, title, author, license: license as CommonsLicense }
}

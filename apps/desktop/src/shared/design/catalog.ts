/** Names and short descriptions shown by the Windows app and the web app. */
export type SkinId = 'refined' | 'stationery'
export type CompanionId = 'rabbit' | 'kurocat' | 'cloud'
export type KeyboardId = 'lavender' | 'matcha' | 'midnight'
export const skins: { id: SkinId; name: string; about: string }[] = [
  { id: 'refined', name: 'Soft Minimal', about: 'Quiet lavender with clear, light cards' },
  { id: 'stationery', name: 'Paper & Lavender', about: 'Blue stationery with lace and pressed paper' }
]
export const companions: { id: CompanionId; name: string; about: string }[] = [
  { id: 'rabbit', name: 'Moon Bunny', about: 'A soft bunny with a moon clip under one folded ear.' },
  { id: 'kurocat', name: 'Star Cat', about: 'A quiet grey cat with white paws and a star on its collar.' },
  { id: 'cloud', name: 'Mochi Cloud', about: 'A soft little cloud with a star tucked in one side.' }
]
export const keyboards: { id: KeyboardId; name: string; about: string }[] = [
  { id: 'lavender', name: 'Lavender Cream', about: 'Lavender case, cream keycaps' },
  { id: 'matcha', name: 'Matcha Milk', about: 'Sage case, warm ivory keycaps' },
  { id: 'midnight', name: 'Midnight Blue', about: 'Slate case, periwinkle accents' }
]
export const companionName = (id: string): string => companions.find(c => c.id === id)?.name ?? 'LUMI'

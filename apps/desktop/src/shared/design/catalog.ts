/** Names and short descriptions shown by the Windows app and the web app. */
export type SkinId = 'refined' | 'stationery'
export type CompanionId = 'rabbit' | 'kurocat' | 'cloud'
export const skins: { id: SkinId; name: string; about: string }[] = [
  { id: 'refined', name: 'Soft Minimal', about: 'Quiet lavender with clear, light cards' },
  { id: 'stationery', name: 'Paper & Lavender', about: 'Blue stationery with lace and pressed paper' }
]
export const companions: { id: CompanionId; name: string; about: string }[] = [
  { id: 'rabbit', name: 'Bunny Bot', about: 'A pearl-shelled robot who likes tidy lists.' },
  { id: 'kurocat', name: 'Star Cat', about: 'A quiet charcoal cat who keeps you company at night.' },
  { id: 'cloud', name: 'Mochi Cloud', about: 'A soft little cloud with a star tucked in one side.' }
]
export const companionName = (id: string): string => companions.find(c => c.id === id)?.name ?? 'LUMI'

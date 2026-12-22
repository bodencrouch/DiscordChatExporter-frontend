import { unicodeEmojiGroups } from './unicodeEmojiGroups'

export const emojiSkinTones = [
    {code: '', label: 'Default yellow'},
    {code: '1f3fb', label: 'Light'},
    {code: '1f3fc', label: 'Medium-light'},
    {code: '1f3fd', label: 'Medium'},
    {code: '1f3fe', label: 'Medium-dark'},
    {code: '1f3ff', label: 'Dark'},
] as const

export type EmojiSkinTone = typeof emojiSkinTones[number]['code']

type SkinToneFamily = {
    base: string
    name: string
    variants: string[]
    preferred: Map<string, string>
}

const modifiers = new Set<string>(emojiSkinTones.slice(1).map(({code}) => code))
const entries = Object.values(unicodeEmojiGroups).flat()
const filenames = new Map(entries.map(([file, , name]) => [file, name]))
const neutralNames = new Map(entries.filter(([file]) => !file.split('-').some(code => modifiers.has(code)))
    .map(([file, , name]) => [name, file]))
// The generic neutral couple emoji use single code points.
const neutralCouples = new Map([
    ['kiss: person, person', '1f48f'],
    ['couple with heart: person, person', '1f491'],
])

export const skinToneFamilies = new Map<string, SkinToneFamily>()
for (const [file, alias, name] of entries) {
    const sequence = file.split('-')
    const tones = sequence.filter(code => modifiers.has(code))
    if (!tones.length || sequence.length === 1) continue
    const stripped = sequence.filter(code => !modifiers.has(code)).join('-')
    const neutralName = name.split(/[:,] (?:medium-)?(?:light|dark|medium) skin tone/)[0]
    const neutral = filenames.has(stripped) ? stripped : neutralNames.get(neutralName) ?? neutralCouples.get(neutralName)
    if (!neutral) continue
    const base = `default:${neutral}`
    const key = `default:${file}`
    let family = skinToneFamilies.get(base)
    if (!family) {
        family = {base, name: filenames.get(neutral) ?? neutralName, variants: [], preferred: new Map()}
        skinToneFamilies.set(base, family)
    }
    family.variants.push(alias)
    skinToneFamilies.set(key, family)
    if (tones.every(tone => tone === tones[0]) && !family.preferred.has(tones[0])) {
        family.preferred.set(tones[0], key)
    }
}

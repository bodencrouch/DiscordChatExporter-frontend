import { isAnimatedImage } from './attachment'
import type { Emoji } from './interfaces'
import { localImageStillFrame } from './imageStillFrame'

export function emojiHasMotion(emoji?: Emoji) {
    return !!(emoji?.isAnimated || (emoji?.image && isAnimatedImage(emoji.image)))
}

export function emojiStillFrame(source: string) {
    return localImageStillFrame(source, true)
}

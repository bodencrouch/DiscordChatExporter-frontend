export function getAudioplayerState() {
    const savedVolume = Number.parseFloat(localStorage.getItem('audiovolume') ?? '')
    let volume = $state(Number.isFinite(savedVolume) ? Math.min(1, Math.max(0, savedVolume)) : 1)

    return {
        get volume() {
            return volume
        },
        setVolume(value: number) {
            volume = value
            localStorage.setItem('audiovolume', String(value))
        }
    }
}

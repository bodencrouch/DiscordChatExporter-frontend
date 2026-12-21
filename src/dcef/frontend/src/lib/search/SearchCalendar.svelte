<script lang="ts">
    import { tick, untrack } from 'svelte'
    import { startingDayOfTheWeek } from '../../js/stores/settingsStore.svelte'
    import { localDay } from '../../js/time'
    import Icon from '../icons/Icon.svelte'

    let { value, chooseDate, exit }: {
        value: string
        chooseDate: (date: string) => void
        exit: () => void
    } = $props()

    const now = new Date()
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
    const todayKey = localDay(today)
    const monthFormat = new Intl.DateTimeFormat(undefined, {month: 'long', year: 'numeric'})
    const dayFormat = new Intl.DateTimeFormat(undefined, {dateStyle: 'full'})
    const weekdayFormat = new Intl.DateTimeFormat(undefined, {weekday: 'short'})
    let activeDay = $state(untrack(() => initialDay(value)))
    let calendar = $state<HTMLDivElement>()
    const weekStart = $derived($startingDayOfTheWeek === 1 ? 1 : 0)
    const month = $derived(new Date(activeDay.getFullYear(), activeDay.getMonth(), 1))
    const days = $derived.by(() => {
        const first = month.getDate() - ((month.getDay() - weekStart + 7) % 7)
        return Array.from({length: 42}, (_, index) => new Date(month.getFullYear(), month.getMonth(), first + index))
    })
    const weekdays = $derived(Array.from({length: 7}, (_, index) =>
        weekdayFormat.format(new Date(2024, 0, 7 + weekStart + index))))
    const currentMonth = $derived(month.getFullYear() === today.getFullYear() && month.getMonth() === today.getMonth())

    function initialDay(input: string) {
        const match = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(input)
        if (!match) return today
        const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3] ?? 1))
        if (localDay(date) !== (match[3] ? input : input + '-01')) return today
        return date > today ? today : date
    }

    async function focusDay() {
        await tick()
        calendar?.querySelector<HTMLButtonElement>('button[data-calendar-day][tabindex="0"]')?.focus()
    }

    export function focusDate() { void focusDay() }

    function moveMonth(step: number, moveFocus = false) {
        const year = activeDay.getFullYear()
        const month = activeDay.getMonth() + step
        const maxDay = new Date(year, month + 1, 0).getDate()
        const date = new Date(year, month, Math.min(activeDay.getDate(), maxDay))
        activeDay = date > today ? today : date
        if (moveFocus || (step > 0 && activeDay.getFullYear() === today.getFullYear() && activeDay.getMonth() === today.getMonth())) {
            void focusDay()
        }
    }

    function handleKeys(event: KeyboardEvent) {
        if (event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return
        if (event.key === 'Escape') {
            event.preventDefault()
            event.stopPropagation()
            exit()
            return
        }
        if (!(event.target instanceof HTMLElement) || !event.target.matches('[data-calendar-day]')) return
        if (event.key === 'PageUp' || event.key === 'PageDown') {
            event.preventDefault()
            moveMonth((event.key === 'PageUp' ? -1 : 1) * (event.shiftKey ? 12 : 1), true)
            return
        }

        const weekday = (activeDay.getDay() - weekStart + 7) % 7
        const offsets: Record<string, number> = {ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7, Home: -weekday, End: 6 - weekday}
        if (!Object.hasOwn(offsets, event.key)) return
        event.preventDefault()
        const date = new Date(activeDay)
        date.setDate(date.getDate() + offsets[event.key])
        activeDay = date > today ? today : date
        void focusDay()
    }
</script>

<div class="calendar" role="group" aria-label="Search calendar" data-search-calendar bind:this={calendar}>
    <div class="calendar-header">
        <button type="button" class="arrow left" aria-label="Previous month" onkeydown={handleKeys} onclick={() => moveMonth(-1)}>
            <Icon name="other/dropdown" width={13} />
        </button>
        <span class="header-month" aria-live="polite">{monthFormat.format(month)}</span>
        <button type="button" class="arrow right" aria-label="Next month" disabled={currentMonth} onkeydown={handleKeys} onclick={() => moveMonth(1)}>
            <Icon name="other/dropdown" width={13} />
        </button>
    </div>
    <div class="calendar-grid">
        {#each weekdays as day, index (index)}
            <span class="weekday" aria-hidden="true">{day}</span>
        {/each}
        {#each days as day (localDay(day))}
            {@const key = localDay(day)}
            <button type="button" class="calendar-day" class:thismonth={day.getMonth() === month.getMonth()}
                data-calendar-day={key} aria-label={dayFormat.format(day)} aria-current={key === todayKey ? 'date' : undefined}
                tabindex={day.getTime() === activeDay.getTime() ? 0 : -1} disabled={day > today}
                onkeydown={handleKeys} onclick={() => chooseDate(key)}>{day.getDate()}</button>
        {/each}
    </div>
    <button type="button" class="hint" onkeydown={handleKeys} onclick={() => chooseDate(String(today.getFullYear() - 1))}>
        {today.getFullYear() - 1}
    </button>
</div>

<style>
    .calendar { padding: 12px; background: var(--surface-raised); border: 1px solid var(--edge); border-radius: 6px; }
    .calendar-header { display: flex; align-items: center; justify-content: space-between; gap: 6px; margin-bottom: 8px; }
    .header-month { color: var(--text); font-size: 13px; font-weight: 600; }
    .arrow { display: grid; place-items: center; width: 30px; height: 30px; border: 1px solid var(--edge); border-radius: 4px; }
    .arrow.left { transform: rotate(90deg); }
    .arrow.right { transform: rotate(-90deg); }
    .calendar-grid { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); }
    .weekday { padding: 5px 0; color: var(--muted); font-size: 12px; text-align: center; }
    .calendar-day { height: 34px; border: 1px solid var(--edge); color: var(--muted); font-size: 13px; }
    .calendar-day.thismonth { color: var(--text); }
    .calendar-day[aria-current="date"] { box-shadow: inset 0 -2px var(--link); }
    .hint { margin-top: 8px; padding: 4px 7px; border-radius: 4px; color: var(--link); font-size: 13px; }
    button:not(:disabled):hover { background: var(--hover); }
    button:not(:disabled) { cursor: pointer; }
    button:disabled { opacity: 0.4; }
    button:focus-visible { outline-offset: -2px; }
</style>

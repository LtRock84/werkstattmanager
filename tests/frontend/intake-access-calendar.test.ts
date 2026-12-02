import { beforeEach, afterEach, describe, it, expect, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import type { Appointment, CapacityDay, ServiceDefinition } from '../../src/types'
const api = vi.hoisted(() => ({ get: vi.fn(), all: vi.fn(), put: vi.fn(), command: vi.fn(), post: vi.fn() }))
vi.mock('../../src/api', () => ({ ...api, message: (e: Error) => e.message }))
vi.mock('@nextcloud/l10n', () => ({ translate: (_: string, text: string, values: Record<string, unknown> = {}) => text.replace(/\{(\w+)\}/g, (_, key) => String(values[key] ?? `{${key}}`)) }))
vi.mock('@nextcloud/vue/components/NcButton', () => ({ default: { props: { disabled: Boolean }, template: '<button type="button" :disabled="disabled"><slot /></button>' } }))
vi.mock('../../src/components/Modal.vue', () => ({ default: { template: '<div><slot name="navigation" /><slot /></div>' } }))
import AppointmentCalendar from '../../src/components/AppointmentCalendar.vue'
import AppointmentEditor from '../../src/components/AppointmentEditor.vue'
import BookCalendar from '../../src/components/BookCalendar.vue'
import AppointmentBook from '../../src/components/AppointmentBook.vue'
import AccessSettings from '../../src/components/AccessSettings.vue'
import ServicePicker from '../../src/components/ServicePicker.vue'
const day = (date: string, extra: Partial<CapacityDay> = {}): CapacityDay => ({ date, used: 120, minutes: 480, free: 360, percent: 25, vehicle_count: 2, max_vehicles: 5, closed: false, overbooked: false, override: null, ...extra })
const a = { id: 'a1', version: 1, created_at: 0, updated_at: 0, work_start: null, title: 'Inspektion', arrival: '2026-10-06T06:00:00Z', pickup: '2026-10-06T14:00:00Z', allocations: [{ date: '2026-10-06', minutes: 120 }], minutes: 120, service_lines: [], vehicle_id: 'v1', status: 'confirmed', stage: 'planned', order_id: null, note: '', customer_email: '', reminder: false, override_reason: '' } as Appointment
const data = () => ({ items: [a], days: [day('2026-10-05'), day('2026-10-06'), day('2026-10-07', { free: 0, percent: 100 }), day('2026-10-10', { closed: true })], settings: { settings: { weekdays: {} } } })
beforeEach(() => { vi.resetAllMocks(); api.get.mockImplementation(async (url: string) => url.includes('/appointments?') ? data() : { items: [] }); api.all.mockResolvedValue([]); api.command.mockResolvedValue(a) })
afterEach(() => { vi.useRealTimers() })
describe('workshop calendar overview', () => {
  it('keeps capacity limits even when existing appointments are filtered', async () => {
    const days = [day('2026-10-06'), day('2026-10-07', { closed: true }), day('2026-10-08', { free: 0 }), day('2026-10-09', { max_vehicles: 2 })]
    const w = mount(BookCalendar, { props: { mode: 'week', days, appointments: [a], orders: [], visibleRecords: new Set<Appointment>() } })
    const cells = (hour: string) => w.findAll('tbody tr').find(r => r.get('th').text() === hour)!.findAll('td')
    expect(w.findAll('.wm-event')).toHaveLength(0)
    expect(cells('08:00')[0].find('button').exists()).toBe(true)
    expect(cells('09:00')[0].find('button').exists()).toBe(true)
    expect(cells('10:00').slice(1).every(td => !td.find('button').exists())).toBe(true)
    await cells('10:00')[0].get('button').trigger('click')
    await w.findAll('button').find(b => b.text() === 'Termin vorbereiten')!.trigger('click')
    expect(w.emitted('slot')).toEqual([['2026-10-06', '10:00']])
    await w.setProps({ mode: 'month' })
    expect(w.findAll('.wm-month-slot')).toHaveLength(1)
    await w.get('.wm-month-slot').trigger('click')
    await w.findAll('button').find(b => b.text() === 'Termin vorbereiten')!.trigger('click')
    expect(w.emitted('slot')?.[1]).toEqual(['2026-10-06', '08:00'])
    w.unmount()
  })
  it('prepares an appointment only after confirmation and preserves the exact selected arrival', async () => {
    const w = mount(AppointmentBook)
    await flushPromises()
    const slot = w.findComponent(BookCalendar)
    await slot.get('.wm-week-slot').trigger('click'); await flushPromises()
    expect(w.findComponent(AppointmentEditor).exists()).toBe(false)
    await w.findAll('button').find(b => b.text() === 'Abbrechen')!.trigger('click')
    await slot.get('.wm-week-slot').trigger('click')
    await slot.get('.wm-form select').setValue('12:45')
    await w.findAll('button').find(b => b.text() === 'Termin vorbereiten')!.trigger('click'); await flushPromises()
    expect(w.findComponent(AppointmentEditor).get('input[type="datetime-local"]').element).toHaveProperty('value', '2026-10-05T12:45')
    expect(api.command).not.toHaveBeenCalled(); w.unmount()
  })
  it('offers the same arrival for multiple vehicles and displays their separate entries', async () => {
    const record = { ...a, arrival: '2026-10-06T06:15:00Z', minutes: 30, allocations: [] }
    const second = { ...record, id: 'a2', vehicle_id: 'v2', title: 'Reifenwechsel' }
    const w = mount(BookCalendar, { props: { mode: 'day', picking: true, days: [day('2026-10-06')], appointments: [record, second], orders: [] } })
    const row = w.findAll('tr').find(r => r.find('th').text() === '08:00')!
    expect(row.findAll('.wm-event')).toHaveLength(2)
    expect(row.findAll('.wm-event').map(e => e.text())).toEqual(['08:15 · Inspektion', '08:15 · Reifenwechsel'])
    await row.get('.wm-slot').trigger('click')
    expect(w.findAll('option').map(o => o.text()).filter(t => t.startsWith('08:'))).toEqual(['08:00', '08:15', '08:30', '08:45'])
    await w.get('select').setValue('08:15')
    await w.findAll('button').find(b => b.text() === 'Zeit übernehmen')!.trigger('click')
    expect(w.emitted('slot')).toEqual([['2026-10-06', '08:15']])
    await w.setProps({ appointments: [{ ...record, arrival: '2026-10-06T06:00:00Z', minutes: 15 }] })
    await row.get('.wm-slot').trigger('click')
    expect((w.get('select').element as HTMLSelectElement).value).toBe('08:00')
    w.unmount()
  })
  it('groups exact parallel arrivals and widens only the affected weekday', async () => {
    const appointments = ['06:00', '06:00', '06:15', '06:15', '06:15', '06:15'].map((time, i) => ({
      ...a, id: String(i), arrival: '2026-10-06T' + time + ':00Z', allocations: [],
    }))
    const w = mount(BookCalendar, { props: { mode: 'week', days: [day('2026-10-05'), day('2026-10-06')], appointments, orders: [] } })
    const parallel = w.findAll('.wm-hour-parallel')
    expect(parallel.map(group => group.findAll('.wm-event').length)).toEqual([2, 4])
    expect(w.findAll('col').slice(1).map(col => col.element.style.width)).toEqual(['124px', '372px'])
    await w.setProps({ mode: 'month' })
    expect(w.get('.wm-month-parallel').findAll('.wm-event')).toHaveLength(2)
    w.unmount()
  })
  it('aligns a Sunday month start and opens overflow entries in the daily view', async () => {
    const date = '2026-11-01'
    const appointments = ['08:10', '08:00', '07:45'].map((time, i) => ({ ...a, id: String(i), title: 'Arbeit ' + i, arrival: date + 'T' + time + ':00Z', allocations: [] }))
    const w = mount(BookCalendar, { props: { mode: 'month', days: [day(date)], appointments, orders: [] } })
    expect(w.findAll('.wm-outside-month')).toHaveLength(6)
    expect(w.findAll('.wm-event').map(e => e.text())).toEqual(['08:45 · Arbeit 2', '09:00 · Arbeit 1'])
    await w.get('.wm-more-events').trigger('click')
    expect(w.emitted('day')).toEqual([[date]])
    await w.setProps({ mode: 'week' })
    expect(w.findAll('tbody tr').filter(r => r.find('th').text() === '09:00')[0].findAll('.wm-event')).toHaveLength(2)
    await w.get('.wm-event').trigger('click')
    expect(w.emitted('appointment')).toBeUndefined()
    await w.findAll('button').find(b => b.text().includes('Bearbeiten'))!.trigger('click')
    expect(w.emitted('appointment')?.[0][0]).toEqual(appointments[2])
    w.unmount()
  })
})
describe('calendar inside appointment intake', () => {
  it('shows weekdays, arrival, collection, capacities and explicit selection', async () => {
    const w = mount(AppointmentCalendar, { props: { day: '2026-10-06', minutes: 60 } }); await flushPromises()
    expect(api.get).toHaveBeenCalledWith('/api/v1/appointments?from=2026-10-05&to=2026-10-11')
    expect(w.text()).toContain('Dienstag, 06.10.2026'); expect(w.text()).toContain('6 von 8 Stunden frei'); expect(w.text()).toContain('25 %'); expect(w.text()).toContain('Inspektion'); expect(w.text()).toContain('08:00'); expect(w.text()).toContain('16:00'); expect(w.emitted('choose')).toBeUndefined()
    await w.findAll('.wm-week-date')[0].trigger('click'); expect(w.emitted('choose')?.[0]).toEqual(['2026-10-05'])
    expect(w.findAll('.wm-week-date')[3].attributes('disabled')).toBeDefined(); w.unmount()
  })
  it('changes day and month ranges without reserving or changing the arrival', async () => {
    const w = mount(AppointmentCalendar, { props: { day: '2026-10-06', minutes: 60 } }); await flushPromises()
    for (const [mode, range] of [['Tag', '2026-10-06&to=2026-10-06'], ['Monat', '2026-10-01&to=2026-10-31']]) {
      await w.findAll('nav button').find(b => b.text() === mode)!.trigger('click'); await flushPromises()
      expect(api.get).toHaveBeenLastCalledWith('/api/v1/appointments?from=' + range)
    }
    await w.get('button[aria-label="Nächster Monat"]').trigger('click'); await flushPromises()
    expect(api.get).toHaveBeenLastCalledWith('/api/v1/appointments?from=2026-11-01&to=2026-11-30')
    expect(w.emitted('choose')).toBeUndefined(); w.unmount()
  })
  it('moves week across month and DST boundaries without changing selected day', async () => {
    const w = mount(AppointmentCalendar, { props: { day: '2026-10-25', minutes: null } }); await flushPromises()
    await w.find('button[aria-label="Nächste Kalenderwoche"]').trigger('click'); await flushPromises()
    expect(api.get).toHaveBeenLastCalledWith('/api/v1/appointments?from=2026-10-26&to=2026-11-01'); expect(w.emitted('choose')).toBeUndefined(); w.unmount()
  })
  it('rejects stale responses after calendar navigation and offers retry on failure', async () => {
    let finish!: (v: unknown) => void
    api.get.mockReturnValueOnce(new Promise(resolve => { finish = resolve }))
    const w = mount(AppointmentCalendar, { props: { day: '2026-10-06', minutes: 60 } })
    api.get.mockRejectedValueOnce(new Error('Netzwerk nicht erreichbar')); await w.find('button[aria-label="Nächste Kalenderwoche"]').trigger('click'); await flushPromises()
    finish(data()); await flushPromises(); expect(w.text()).toContain('Netzwerk nicht erreichbar'); expect(w.findAll('.wm-week-date')).toHaveLength(0)
    await w.findAll('button').find(b => b.text() === 'Auslastung aktualisieren')!.trigger('click'); await flushPromises(); expect(w.findAll('.wm-week-date')).toHaveLength(4); w.unmount()
  })
  it('keeps multiday dates protected and counts the existing allocation when checking an edited appointment', async () => {
    api.get.mockResolvedValue({ ...data(), days: [day('2026-10-06', { free: 0, vehicle_count: 5 })] })
    const w = mount(AppointmentCalendar, { props: { day: '2026-10-06', minutes: 120, appointmentId: 'a1', multiday: true } }); await flushPromises()
    expect(w.text()).not.toContain('nicht genügend'); expect(w.get('.wm-week-date').attributes('disabled')).toBeDefined(); w.unmount()
  })
  it('shows clickable live search results and selects the vehicle linked to a customer', async () => {
    api.all.mockImplementation(async (kind: string) => kind === 'vehicles'
      ? [{ id: 'v1', plate: 'B · WK 204', make: 'Škoda', vin: 'DEMO-FIN-204', customer_id: 'c1' }]
      : kind === 'customers' ? [{ id: 'c1', name: 'Lena Muster' }] : [])
    const w = mount(AppointmentEditor, { props: { day: '2026-10-06' } }); await flushPromises()
    const input = w.get('[data-step="vehicle"] input[type="search"]')
    await input.setValue('bwk204')
    expect(w.get('.wm-intake-hits button').text()).toContain('Škoda')
    await input.setValue('unbekannt'); expect(w.find('.wm-intake-hits').exists()).toBe(false)
    expect(w.get('[data-step="vehicle"] [role="status"]').text()).toContain('Keine passenden Fahrzeuge oder Kontakte')
    await input.setValue('fin204'); await input.trigger('keydown', { key: 'Enter' })
    expect((w.get('[data-step="vehicle"] select').element as HTMLSelectElement).value).toBe('v1')
    await input.setValue('muster 204')
    expect(w.findAll('.wm-intake-hits button')).toHaveLength(1)
    expect(w.get('.wm-intake-hits button').text()).toContain('Škoda')
    await input.setValue('muster')
    expect(w.findAll('.wm-intake-hits button')).toHaveLength(2)
    await w.findAll('.wm-intake-hits button').find(b => b.text().includes('Kontakt'))!.trigger('click')
    expect((w.get('[data-step="vehicle"] select').element as HTMLSelectElement).value).toBe('v1')
    expect(api.command).not.toHaveBeenCalled(); w.unmount()
  })
  it('uses calendar choice to change arrival, preserves title and confirms normal saving', async () => {
    api.all.mockImplementation(async (kind: string) => kind === 'vehicles' ? [{ id: 'v1', plate: 'TEST' }] : [])
    const w = mount(AppointmentEditor, { props: { day: '2026-10-06', reception: true } }); await flushPromises()
    const next = async () => { await w.find('form').trigger('submit'); await flushPromises() }
    await w.find('[data-step="vehicle"] select').setValue('v1')
    await next()
    expect(w.find('[data-step="work"]').isVisible()).toBe(true)
    await w.find('input[maxlength="255"][required]').setValue('Eigene Absprache'); await w.find('[data-step="work"] > label input[type="number"]').setValue(60)
    await next()
    await w.findAll('input[type="datetime-local"]')[1].setValue('2026-10-06T16:00')
    await w.findComponent(AppointmentCalendar).findAll('.wm-week-date')[0].trigger('click')
    expect(w.find('input[type="datetime-local"]').element).toHaveProperty('value', '2026-10-05T08:00'); expect(w.findAll('input[type="datetime-local"]')[1].element).toHaveProperty('value', '')
    await next(); expect(w.find('[data-step="review"]').isVisible()).toBe(true)
    expect(api.command).not.toHaveBeenCalled(); await next()
    expect(api.command).toHaveBeenCalledWith('/api/v1/appointments', expect.objectContaining({ status: 'confirmed', title: 'Eigene Absprache', arrival: '2026-10-05T06:00:00.000Z' }))
    expect(w.text()).not.toContain('Neuer Kunde'); expect(w.text()).not.toContain('Begründung für Überbuchung'); expect(w.findComponent(ServicePicker).props('hidePrices')).toBe(true); w.unmount()
  })
})
describe('dynamic service suggestions and reception controls', () => {
  it('opens all appointments for a selected day and edits the selected appointment', async () => {
    api.all.mockImplementation(async (kind: string) => kind === 'vehicles' ? [{ id: 'v1', plate: 'TEST' }] : [])
    const second = { ...a, id: 'a2', title: 'Reifenwechsel', arrival: '2026-10-06T08:00:00Z' }
    api.get.mockImplementation(async (url: string) => url.includes('/appointments?') ? { ...data(), items: [a, second], days: url.includes('from=2026-10-06&to=2026-10-06') ? [day('2026-10-06')] : data().days } : { items: [] })
    const w = mount(AppointmentBook, { props: { reception: true }, attachTo: document.body }); await flushPromises()
    await w.find('input[type="search"]').setValue('Inspektion')
    expect(w.text()).not.toContain('Reifenwechsel')
    await w.findAll('.wm-week-date')[1].trigger('click'); await flushPromises()
    expect(api.get).toHaveBeenCalledWith('/api/v1/appointments?from=2026-10-06&to=2026-10-06')
    expect((w.find('input[type="search"]').element as HTMLInputElement).value).toBe('')
    expect(w.findAll('.wm-period .wm-event')).toHaveLength(2)
    expect(document.activeElement?.tagName).toBe('H2')
    await w.findAll('.wm-period .wm-event')[1].trigger('click'); await flushPromises()
    expect(w.findComponent(AppointmentEditor).exists()).toBe(false)
    await w.findAll('button').find(b => b.text().includes('Bearbeiten'))!.trigger('click'); await flushPromises()
    expect(w.findComponent(AppointmentEditor).props('appointment')?.id).toBe('a2')
    expect(w.text()).toContain('Terminänderungen speichern')
    await w.findComponent(AppointmentEditor).find('input[maxlength="255"][required]').setValue('Reifenwechsel geändert')
    await w.findComponent(AppointmentEditor).find('form').trigger('submit'); await flushPromises()
    expect(api.command).toHaveBeenCalledWith('/api/v1/appointments', expect.objectContaining({ id: 'a2', version: 1, title: 'Reifenwechsel geändert' }))
    w.unmount()
  })
  it('opens an empty selected day with a clear empty message', async () => {
    const w = mount(AppointmentBook, { props: { reception: true } }); await flushPromises()
    await w.findAll('.wm-week-date')[0].trigger('click'); await flushPromises()
    expect(w.text()).toContain('Die belegte Arbeitszeit gehört zu Werkstattaufträgen'); w.unmount()
  })
  it('shows and opens the standalone order behind an occupied day, including vehicle search', async () => {
    const order = { id: 'o1', vehicle_id: 'v1', title: 'Bremsen prüfen', status: 'open', planned_start: '2026-11-23T07:00:00Z', minutes: 60, planning_days: [{ date: '2026-11-23', minutes: 60 }] }
    api.get.mockImplementation(async (url: string) => url.includes('/appointments?') ? { ...data(), items: [], orders: [order], days: [day('2026-11-23', { used: 60, free: 420, vehicle_count: 1 })] } : url.includes('/records/vehicles?') ? { items: [{ id: 'v1', plate: 'WM-TEST' }] } : { items: [] })
    const w = mount(AppointmentBook); await flushPromises()
    await w.find('.wm-week-date').trigger('click'); await flushPromises()
    expect(w.findAll('.wm-planned-order')).toHaveLength(1)
    expect(w.text()).toContain('Bremsen prüfen'); expect(w.text()).toContain('WM-TEST')
    expect(w.text()).toContain('60 min'); expect(w.text()).not.toContain('Keine Werkstatttermine oder Werkstattaufträge eingetragen.')
    await w.find('input[type="search"]').setValue('WM-TEST'); expect(w.findAll('.wm-planned-order')).toHaveLength(1)
    await w.find('input[type="search"]').setValue('anderes Fahrzeug'); expect(w.findAll('.wm-planned-order')).toHaveLength(0)
    await w.find('input[type="search"]').setValue(''); await w.find('.wm-period .wm-event').trigger('click')
    expect(w.emitted('order')?.[0]).toEqual([order]); w.unmount()
  })
  it('keeps workshop orders private for reception even if an unexpected response contains them', async () => {
    api.get.mockResolvedValue({ ...data(), items: [], orders: [{ id: 'o-secret', vehicle_id: 'private', title: 'VERTRAULICH' }] })
    const w = mount(AppointmentBook, { props: { reception: true } }); await flushPromises()
    expect(w.text()).not.toContain('VERTRAULICH'); expect(w.findAll('.wm-planned-order')).toHaveLength(0)
    expect(api.get.mock.calls.some(([url]) => url.includes('ids=private'))).toBe(false); w.unmount()
  })
  it('places usage ahead of favourites, limits suggestions to eight and searches the complete catalogue', async () => {
    const items = Array.from({ length: 10 }, (_, i) => ({ id: String(i), seed_key: String(i), title: 'Leistung ' + i, synonyms: [], category: 'Prüfung', archived: false, vehicle_classes: ['car'], usage_count: i, favorite: i === 0, position: i, steps: [], includes: [] } as unknown as ServiceDefinition))
    api.get.mockResolvedValue({ items })
    const w = mount(ServicePicker, { props: { modelValue: [], hidePrices: true } }); await flushPromises()
    const buttons = w.findAll('.wm-service-result button'); expect(buttons).toHaveLength(8); expect(buttons[0].text()).toBe('+ Leistung 9'); expect(buttons[7].text()).toBe('+ Leistung 2'); expect(w.text()).not.toContain('Preise / Quelle')
    await w.find('input[type="search"]').setValue('Leistung 0'); expect(w.findAll('.wm-service-result button')[0].text()).toBe('+ Leistung 0'); w.unmount()
  })
  it('reception book avoids forbidden endpoints and hides all workshop/capacity actions', async () => {
    const w = mount(AppointmentBook, { props: { reception: true } }); await flushPromises()
    expect(api.get.mock.calls.some(([url]) => url.includes('/deliveries') || url.includes('/records/orders'))).toBe(false)
    expect(w.text()).toContain('Bestätigt'); expect(w.text()).toContain('Dienstag'); expect(w.text()).not.toContain('Arbeitsauftrag erstellen'); expect(w.text()).not.toContain('Tageskapazität einstellen'); expect(w.text()).not.toContain('Kapazität ändern'); expect(w.text()).not.toContain('Ankunft bestätigen'); w.unmount()
  })
  it('does not load privileged account directory for nonadministrators', async () => {
    const w = mount(AccessSettings, { props: { admin: false } }); await flushPromises(); expect(api.get).not.toHaveBeenCalled(); expect(w.text()).toContain('Nextcloud-Administrator'); w.unmount()
  })
  it('loads administrator controls when parent permissions arrive after mounting', async () => {
    api.get.mockResolvedValue({ master_group: 'meister', tablet_group: 'tablet', reception_group: '', master_users: [], reception_users: [] })
    const w = mount(AccessSettings, { props: { admin: false } }); await flushPromises(); expect(api.get).not.toHaveBeenCalled()
    await w.setProps({ admin: true }); await flushPromises(); expect(api.get).toHaveBeenCalledWith('/api/v1/access-settings'); expect(w.text()).toContain('Zugänge speichern'); w.unmount()
  })
  it('requires explicit save after assigning searched users and stores only identifiers', async () => {
    vi.useFakeTimers()
    api.get.mockImplementation(async (url: string) => url.includes('/access-users') ? { items: [{ id: 'assistant', name: 'Assistenz Demo' }] } : { master_group: 'meister', tablet_group: 'tablet', reception_group: '', master_users: [], reception_users: [] })
    const w = mount(AccessSettings, { props: { admin: true } }); await flushPromises()
    await w.find('input[type="search"]').setValue('Assistenz'); await vi.advanceTimersByTimeAsync(250); await flushPromises()
    await w.findAll('button').find(b => b.text().includes('Assistenz Demo'))!.trigger('click'); expect(api.put).not.toHaveBeenCalled()
    await w.findAll('button').find(b => b.text() === 'Zugänge speichern')!.trigger('click'); await flushPromises()
    expect(api.put).toHaveBeenCalledWith('/api/v1/access-settings', { data: { master_group: 'meister', tablet_group: 'tablet', reception_group: '', master_users: [], reception_users: ['assistant'] } }); w.unmount()
  })
})

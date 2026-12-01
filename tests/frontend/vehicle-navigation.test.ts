import { mount, flushPromises } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
vi.mock('@nextcloud/l10n', () => ({ translate: (_app: string, s: string) => s }))
vi.mock('qrcode', () => ({ default: { toDataURL: async () => 'data:image/png;base64,VEVTVA==' } }))
vi.mock('@nextcloud/initial-state', () => ({ loadState: () => 'master' }))
vi.mock('@nextcloud/vue/components/NcButton', () => ({
  default: {
    props: { disabled: Boolean },
    template: '<button type="button" :disabled="disabled"><slot /></button>',
  },
}))
const api = vi.hoisted(() => ({
  all: vi.fn(),
  list: vi.fn(),
  get: vi.fn(),
  post: vi.fn(),
  put: vi.fn(),
  command: vi.fn(),
  upload: vi.fn(),
}))
vi.mock('../../src/api', () => ({
  ...api,
  url: (path: string) => path,
  message: (e: Error) => e.message,
}))
import App from '../../src/App.vue'
import VehicleDetail from '../../src/components/VehicleDetail.vue'
import type { Vehicle } from '../../src/types'
const vehicle = {
  id: 'v1',
  plate: 'TEST 1',
  kind: 'fleet',
  mileage: 1000,
  archived: false,
} as Vehicle
const rows: Record<string, unknown[]> = {
  vehicles: [vehicle],
  employees: [],
  active: [],
  orders: [
    { id: 'o1', vehicle_id: 'v1', title: 'Inspektion', status: 'open', steps: [], version: 1 },
  ],
  defects: [
    { id: 'd1', vehicle_id: 'v1', description: 'Kontrollleuchte', status: 'new', version: 1 },
  ],
}
beforeEach(() => {
  vi.resetAllMocks()
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.setAttribute('open', '')
    this.querySelector('button')?.focus()
  }
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.removeAttribute('open')
  }
  api.all.mockImplementation(async (kind: string) => rows[kind] ?? [])
  api.list.mockImplementation(async (kind: string) => ({
    items: rows[kind] ?? [],
    more: false,
    offset: 0,
  }))
})
describe('workshop administration navigation', () => {
  it('keeps form drafts across sections and opens the import without listing unrelated records', async () => {
    api.get.mockImplementation(async (path: string) => {
      if (path === '/api/v1/settings') return { admin: true }
      if (path === '/api/v1/mail-templates') return {
        version: 1, reminder_days: 30, placeholders: [],
        templates: { confirm: { subject: 'Bestätigung', body: 'Termintext', label: 'Bestätigung' } },
      }
      return {}
    })
    const w = mount(App)
    const go = async (label: string) => {
      await w.findAll('nav button').find(button => button.text() === label)!.trigger('click')
      await flushPromises()
    }
    try {
      await flushPromises()
      await go('Einstellungen')
      const company = 'input[maxlength="255"]'
      await w.get(company).setValue('Firmenentwurf')
      await go('Stammdaten & Vorlagen')
      expect(w.find(company).exists()).toBe(false)
      expect(api.get).not.toHaveBeenCalledWith('/api/v1/mail-templates')
      await go('Kundennachrichten')
      await w.get('textarea').setValue('Nachrichtenentwurf')
      api.list.mockClear()
      await go('STAKIS-Import')
      expect(w.get('input[type="file"]').attributes('accept')).toContain('.csv')
      expect(w.find('textarea').exists()).toBe(false)
      expect(api.list).not.toHaveBeenCalled()
      await go('Einstellungen')
      expect((w.get(company).element as HTMLInputElement).value).toBe('Firmenentwurf')
      await go('Stammdaten & Vorlagen')
      await go('Kundennachrichten')
      expect((w.get('textarea').element as HTMLTextAreaElement).value).toBe('Nachrichtenentwurf')
    } finally { w.unmount() }
  })

  it('retries failed notifications in the dashboard and keeps settings navigation focused', async () => {
    api.get.mockResolvedValue({ admin: false })
    let failed = true
    api.post.mockImplementation(async () => { failed = false; return { queued: true } })
    api.list.mockImplementation(async (kind: string) => ({
      items: kind === 'outbox' && failed ? [{ id: 'notice', version: 3, recipient: 'Meister', attempts: 10 }] : [],
      more: false, offset: 0,
    }))
    const w = mount(App, { attachTo: document.body })
    try {
      await flushPromises()
      const warning = w.findAll('details').find(el => el.find('summary').text() === 'Fehlgeschlagene Benachrichtigungen')!
      await warning.get('summary').trigger('click')
      expect(warning.text()).toContain('Meister')
      await warning.get('button').trigger('click')
      await flushPromises()
      expect(api.post).toHaveBeenCalledWith('/api/v1/actions/notification-retry', { data: { id: 'notice', version: 3 } })
      expect(w.text()).not.toContain('Fehlgeschlagene Benachrichtigungen')
      await w.findAll('nav button').find(button => button.text() === 'Einstellungen')!.trigger('click')
      await flushPromises()
      const nav = w.get('nav[aria-label="Einstellungen"]')
      expect(nav.text()).not.toContain('Zustellungen')
      expect(nav.text()).not.toContain('Datenschutz')
      await nav.get('[aria-pressed="true"]').trigger('keydown', { key: 'End' })
      expect(nav.get('[aria-pressed="true"]').text()).toBe('Datenexport')
      expect(document.activeElement).toBe(nav.get('[aria-pressed="true"]').element)
      expect(w.text()).toContain('Daten exportieren')
    } finally { w.unmount() }
  })
})

describe('vehicle sections and returning from details', () => {
  it('shows an active older driver code and allows a newly issued code to be displayed again', async () => {
    api.get.mockResolvedValue({ active: true, token: null })
    const w = mount(VehicleDetail, { props: { vehicle } }); await flushPromises()
    await w.findAll('button').find(b => b.text() === 'Fahrer-QR')!.trigger('click'); await flushPromises()
    expect(w.text()).toContain('Ein älterer Fahrer-QR-Code ist aktiv')
    expect(w.text()).toContain('kann nicht erneut angezeigt werden')
    api.get.mockResolvedValue({ active: true, token: 'a'.repeat(64) })
    await w.findAll('button').find(b => b.text() === 'Historie')!.trigger('click'); await flushPromises()
    await w.findAll('button').find(b => b.text() === 'Fahrer-QR')!.trigger('click'); await flushPromises()
    expect(w.text()).toContain('kann erneut gedruckt werden')
    expect(w.find('img[alt="QR-Code zur Mängelmeldung"]').exists()).toBe(true)
    w.unmount()
  })

  it('shows a real connection failure and recovers through refresh', async () => {
    api.list.mockRejectedValueOnce(Object.assign(new Error('No response'), { isAxiosError: true }))
    const w = mount(App)
    try {
      await flushPromises()
      expect(w.text()).toContain('Keine Verbindung.')
      expect(w.findAll('button').find(b => b.text() === '+ Werkstatttermin anlegen')!.attributes('disabled')).toBeDefined()
      await w.findAll('button').find(b => b.text() === 'Aktualisieren')!.trigger('click')
      await flushPromises()
      expect(w.text()).toContain('Verbunden')
      expect(w.findAll('button').find(b => b.text() === '+ Werkstatttermin anlegen')!.attributes('disabled')).toBeUndefined()
    } finally { w.unmount() }
  })
  it('enables actions after a real server response despite an offline browser hint', async () => {
    const hint = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    const w = mount(App)
    try {
      await flushPromises()
      expect(w.text()).toContain('Verbunden')
      expect(w.findAll('button').find(b => b.text() === '+ Werkstatttermin anlegen')!.attributes('disabled')).toBeUndefined()
      window.dispatchEvent(new Event('offline'))
      await flushPromises()
      expect(w.text()).toContain('Verbunden')
    } finally { w.unmount(); hint.mockRestore() }
  })
  for (const [section, detail] of [
    ['Aufträge', 'Inspektion'],
    ['Mängel', 'Prüfen / bearbeiten'],
  ]) {
    it(`returns from ${section} to the selected vehicle section`, async () => {
      const w = mount(App, { attachTo: document.body })
      try {
        await flushPromises()
        await w
          .findAll('button')
          .find((b) => b.text() === 'Fahrzeuge')!
          .trigger('click')
        await flushPromises()
        await w.find('.wm-order-card').trigger('click')
        await flushPromises()
        const record = w.findComponent(VehicleDetail)
        await record
          .findAll('button')
          .find((b) => b.text() === section)!
          .trigger('click')
        const opener = record.findAll('button').find((b) => b.text().includes(detail))!
        ;(opener.element as HTMLButtonElement).focus()
        await opener.trigger('click')
        await flushPromises()
        expect(record.props('active')).toBe(false)
        expect(record.find('dialog').attributes('open')).toBeUndefined()
        await w
          .findAll('button')
          .find((b) => b.text() === 'Zurück zur Fahrzeugakte')!
          .trigger('click')
        await flushPromises()
        expect(record.props('active')).toBe(true)
        expect(record.find('dialog').attributes('open')).toBeDefined()
        expect(record.find('nav button[aria-pressed="true"]').text()).toBe(section)
        expect(document.activeElement).toBe(opener.element)
        expect(api.all).toHaveBeenCalledWith('vehicles', { id: 'v1' })
        await record
          .findAll('button')
          .find((b) => b.text() === 'Historie')!
          .trigger('click')
        expect(record.text()).toContain('Änderungsprotokoll')
      } finally {
        w.unmount()
      }
    })
  }
  it('keeps completion date and mileage editable in the deadlines section', async () => {
    const w = mount(VehicleDetail, { props: { vehicle } })
    try {
      await flushPromises()
      await w.findAll('nav button').find(b => b.text() === 'Termine')!.trigger('click')
      await w.find('input[type="number"]').setValue('1200')
      await w.find('input[type="date"]').setValue('2026-10-05')
      expect((w.find('input[type="number"]').element as HTMLInputElement).value).toBe('1200')
      expect((w.find('input[type="date"]').element as HTMLInputElement).value).toBe('2026-10-05')
    } finally { w.unmount() }
  })

})

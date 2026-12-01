import { beforeEach, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import StakisImport from '../../src/components/StakisImport.vue'

const post = vi.hoisted(() => vi.fn())
vi.mock('../../src/api', () => ({ post, message: (error: Error) => error.message }))
vi.mock('@nextcloud/l10n', () => ({ translate: (_: string, text: string) => text }))
vi.mock('@nextcloud/vue/components/NcButton', () => ({
  default: { props: ['disabled'], template: '<button :disabled="disabled"><slot /></button>' },
}))

beforeEach(() => vi.resetAllMocks())

it('requires a preview and sends its confirmation with the selected file', async () => {
  const report = { rows: 1, customers_new: 1, customers_existing: 0, customers_blocked: 0,
    vehicles_new: 1, vehicles_existing: 0, vehicles_blocked: 0, issues: [] }
  post.mockResolvedValueOnce({ ...report, confirmation: 'preview-token' }).mockResolvedValueOnce(report)
  const wrapper = mount(StakisImport)
  expect(wrapper.findAll('button')).toHaveLength(1)
  const file = new File(['header'], 'stakis.csv')
  Object.defineProperty(wrapper.get('input').element, 'files', { value: [file] })
  await wrapper.get('input').trigger('change')
  await wrapper.get('button').trigger('click')
  await flushPromises()
  expect(post.mock.calls[0][0]).toBe('/api/v1/stakis-import')
  expect(post.mock.calls[0][1].get('confirmation')).toBeNull()
  expect(wrapper.text()).toContain('Importvorschau')
  await wrapper.findAll('button')[1].trigger('click')
  await flushPromises()
  expect(post.mock.calls[1][1].get('confirmation')).toBe('preview-token')
  expect(post.mock.calls[1][1].get('file').name).toBe('stakis.csv')
  expect(wrapper.emitted('imported')).toHaveLength(1)
  expect(wrapper.text()).toContain('Import abgeschlossen')
  wrapper.unmount()
})

import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import LoanerCalculator from '../../src/components/LoanerCalculator.vue'
vi.mock('@nextcloud/l10n', () => ({ translate: (_: string, value: string) => value }))
describe('Ersatzwagenkalkulation', () => {
  it('recalculates the daily and weekly net cost when utilization or fuel payer changes', async () => {
    const wrapper = mount(LoanerCalculator)
    const inputs = wrapper.findAll('input')
    await inputs[0].setValue(400); await inputs[1].setValue(100); await inputs[2].setValue(20)
    const result = () => wrapper.findAll('[role="status"] strong').map(e => e.text().split(/\s/)[0])
    expect(result()).toEqual(['25,00', '175,00'])
    await inputs[3].setValue(false)
    const fuel = wrapper.findAll('input').slice(4)
    for (const [i, value] of [100, 8, 1.5].entries()) await fuel[i].setValue(value)
    expect(result()).toEqual(['37,00', '259,00'])
    await inputs[2].setValue(10)
    expect(result()).toEqual(['62,00', '434,00'])
    await inputs[3].setValue(true)
    expect(result()).toEqual(['50,00', '350,00'])
    await inputs[2].setValue(0)
    expect(result()).toEqual([])
  })
})

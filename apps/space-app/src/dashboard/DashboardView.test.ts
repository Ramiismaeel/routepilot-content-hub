// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import DashboardView from './DashboardView.vue'
import { ApiClientError } from '../api/client'
import type { fetchContentAudit, fetchStoryAudit } from '../api/content'
import { makeAudit, makeDetail, makeMeta } from '../test-support/fixtures'

type LoadAudit = typeof fetchContentAudit
type LoadStory = typeof fetchStoryAudit

function mountWith(loadAudit: LoadAudit, loadStory: LoadStory = vi.fn<LoadStory>()) {
  return mount(DashboardView, { props: { loadAudit, loadStory }, attachTo: document.body })
}

describe('DashboardView', () => {
  it('shows a loading state, then the overview and the story list', async () => {
    const wrapper = mountWith(() => Promise.resolve({ audit: makeAudit(), meta: makeMeta() }))
    expect(wrapper.text()).toContain('Auditing the space')

    await flushPromises()
    expect(wrapper.text()).toContain('Stories audited')
    expect(wrapper.findAll('tbody tr')).toHaveLength(3)
    // Story counts per rule, with the issue count when it differs.
    expect(wrapper.text()).toMatch(/Not translated\s*2\s*stories\s*\(4\)/)
    expect(wrapper.find('select option[value="de"]').text()).toBe('German (de)')
    wrapper.unmount()
  })

  it('shows an error with a working retry when the first load fails', async () => {
    const load = vi
      .fn<LoadAudit>()
      .mockRejectedValueOnce(
        new ApiClientError({ code: 'UPSTREAM_ERROR', status: 502, message: 'x', requestId: 'r-1' }),
      )
      .mockResolvedValue({ audit: makeAudit(), meta: makeMeta() })
    const wrapper = mountWith(load)
    await flushPromises()
    expect(wrapper.find('[role="alert"]').text()).toContain('Storyblok did not answer')
    expect(wrapper.text()).toContain('r-1')

    await wrapper.find('[role="alert"] button').trigger('click')
    await flushPromises()
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    expect(wrapper.findAll('tbody tr')).toHaveLength(3)
    wrapper.unmount()
  })

  it('offers to clear filters when nothing matches', async () => {
    const load = vi.fn<LoadAudit>((filters) =>
      Promise.resolve(
        filters.status
          ? { audit: makeAudit({ stories: [] }), meta: makeMeta({ total: 0 }) }
          : { audit: makeAudit(), meta: makeMeta() },
      ),
    )
    const wrapper = mountWith(load)
    await flushPromises()
    const statusSelect = wrapper
      .findAll('select')
      .find((select) => select.find('option[value="incomplete"]').exists())
    if (!statusSelect) throw new Error('status filter not rendered')
    await statusSelect.setValue('incomplete')
    await flushPromises()
    expect(wrapper.text()).toContain('No stories match these filters.')

    await wrapper.find('button.text-brand-700').trigger('click')
    await flushPromises()
    expect(wrapper.findAll('tbody tr')).toHaveLength(3)
    wrapper.unmount()
  })

  it('opens the validation details of a story and closes them', async () => {
    const loadStory = vi.fn<LoadStory>().mockResolvedValue(makeDetail())
    const wrapper = mountWith(
      () => Promise.resolve({ audit: makeAudit(), meta: makeMeta() }),
      loadStory,
    )
    await flushPromises()
    await wrapper.find('tbody tr button').trigger('click')
    await flushPromises()

    expect(loadStory).toHaveBeenCalledWith(11, expect.anything())
    const detail = wrapper.find('section[aria-labelledby="detail-title"]')
    expect(detail.text()).toContain('All languages')
    expect(detail.text()).toContain('German (de)')
    expect(detail.text()).toContain('with unpublished changes')
    expect(document.activeElement?.id).toBe('detail-title')

    await detail.find('button').trigger('click')
    expect(wrapper.find('section[aria-labelledby="detail-title"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('reports a 401 to the app shell', async () => {
    const wrapper = mountWith(() =>
      Promise.reject(new ApiClientError({ code: 'UNAUTHENTICATED', status: 401, message: 'x' })),
    )
    await flushPromises()
    expect(wrapper.emitted('unauthenticated')).toHaveLength(1)
    wrapper.unmount()
  })

  it('renders story names as text, never as HTML', async () => {
    const base = makeAudit()
    const audit = makeAudit({
      stories: base.stories.map((story, i) =>
        i === 0 ? { ...story, name: '<img src=x onerror=alert(1)>' } : story,
      ),
    })
    const wrapper = mountWith(() => Promise.resolve({ audit, meta: makeMeta() }))
    await flushPromises()
    expect(wrapper.find('tbody img').exists()).toBe(false)
    expect(wrapper.text()).toContain('<img src=x onerror=alert(1)>')
    wrapper.unmount()
  })
})

import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import AppHeader from '@/components/AppHeader.vue'

describe('AppHeader', () => {
  it('renders the given title', () => {
    const wrapper = mount(AppHeader, {
      props: { title: '个人记账' },
    })
    expect(wrapper.find('.app-header__title').text()).toBe('个人记账')
  })
})

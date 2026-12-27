import { describe, expect, it } from 'vitest'

import { toAgencyProfile } from '../../utils/agency-profile-adapter'
import { toBrokerProfile } from '../../utils/broker-profile-adapter'
import { publicAgencyProfileFixture, publicBrokerProfileFixture } from '../fixtures/public-profiles'

const t = (key: string) => key
const summary = {
  average: 4.3,
  count: 13,
  distribution: [5, 7, 1, 0, 0],
  reviewerTypes: [],
  criteria: [],
}

describe('rating in the public profile adapters', () => {
  it('keeps the rating and the 5 to 1 star summary of the agency', () => {
    const profile = toAgencyProfile(
      {
        ...publicAgencyProfileFixture(),
        rating: { average: 4.3, count: 13 },
        reviewSummary: summary,
      },
      'pt-BR',
      t,
    )

    expect(profile.rating).toEqual({ average: 4.3, count: 13 })
    expect(profile.reviewSummary).toEqual(summary)
  })

  it('treats a list item without summary, or a profile below 3 reviews, as no rating', () => {
    const agency = toAgencyProfile({ ...publicAgencyProfileFixture(), rating: null }, 'pt-BR', t)
    const broker = toBrokerProfile(publicBrokerProfileFixture(), 'pt-BR', t)

    expect(agency).toMatchObject({ rating: null, reviewSummary: null })
    expect(broker).toMatchObject({ rating: null, reviewSummary: null })
  })

  it('keeps the rating of the broker', () => {
    const broker = toBrokerProfile(
      {
        ...publicBrokerProfileFixture(),
        rating: { average: 4.7, count: 7 },
        reviewSummary: summary,
      },
      'pt-BR',
      t,
    )

    expect(broker.rating).toEqual({ average: 4.7, count: 7 })
    expect(broker.reviewSummary).toEqual(summary)
  })
})

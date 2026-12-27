import '@server/openapi/zod-extend'
import { z } from 'zod'

import {
  directoryPageFields,
  publicRatingSchema,
  publicReviewSummarySchema,
} from './directory.schema'

const optionalTextSchema = z.string().trim().min(1).max(2000).nullable().optional()
const colorSchema = z
  .string()
  .trim()
  .regex(/^#[0-9a-fA-F]{6}$/)
  .nullable()
  .optional()

export const saveBrokerProfileRequestSchema = z
  .object({
    displayName: z.string().trim().min(1).max(120),
    headline: optionalTextSchema,
    summary: optionalTextSchema,
    creci: optionalTextSchema,
    phone: optionalTextSchema,
    region: optionalTextSchema,
    coverage: z.array(z.string().trim().min(1).max(80)).max(30).default([]),
    segments: z.array(z.string().trim().min(1).max(80)).max(30).default([]),
    availability: optionalTextSchema,
    primaryColor: colorSchema,
    secondaryColor: colorSchema,
    backgroundColor: colorSchema,
    avatarUrl: z.string().trim().min(1).nullable().optional(),
    bannerUrl: z.string().trim().min(1).nullable().optional(),
  })
  .strict()
  .openapi('SaveBrokerProfileRequest')

export const brokerListingSummarySchema = z
  .object({
    id: z.string(),
    title: z.string(),
    purpose: z.enum(['RENT', 'SALE', 'BOTH']),
    price: z.number(),
    neighborhood: z.string().nullable(),
    city: z.string().nullable(),
    coverUrl: z.string().nullable(),
  })
  .openapi('BrokerListingSummary')

export const publicBrokerProfileSchema = z
  .object({
    id: z.string(),
    agencyName: z.string(),
    email: z.string(),
    displayName: z.string(),
    headline: z.string().nullable(),
    summary: z.string().nullable(),
    creci: z.string().nullable(),
    phone: z.string().nullable(),
    region: z.string().nullable(),
    coverage: z.array(z.string()),
    segments: z.array(z.string()),
    availability: z.string().nullable(),
    primaryColor: z.string().nullable(),
    secondaryColor: z.string().nullable(),
    backgroundColor: z.string().nullable(),
    avatarUrl: z.string().nullable(),
    bannerUrl: z.string().nullable(),
    status: z.enum(['DRAFT', 'PUBLISHED']),
    publishedAt: z.date().nullable(),
    stats: z.object({ activeListings: z.number(), dealsClosed: z.number() }),
    recentListings: z.array(brokerListingSummarySchema),
  })
  .openapi('PublicBrokerProfile')

export const ratedBrokerProfileSchema = publicBrokerProfileSchema
  .extend({
    rating: publicRatingSchema.nullable().openapi({
      description: 'Média e quantidade de avaliações; null com menos de 3 avaliações.',
    }),
  })
  .openapi('RatedBrokerProfile')

export const listBrokersResponseSchema = z
  .object({ brokers: z.array(ratedBrokerProfileSchema), ...directoryPageFields })
  .openapi('ListBrokersResponse')

export const getBrokerProfileResponseSchema = z
  .object({
    broker: ratedBrokerProfileSchema.extend({
      reviewSummary: publicReviewSummarySchema.nullable(),
    }),
  })
  .openapi('GetBrokerProfileResponse')

export const ownBrokerProfileResponseSchema = z
  .object({ profile: publicBrokerProfileSchema })
  .openapi('OwnBrokerProfileResponse')

export const getOwnBrokerProfileResponseSchema = z
  .object({ profile: publicBrokerProfileSchema.nullable() })
  .openapi('GetOwnBrokerProfileResponse')

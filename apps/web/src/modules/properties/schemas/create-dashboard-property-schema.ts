import { isBrazilianState } from '@shared/config/brazilian-states'
import { z } from 'zod'
import { instagramPhotoCropsSchema } from '@shared/contracts/instagram/photo-crop-schema'
import {
  propertyNegotiationConditions,
  conditionsForPurpose,
  hasConflictingConditions,
} from '@shared/config/property-negotiation'

import {
  createPropertyTypeOptions,
  createPropertyFeatureOptions,
  createPropertyPublishingOptions,
} from '../config/dashboard-property-ui'

import type {
  CreateDashboardPropertyFormValues,
  CreatePropertyPurpose,
  DashboardPropertySchemaOptions,
} from '../types/dashboard-property'
import type { SchemaMessageTranslator } from '@shared/types'
import { isValidPostalCode, normalizePostalCode } from '@shared/utils/postal-code'

export function createDashboardPropertySchema(
  t: SchemaMessageTranslator<
    | 'areaRequired'
    | 'cityRequired'
    | 'descriptionRequired'
    | 'descriptionTooLong'
    | 'instagramPhotosRequired'
    | 'integerRequired'
    | 'mainValueRequired'
    | 'negotiationTermRequired'
    | 'negotiationConditionsInvalid'
    | 'negotiationTermTooLong'
    | 'neighborhoodRequired'
    | 'numberInvalid'
    | 'numberRequired'
    | 'propertyTypeRequired'
    | 'purposeRequired'
    | 'rentalValueInvalid'
    | 'rentalValueRequired'
    | 'stateInvalid'
    | 'stateRequired'
    | 'streetRequired'
    | 'titleRequired'
    | 'titleTooLong'
    | 'zipCodeRequired'
    | 'zipCodeInvalid'
    | 'zipCodeNotFound'
  >,
  { isPostalCodeNotFound = () => false }: DashboardPropertySchemaOptions = {},
) {
  const numberField = z.coerce.number().nonnegative(t('numberInvalid'))
  const maskedNumber = z.union([z.string(), z.number()])
  const countField = maskedNumber.pipe(numberField.int(t('integerRequired')))

  return z
    .object({
      type: z.enum(createPropertyTypeOptions, {
        errorMap: () => ({ message: t('propertyTypeRequired') }),
      }),
      purpose: z
        .array(z.enum(['RENT', 'SALE'] satisfies [CreatePropertyPurpose, CreatePropertyPurpose]))
        .min(1, t('purposeRequired')),
      ownerUserId: z.string().default(''),
      brokerIds: z.array(z.string().min(1)).max(100).default([]),
      ownerContact: z
        .object({ id: z.string().min(1), name: z.string().min(1) })
        .nullable()
        .default(null),
      complement: z.string().default(''),
      title: z.string().min(3, t('titleRequired')).max(200, t('titleTooLong')),
      description: z.string().min(10, t('descriptionRequired')).max(10000, t('descriptionTooLong')),
      street: z.string().min(3, t('streetRequired')),
      number: z.string().min(1, t('numberRequired')),
      neighborhood: z.string().min(2, t('neighborhoodRequired')),
      city: z.string().min(2, t('cityRequired')),
      state: z.string().min(1, t('stateRequired')).refine(isBrazilianState, t('stateInvalid')),
      zipCode: z
        .string()
        .trim()
        .min(1, t('zipCodeRequired'))
        .refine(isValidPostalCode, t('zipCodeInvalid'))
        .refine((value) => !isPostalCodeNotFound(value), t('zipCodeNotFound'))
        .transform((value, context) => {
          const postalCode = normalizePostalCode(value)
          if (postalCode) return postalCode
          context.addIssue({ code: z.ZodIssueCode.custom, message: t('zipCodeInvalid') })
          return z.NEVER
        }),
      bedrooms: countField,
      bathrooms: countField,
      parkingSpaces: countField,
      area: maskedNumber.pipe(z.coerce.number().positive(t('areaRequired'))),
      features: z.array(z.enum(createPropertyFeatureOptions)).default([]),
      media: z
        .array(
          z.object({
            url: z.string(),
            type: z.enum(['photo', 'floorPlan', 'video']).optional(),
            order: z.number().optional(),
          }),
        )
        .default([]),
      mainValue: z.coerce.number().positive(t('mainValueRequired')),
      rentalValue: z.coerce.number().nonnegative(t('rentalValueInvalid')).optional(),
      condominium: numberField,
      propertyTax: numberField,
      negotiationTerm: z.string().max(2000, t('negotiationTermTooLong')).default(''),
      negotiationConditions: z.array(z.enum(propertyNegotiationConditions)).default([]),
      publishingOptions: z.array(z.enum(createPropertyPublishingOptions)).default([]),
      instagramEnabled: z.boolean().default(false),
      instagramCaption: z.string().max(2200).default(''),
      instagramImageUrls: z.array(z.string()).max(20).default([]),
      instagramImageCrops: instagramPhotoCropsSchema.default([]),
    })
    .superRefine((values, context) => {
      const purpose =
        values.purpose.includes('RENT') && values.purpose.includes('SALE')
          ? 'BOTH'
          : values.purpose.includes('SALE')
            ? 'SALE'
            : 'RENT'
      const conditions = conditionsForPurpose(purpose, values.negotiationConditions)
      if (conditions.length === 0 && !values.negotiationTerm.trim()) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['negotiationConditions'],
          message: t('negotiationTermRequired'),
        })
      }
      if (hasConflictingConditions(conditions)) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['negotiationConditions'],
          message: t('negotiationConditionsInvalid'),
        })
      }
      if (values.instagramEnabled && !values.instagramImageUrls.length) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['instagramImageUrls'],
          message: t('instagramPhotosRequired'),
        })
      }
      if (
        values.purpose.includes('RENT') &&
        values.purpose.includes('SALE') &&
        (!values.rentalValue || values.rentalValue <= 0)
      ) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['rentalValue'],
          message: t('rentalValueRequired'),
        })
      }
    })
}

export const createDashboardPropertyDefaultValues: CreateDashboardPropertyFormValues = {
  type: 'apartment',
  purpose: ['RENT'],
  ownerUserId: '',
  brokerIds: [],
  ownerContact: null,
  complement: '',
  title: '',
  description: '',
  street: '',
  number: '',
  neighborhood: '',
  city: '',
  state: '',
  zipCode: '',
  bedrooms: '',
  bathrooms: '',
  parkingSpaces: '',
  area: '',
  features: [],
  media: [],
  mainValue: 0,
  rentalValue: 0,
  condominium: 0,
  propertyTax: 0,
  negotiationTerm: '',
  negotiationConditions: [],
  publishingOptions: [],
  instagramEnabled: false,
  instagramCaption: '',
  instagramImageUrls: [],
  instagramImageCrops: [],
}

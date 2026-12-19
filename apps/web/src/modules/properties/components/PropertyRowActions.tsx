'use client'

import { styles, rowActionButtonStyles } from '../styles/property-row-actions.styles'

import { useState } from 'react'
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded'
import EditOutlinedIcon from '@mui/icons-material/EditOutlined'
import MoreVertIcon from '@mui/icons-material/MoreVert'
import PublishOutlinedIcon from '@mui/icons-material/PublishOutlined'
import VisibilityOffOutlinedIcon from '@mui/icons-material/VisibilityOffOutlined'
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined'
import { IconButton, ListItemIcon, ListItemText, Menu, MenuItem, Stack } from '@mui/material'
import { useSession } from 'next-auth/react'
import { useTranslations } from 'next-intl'
import { useSnackbar } from 'notistack'

import { useRouter } from '@/i18n/navigation'

import {
  useDeleteProperty,
  usePublishProperty,
  useUnpublishProperty,
} from '../hooks/use-properties'
import type { PropertyRowActionsProps } from '../types/dashboard-property'
import { extractErrorMessage, getApiErrorCode } from '@shared/utils/error-message'
import { canPublishStatus } from '../utils/property-publication'
import { DeletePropertyDialog } from './DeletePropertyDialog'
import { SubscriptionRequiredDialog } from './SubscriptionRequiredDialog'
import { isSubscriptionRequired } from '../utils/is-subscription-required'

export function PropertyRowActions({
  property,
  onView,
  renderSubscriptionActivation,
}: PropertyRowActionsProps) {
  const t = useTranslations('properties.dashboard.table')
  const detailT = useTranslations('properties.detail')
  const createT = useTranslations('properties.create')
  const { enqueueSnackbar } = useSnackbar()
  const router = useRouter()
  const { data: session } = useSession()
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null)
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false)
  const [subscriptionPropertyId, setSubscriptionPropertyId] = useState<string | null>(null)
  const publishProperty = usePublishProperty()
  const unpublishProperty = useUnpublishProperty()
  const deleteProperty = useDeleteProperty()

  const canManage =
    !property.managedBy &&
    session?.role !== 'RENTER' &&
    (session?.role === 'OWNER' ||
      session?.role === 'PROPERTY_OWNER' ||
      (session?.role === 'AGENT' &&
        Boolean(
          session.user?.id &&
          (session.user.id === property.responsibleUserId ||
            property.brokerIds?.includes(session.user.id)),
        )))
  const isPublished = property.apiStatus === 'PUBLISHED'
  const publicationRestricted = session?.role === 'AGENT' && property.agencyManaged === true
  const showPublicationAction = isPublished
    ? !publicationRestricted
    : canPublishStatus(property.apiStatus)
  const isMutating =
    publishProperty.isPending || unpublishProperty.isPending || deleteProperty.isPending

  const closeMenu = () => setMenuAnchor(null)

  const handleEdit = () => {
    closeMenu()
    router.push({ pathname: '/dashboard/properties/[id]/edit', params: { id: property.id } })
  }

  const handleTogglePublish = async () => {
    closeMenu()

    try {
      if (isPublished) {
        await unpublishProperty.mutateAsync(property.id)
        enqueueSnackbar(detailT('unpublishSuccess'), { variant: 'success' })
      } else {
        await publishProperty.mutateAsync(property.id)
        enqueueSnackbar(detailT('publishSuccess'), { variant: 'success' })
      }
    } catch (error) {
      if (!isPublished && isSubscriptionRequired(getApiErrorCode(error))) {
        setSubscriptionPropertyId(property.id)
        return
      }
      enqueueSnackbar(
        extractErrorMessage(
          error,
          isPublished ? detailT('unpublishError') : detailT('publishError'),
          { PLAN_LIMIT_REACHED: createT('planLimitReached') },
        ),
        { variant: 'error' },
      )
    }
  }

  const handleDeleteConfirm = async () => {
    try {
      await deleteProperty.mutateAsync(property.id)
      setIsDeleteDialogOpen(false)
      enqueueSnackbar(detailT('deleteSuccess'), { variant: 'success' })
    } catch (error) {
      setIsDeleteDialogOpen(false)
      enqueueSnackbar(extractErrorMessage(error, detailT('deleteError')), { variant: 'error' })
    }
  }

  return (
    <Stack direction="row" spacing={0.8} sx={styles.stack}>
      <IconButton
        aria-label={t('viewAriaLabel', { title: property.title })}
        onClick={(event) => {
          event.stopPropagation()
          onView()
        }}
        sx={rowActionButtonStyles}
      >
        <VisibilityOutlinedIcon sx={styles.visibilityOutlinedIcon} />
      </IconButton>

      {canManage ? (
        <>
          <IconButton
            aria-label={t('moreActionsAriaLabel', { title: property.title })}
            onClick={(event) => {
              event.stopPropagation()
              setMenuAnchor(event.currentTarget)
            }}
            disabled={isMutating}
            sx={rowActionButtonStyles}
          >
            <MoreVertIcon sx={styles.moreVertIcon} />
          </IconButton>
          <Menu anchorEl={menuAnchor} open={Boolean(menuAnchor)} onClose={closeMenu}>
            <MenuItem onClick={handleEdit}>
              <ListItemIcon>
                <EditOutlinedIcon sx={styles.editOutlinedIcon} />
              </ListItemIcon>
              <ListItemText>{detailT('edit')}</ListItemText>
            </MenuItem>
            {showPublicationAction ? (
              <MenuItem onClick={handleTogglePublish} disabled={isMutating}>
                <ListItemIcon>
                  {isPublished ? (
                    <VisibilityOffOutlinedIcon sx={styles.visibilityOffOutlinedIcon} />
                  ) : (
                    <PublishOutlinedIcon sx={styles.publishOutlinedIcon} />
                  )}
                </ListItemIcon>
                <ListItemText>
                  {isPublished ? detailT('unpublish') : detailT('publish')}
                </ListItemText>
              </MenuItem>
            ) : null}
            {!isPublished || !publicationRestricted ? (
              <MenuItem
                onClick={() => {
                  closeMenu()
                  setIsDeleteDialogOpen(true)
                }}
                sx={styles.menuItem}
              >
                <ListItemIcon>
                  <DeleteOutlineRoundedIcon sx={styles.deleteOutlineRoundedIcon} />
                </ListItemIcon>
                <ListItemText>{detailT('delete')}</ListItemText>
              </MenuItem>
            ) : null}
          </Menu>
        </>
      ) : null}

      <DeletePropertyDialog
        open={isDeleteDialogOpen}
        isPending={deleteProperty.isPending}
        title={property.title}
        onClose={() => setIsDeleteDialogOpen(false)}
        onConfirm={handleDeleteConfirm}
      />
      <SubscriptionRequiredDialog
        propertyId={subscriptionPropertyId}
        onClose={() => setSubscriptionPropertyId(null)}
        renderSubscriptionActivation={renderSubscriptionActivation}
      />
    </Stack>
  )
}

import 'server-only'
import { getServerSession } from 'next-auth'
import { cache } from 'react'

import { authOptions } from './auth-options'

export const getRequestSession = cache(() => getServerSession(authOptions))

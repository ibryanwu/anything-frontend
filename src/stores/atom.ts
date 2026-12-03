import { atom } from 'jotai'

import { PERMISSIONS_STORAGE_KEY, USER_ROLES_STORAGE_KEY, USER_INFO_STORAGE_KEY, STORE_INFO } from '../lib/constants'
import { atomWithStorage } from 'jotai/utils'

interface IuserInfo {
  name?: string
  company?: { name?: string; id?: string; slug?: string; logo_slug?: string }
  firstName?: string
  lastName?: string
  email?: string
}

// Store
export const storeDefaultLanguageAtom = atom('en')
export const storeInfoAtomS = atomWithStorage(STORE_INFO, {})

//
export const userRoleAtomS = atomWithStorage(USER_ROLES_STORAGE_KEY, '')
export const userInfoAtomS = atomWithStorage<IuserInfo>(USER_INFO_STORAGE_KEY, {})
export type PermissionsData = {
  pages?: string[]
  apis?: string[]
} | null
export const permissionsAtomS = atomWithStorage<PermissionsData>(PERMISSIONS_STORAGE_KEY, null)

export const authResponseAtom = atom(0) //0,401,403
export const forceRefreshAtom = atom(false)
//

export const changePasswordModalAtom = atom(false)
export const deleteQuizConfirmAtom = atom(false)
//-----------------

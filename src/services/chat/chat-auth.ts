import axios from 'axios'

import { CHAT_API_ORIGIN } from './config'
import type { V1Envelope } from './v1-client'

export type ChatLoginData = {
  accessToken: string
  tokenType: string
  issuedAt: string
  expiresAt: string
  expiresIn: number
}

export async function loginChatV1(email: string, password: string): Promise<ChatLoginData> {
  const { data } = await axios.post<V1Envelope<ChatLoginData>>(`${CHAT_API_ORIGIN}/auth/login`, {
    email,
    password
  })

  if (!data?.data?.accessToken) {
    throw new Error('CHAT_LOGIN_NO_TOKEN')
  }

  return data.data
}
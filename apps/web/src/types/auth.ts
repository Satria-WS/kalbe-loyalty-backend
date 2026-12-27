export interface Role {
  id: number
  name: string
}

export interface AuthUser {
  id: string
  first_name: string
  last_name?: string | null
  address?: string | null
  email: string
  roles?: Role[]
  company?: {
    id: string
    name: string
  } | null
}

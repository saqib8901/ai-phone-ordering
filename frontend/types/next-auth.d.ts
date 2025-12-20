import 'next-auth'

declare module 'next-auth' {
  interface User {
    id: string
    email: string
    name: string
    role: string
    tenantId: number | null
    tenant: {
      id: number
      businessName: string
      businessType: string
    } | null
  }

  interface Session {
    user: {
      id: string
      email: string
      name: string
      role: string
      tenantId: number | null
      tenant: {
        id: number
        businessName: string
        businessType: string
      } | null
    }
  }
}

declare module 'next-auth/jwt' {
  interface JWT {
    id: string
    role: string
    tenantId: number | null
    tenant: {
      id: number
      businessName: string
      businessType: string
    } | null
  }
}

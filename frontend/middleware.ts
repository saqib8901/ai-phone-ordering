import { withAuth } from 'next-auth/middleware'
import { NextResponse } from 'next/server'

export default withAuth(
  function middleware(req) {
    const token = req.nextauth.token
    const path = req.nextUrl.pathname

    // Admin routes - require admin role
    if (path.startsWith('/admin/dashboard')) {
      if (token?.role !== 'admin') {
        return NextResponse.redirect(new URL('/login', req.url))
      }
    }

    // User dashboard routes - require user or admin role
    if (path.startsWith('/dashboard')) {
      if (!token || (token.role !== 'user' && token.role !== 'admin')) {
        return NextResponse.redirect(new URL('/login', req.url))
      }
    }

    return NextResponse.next()
  },
  {
    callbacks: {
      authorized: ({ token }) => !!token,
    },
  }
)

// Protect these routes
export const config = {
  matcher: ['/dashboard/:path*', '/admin/dashboard/:path*'],
}

import Link from 'next/link'

export default function Home() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-24">
      <div className="z-10 max-w-5xl w-full items-center justify-center font-mono text-sm">
        <div className="text-center">
          <h1 className="text-6xl font-bold mb-8 bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">
            AI Phone Ordering
          </h1>
          <p className="text-xl mb-12 text-gray-600">
            Multi-tenant admin portal for managing your AI phone ordering system
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-2xl mx-auto">
            <Link
              href="/login"
              className="group rounded-lg border border-gray-300 px-8 py-6 transition-colors hover:border-blue-500 hover:bg-blue-50"
            >
              <h2 className="mb-3 text-2xl font-semibold">
                User Login{' '}
                <span className="inline-block transition-transform group-hover:translate-x-1 motion-reduce:transform-none">
                  →
                </span>
              </h2>
              <p className="text-sm text-gray-600">
                Business owners: Manage your orders, menu, and analytics
              </p>
            </Link>

            <Link
              href="/admin/login"
              className="group rounded-lg border border-gray-300 px-8 py-6 transition-colors hover:border-purple-500 hover:bg-purple-50"
            >
              <h2 className="mb-3 text-2xl font-semibold">
                Admin Login{' '}
                <span className="inline-block transition-transform group-hover:translate-x-1 motion-reduce:transform-none">
                  →
                </span>
              </h2>
              <p className="text-sm text-gray-600">
                Developers: Platform-wide analytics and user management
              </p>
            </Link>
          </div>

          <div className="mt-16 text-center">
            <p className="text-sm text-gray-500">
              Need help? Contact support
            </p>
          </div>
        </div>
      </div>
    </main>
  )
}

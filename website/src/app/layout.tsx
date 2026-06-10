import type { Metadata } from 'next'
import './globals.css'
import Navbar from '@/components/Navbar'
import BottomTabBar from '@/components/BottomTabBar'
import AuthGate from '@/components/AuthGate'
import { AlertProvider } from '@/components/AlertProvider'

export const metadata: Metadata = {
    title: 'Local Services Platform',
    description: 'Professional services at your doorstep.',
}

export default function RootLayout({
    children,
}: {
    children: React.ReactNode
}) {
    return (
        <html lang="en">
            <body className="min-h-screen bg-gray-50 pb-16 md:pb-0">
                <AuthGate>
                    <AlertProvider>
                        <Navbar />
                        <main>{children}</main>
                        <BottomTabBar />
                    </AlertProvider>
                </AuthGate>
            </body>
        </html>
    )
}

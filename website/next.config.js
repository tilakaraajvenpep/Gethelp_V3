/** @type {import('next').NextConfig} */
const nextConfig = {
    reactStrictMode: true,
    images: {
        remotePatterns: [
            {
                protocol: 'http',
                hostname: 'localhost',
                port: '3000',
                pathname: '/uploads/**',
            },
        ],
    },
    async rewrites() {
        return [
            {
                source: '/api/:path*',
                destination: 'http://localhost:3000/api/:path*',
            },
            {
                source: '/uploads/:path*',
                destination: 'http://localhost:3000/uploads/:path*',
            },
        ]
    },
    async redirects() {
        return [
            {
                source: '/bookings/new/:serviceId',
                destination: '/book?serviceId=:serviceId',
                permanent: false,
            },
            {
                source: '/bookings/new',
                destination: '/book',
                permanent: false,
            },
            {
                source: '/booking-status/:id',
                destination: '/status?id=:id',
                permanent: false,
            },
        ]
    },
}

module.exports = nextConfig


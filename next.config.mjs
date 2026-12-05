import createNextIntlPlugin from 'next-intl/plugin'

const withNextIntl = createNextIntlPlugin('./i18n/request.ts')

// Hostname del bucket de Cloudflare R2 (imágenes estáticas del sitio: galería,
// boulder, camping, naturaleza, equipos, novedades), derivado de R2_PUBLIC_URL
// para que funcione igual con el subdominio *.r2.dev o con un dominio propio.
const r2Hostname = process.env.R2_PUBLIC_URL
  ? new URL(process.env.R2_PUBLIC_URL).hostname
  : undefined

// Dirección vieja de las fotos (r2.dev, lenta y con límite de velocidad). Se sigue
// aceptando para las páginas que Vercel ya guardó con ella. Las fotos nuevas usan
// R2_PUBLIC_URL (el Worker). Ver system_architecture.md sección 15.9.
const LEGACY_R2_HOSTNAME = 'pub-b8789ea28b254e56a01798832eb96334.r2.dev'
const r2Hostnames = [...new Set([r2Hostname, LEGACY_R2_HOSTNAME].filter(Boolean))]

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Do not tell visitors which software the site uses.
  poweredByHeader: false,
  experimental: {
    serverActions: {
      // Next corta en 1 MB por defecto y las fotos de los paneles admiten 4 MB
      // (lib/storage/image-limits.ts). Vercel no acepta más de 4,5 MB por petición.
      bodySizeLimit: '4.5mb',
    },
  },
  images: {
    // El contenido del Muro (subido por visitantes) vive en Cloudinary y se
    // renderiza con <img> plano (components/muro/post-media-gallery.tsx), no
    // necesita remotePattern. Con remotePatterns configurado para R2,
    // Next.js/Vercel sí optimiza (resize + WebP/AVIF + cache de borde) las
    // imágenes de next/image sin necesidad de unoptimized:true. Ver
    // system_architecture.md sección 15.
    remotePatterns: r2Hostnames.map((hostname) => ({ protocol: "https", hostname })),
  },
  async headers() {
    const securityHeaders = [
      {
        key: 'Strict-Transport-Security',
        value: 'max-age=63072000; includeSubDomains; preload',
      },
      {
        key: 'X-Content-Type-Options',
        value: 'nosniff',
      },
      {
        key: 'X-Frame-Options',
        value: 'SAMEORIGIN',
      },
      {
        key: 'Referrer-Policy',
        value: 'strict-origin-when-cross-origin',
      },
      {
        // Only rules that cannot break the site. A full script policy needs its own
        // project: see system_architecture.md section 24.
        key: 'Content-Security-Policy',
        value: "base-uri 'self'; object-src 'none'; frame-ancestors 'self'; form-action 'self'",
      },
      {
        key: 'Permissions-Policy',
        value: 'camera=(), microphone=(), geolocation=()',
      },
    ]

    return [
      {
        source: '/:path*',
        headers: securityHeaders,
      },
    ]
  },
}

export default withNextIntl(nextConfig)

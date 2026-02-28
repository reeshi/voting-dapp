/** @type {import('next').NextConfig} */
const nextConfig = {
  // Allow images from any domain for candidate photos
  images: {
    remotePatterns: [{ protocol: "https", hostname: "**" }],
  },
};

export default nextConfig;

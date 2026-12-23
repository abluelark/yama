# syntax=docker/dockerfile:1

# The built files are the same for every platform, so build them once, without emulation.
FROM --platform=$BUILDPLATFORM node:22-alpine AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY index.html tsconfig.json vite.config.ts ./
COPY public ./public
COPY src ./src
RUN npm run build

FROM nginx:1.27-alpine
COPY --from=build /app/dist/ /usr/share/nginx/html/
COPY deploy/nginx.conf.template /etc/nginx/templates/default.conf.template
COPY deploy/docker-entrypoint.sh /usr/local/bin/yama-entrypoint
RUN chmod +x /usr/local/bin/yama-entrypoint

EXPOSE 80
ENTRYPOINT ["/usr/local/bin/yama-entrypoint"]

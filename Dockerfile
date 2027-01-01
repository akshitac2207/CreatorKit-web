FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# The browser calls the API on the same address, under /api.
ARG VITE_CONTACT_EMAIL=
ENV VITE_API_URL=/api VITE_CONTACT_EMAIL=$VITE_CONTACT_EMAIL
RUN npm run build

FROM caddy:2-alpine
COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/dist /srv

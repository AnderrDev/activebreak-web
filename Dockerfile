# ActiveBreak web: compile with Node, serve with nginx.
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:1.29-alpine
# nginx:alpine renders /etc/nginx/templates/*.template with envsubst at start-up.
ENV API_UPSTREAM=http://backend:3000
COPY nginx.conf /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist/activebreak-web/browser /usr/share/nginx/html
EXPOSE 80

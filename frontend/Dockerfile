# Build stage
FROM node:20-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
ARG VITE_API_BASE_URL=http://localhost:3001
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL
# Versione "buildata" iniettata dal vendor-tool (git describe del ref) → mostrata in Settings
ARG VITE_APP_VERSION=dev
ENV VITE_APP_VERSION=$VITE_APP_VERSION
# Redesign 4.0: shell "Spazi di lavoro" attiva di default (false → pagine 3.x)
ARG VITE_WORKSPACE_UI=true
ENV VITE_WORKSPACE_UI=$VITE_WORKSPACE_UI
# DEMO "Deploy data on SAS Viya" nel banco (simulazione, default OFF)
ARG VITE_SAS_VIYA_DEMO=false
ENV VITE_SAS_VIYA_DEMO=$VITE_SAS_VIYA_DEMO
RUN npm run build

# Production stage
FROM nginx:alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]

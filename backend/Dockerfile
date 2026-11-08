FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production
COPY package*.json ./
# tsx (devDependency) runs the TypeScript sources directly
RUN npm ci --include=dev
COPY tsconfig.json ./
COPY src ./src
COPY scripts ./scripts
EXPOSE 3000
RUN mkdir -p data && chown -R node:node data
USER node
CMD ["npx", "tsx", "src/server.ts"]

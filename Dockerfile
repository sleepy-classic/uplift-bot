FROM node:22-alpine

WORKDIR /app

# Install only what the bot needs, from the lockfile when there is one.
COPY package.json package-lock.json* ./
RUN if [ -f package-lock.json ]; then npm ci --omit=dev; else npm install --omit=dev; fi

COPY src ./src

# The banner and the icon are drawn from the source that ships with the bot.
COPY scripts ./scripts
COPY docs ./docs
RUN node scripts/make-assets.mjs --force

# The JSON store lives here. Mount a volume to keep warnings over restarts.
RUN mkdir -p /app/data && chown -R node:node /app
USER node

ENV NODE_ENV=production
ENV DATA_DIR=/app/data

CMD ["node", "src/index.js"]

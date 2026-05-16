FROM node:18-alpine
WORKDIR /app
COPY package*.json ./
RUN apk add --no-cache curl bash && npm install
COPY . .
EXPOSE 8080
CMD ["node", "app.js"]

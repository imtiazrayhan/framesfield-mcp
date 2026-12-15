FROM node:22-alpine

WORKDIR /app

COPY package.json server.json LICENSE README.md ./
COPY bin ./bin
COPY src ./src

RUN chmod +x bin/framesfield-mcp.mjs bin/framesfield.mjs

ENTRYPOINT ["node", "bin/framesfield-mcp.mjs"]
